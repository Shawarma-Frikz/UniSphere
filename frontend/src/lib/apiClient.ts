import axios, { AxiosError } from 'axios';
import type { InternalAxiosRequestConfig } from 'axios';
import { API_ENDPOINTS } from './endpoints';
import type { ApiProblemDetail, CsrfResponse, ProblemFieldError } from '../types/api';

const DEFAULT_API_BASE_URL = 'http://localhost:8080/api/v1';
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const PUBLIC_NO_AUTH_PATHS = new Set<string>([
  ...Object.values(API_ENDPOINTS.auth),
  API_ENDPOINTS.system.settings,
]);

export function resolveApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  if (
    typeof window !== 'undefined' &&
    window.location.hostname === '127.0.0.1'
  ) {
    return 'http://127.0.0.1:8080/api/v1';
  }
  return DEFAULT_API_BASE_URL;
}

export const apiClient = axios.create({
  baseURL: resolveApiBaseUrl(),
  withCredentials: true,
  timeout: 10_000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

let accessTokenGetter: () => string | null = () => null;
let refreshSessionHandler: (() => Promise<string | null>) | null = null;
let cachedCsrf: CsrfResponse | null = null;
let csrfPromise: Promise<CsrfResponse> | null = null;

export function registerAuthInterceptors(handlers: {
  getAccessToken: () => string | null;
  refreshAccessToken: () => Promise<string | null>;
}) {
  accessTokenGetter = handlers.getAccessToken;
  refreshSessionHandler = handlers.refreshAccessToken;
}

export function clearCachedCsrfToken() {
  cachedCsrf = null;
}

export async function ensureCsrfToken(forceRefresh = false): Promise<CsrfResponse> {
  if (cachedCsrf && !forceRefresh) {
    return cachedCsrf;
  }
  if (!csrfPromise || forceRefresh) {
    csrfPromise = apiClient
      .get<CsrfResponse>(API_ENDPOINTS.auth.csrf)
      .then((response) => {
        cachedCsrf = response.data;
        return response.data;
      })
      .finally(() => {
        csrfPromise = null;
      });
  }
  return csrfPromise;
}

interface RetriableRequestConfig extends InternalAxiosRequestConfig {
  _retriedAfterRefresh?: boolean;
  _retriedAfterCsrf?: boolean;
}

apiClient.interceptors.request.use(async (config) => {
  const method = (config.method ?? 'GET').toUpperCase();
  const url = config.url ?? '';

  if (!PUBLIC_NO_AUTH_PATHS.has(url)) {
    const token = accessTokenGetter();
    if (token && !config.headers.Authorization) {
      config.headers.set('Authorization', `Bearer ${token}`);
    }
  }

  if (MUTATING_METHODS.has(method) && url !== API_ENDPOINTS.auth.csrf) {
    const csrf = await ensureCsrfToken();
    config.headers.set(csrf.headerName, csrf.token);
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiProblemDetail>) => {
    const originalConfig = error.config as RetriableRequestConfig | undefined;
    const status = error.response?.status;
    const url = originalConfig?.url ?? '';

    if (
      originalConfig &&
      status === 401 &&
      !originalConfig._retriedAfterRefresh &&
      !PUBLIC_NO_AUTH_PATHS.has(url) &&
      refreshSessionHandler
    ) {
      originalConfig._retriedAfterRefresh = true;
      const nextToken = await refreshSessionHandler();
      if (nextToken) {
        originalConfig.headers.set('Authorization', `Bearer ${nextToken}`);
        return apiClient(originalConfig);
      }
    }

    if (
      originalConfig &&
      status === 403 &&
      !originalConfig._retriedAfterCsrf &&
      MUTATING_METHODS.has((originalConfig.method ?? '').toUpperCase()) &&
      url !== API_ENDPOINTS.auth.csrf &&
      error.response?.data?.code !== 'ACCESS_DENIED'
    ) {
      originalConfig._retriedAfterCsrf = true;
      const freshCsrf = await ensureCsrfToken(true);
      originalConfig.headers.set(freshCsrf.headerName, freshCsrf.token);
      return apiClient(originalConfig);
    }

    return Promise.reject(error);
  },
);

export class ApiClientError extends Error {
  readonly status: number | null;
  readonly code: string;
  readonly requestId?: string;
  readonly retryAfterSeconds?: number;
  readonly isNetworkError: boolean;
  readonly fieldErrors: readonly ProblemFieldError[];

  constructor(options: {
    message: string;
    status: number | null;
    code: string;
    requestId?: string;
    retryAfterSeconds?: number;
    isNetworkError: boolean;
    fieldErrors?: readonly ProblemFieldError[];
  }) {
    super(options.message);
    this.name = 'ApiClientError';
    this.status = options.status;
    this.code = options.code;
    this.requestId = options.requestId;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.isNetworkError = options.isNetworkError;
    this.fieldErrors = options.fieldErrors ?? [];
  }
}

export function normalizeApiError(error: unknown): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<ApiProblemDetail>;
    const response = axiosError.response;

    if (!response) {
      return new ApiClientError({
        message:
          'The UniSphere API could not be reached. Check that the backend service is running.',
        status: null,
        code: 'NETWORK_UNAVAILABLE',
        isNetworkError: true,
      });
    }

    const problem = response.data;
    const headerRequestId = response.headers?.['x-request-id'];
    const requestId =
      problem?.requestId ??
      (typeof headerRequestId === 'string' ? headerRequestId : undefined);
    const rawRetryAfter = response.headers?.['retry-after'];
    const parsedRetryAfter =
      typeof rawRetryAfter === 'string' || typeof rawRetryAfter === 'number'
        ? Number(rawRetryAfter)
        : Number.NaN;
    const retryAfterSeconds =
      Number.isFinite(parsedRetryAfter) && parsedRetryAfter > 0
        ? Math.ceil(parsedRetryAfter)
        : undefined;

    return new ApiClientError({
      message:
        problem?.detail ||
        problem?.title ||
        `Request failed with status ${response.status}.`,
      status: response.status,
      code: problem?.code || `HTTP_${response.status}`,
      requestId,
      retryAfterSeconds,
      isNetworkError: false,
      fieldErrors: Array.isArray(problem?.fieldErrors) ? problem.fieldErrors : [],
    });
  }

  return new ApiClientError({
    message: 'An unexpected client error occurred.',
    status: null,
    code: 'UNEXPECTED_ERROR',
    isNetworkError: false,
  });
}
