import axios, { AxiosError } from 'axios';
import type { ApiProblemDetail } from '../types/api';

const DEFAULT_API_BASE_URL = 'http://localhost:8080/api/v1';

export function resolveApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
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

export class ApiClientError extends Error {
  readonly status: number | null;
  readonly code: string;
  readonly requestId?: string;
  readonly isNetworkError: boolean;

  constructor(options: {
    message: string;
    status: number | null;
    code: string;
    requestId?: string;
    isNetworkError: boolean;
  }) {
    super(options.message);
    this.name = 'ApiClientError';
    this.status = options.status;
    this.code = options.code;
    this.requestId = options.requestId;
    this.isNetworkError = options.isNetworkError;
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
        message: 'The UniSphere API could not be reached. Check that the backend service is running.',
        status: null,
        code: 'NETWORK_UNAVAILABLE',
        isNetworkError: true,
      });
    }

    const problem = response.data;
    const headerRequestId = response.headers?.['x-request-id'];
    const requestId =
      problem?.requestId ?? (typeof headerRequestId === 'string' ? headerRequestId : undefined);

    return new ApiClientError({
      message:
        problem?.detail ||
        problem?.title ||
        `Request failed with status ${response.status}.`,
      status: response.status,
      code: problem?.code || `HTTP_${response.status}`,
      requestId,
      isNetworkError: false,
    });
  }

  return new ApiClientError({
    message: 'An unexpected client error occurred.',
    status: null,
    code: 'UNEXPECTED_ERROR',
    isNetworkError: false,
  });
}
