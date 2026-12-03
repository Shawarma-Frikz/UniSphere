import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiClientError,
  apiClient,
  clearCachedCsrfToken,
  normalizeApiError,
  registerAuthInterceptors,
} from './apiClient';

describe('normalizeApiError', () => {
  it('returns existing ApiClientError unchanged', () => {
    const existing = new ApiClientError({
      message: 'Already normalized',
      status: 400,
      code: 'VALIDATION_FAILED',
      requestId: 'req-123',
      isNetworkError: false,
    });

    expect(normalizeApiError(existing)).toBe(existing);
  });

  it('maps network errors without a response', () => {
    const error = new AxiosError('Network Error');
    const normalized = normalizeApiError(error);

    expect(normalized.isNetworkError).toBe(true);
    expect(normalized.status).toBeNull();
    expect(normalized.code).toBe('NETWORK_UNAVAILABLE');
  });

  it('extracts RFC 9457 ProblemDetail fields and requestId', () => {
    const headers = new AxiosHeaders({ 'x-request-id': 'hdr-456' });
    const error = new AxiosError(
      'Request failed',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        status: 429,
        statusText: 'Too Many Requests',
        headers,
        config: { headers },
        data: {
          title: 'Too many requests',
          status: 429,
          detail: 'Too many attempts were made. Wait before trying again.',
          code: 'RATE_LIMIT_EXCEEDED',
          requestId: 'req-999',
        },
      },
    );

    const normalized = normalizeApiError(error);

    expect(normalized.isNetworkError).toBe(false);
    expect(normalized.status).toBe(429);
    expect(normalized.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(normalized.requestId).toBe('req-999');
    expect(normalized.message).toBe(
      'Too many attempts were made. Wait before trying again.',
    );
  });
});

describe('apiClient 403 CSRF retry', () => {
  const originalAdapter = apiClient.defaults.adapter;

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    clearCachedCsrfToken();
    vi.restoreAllMocks();
  });

  it('refreshes CSRF token and retries once for non-auth mutating 403 responses', async () => {
    clearCachedCsrfToken();
    let postCalls = 0;

    apiClient.defaults.adapter = async (config) => {
      if (config.url === '/auth/csrf') {
        return {
          data: {
            headerName: 'X-XSRF-TOKEN',
            parameterName: '_csrf',
            token: `tok-${postCalls + 1}`,
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === '/enrollments') {
        postCalls += 1;
        if (postCalls === 1) {
          throw new AxiosError(
            'Forbidden',
            'ERR_BAD_RESPONSE',
            config,
            undefined,
            {
              status: 403,
              statusText: 'Forbidden',
              headers: new AxiosHeaders(),
              config,
              data: { detail: 'Invalid CSRF token' },
            },
          );
        }
        return {
          data: { id: 'enr-1' },
          status: 201,
          statusText: 'Created',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected url ${config.url}`);
    };

    const res = await apiClient.post('/enrollments', { offeringId: 'off-1' });
    expect(res.status).toBe(201);
    expect(postCalls).toBe(2);
  });
});

describe('apiClient public system status', () => {
  const originalAdapter = apiClient.defaults.adapter;

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    registerAuthInterceptors({
      getAccessToken: () => null,
      refreshAccessToken: async () => null,
    });
    vi.restoreAllMocks();
  });

  it('does not send stale bearer tokens or try session refresh for public status', async () => {
    const refreshAccessToken = vi.fn(async () => null);
    registerAuthInterceptors({
      getAccessToken: () => 'stale-access-token',
      refreshAccessToken,
    });
    apiClient.defaults.adapter = async (config) => {
      expect(config.url).toBe('/system/settings');
      expect(config.headers.get('Authorization')).toBeUndefined();
      throw new AxiosError(
        'Unauthorized',
        'ERR_BAD_REQUEST',
        config,
        undefined,
        {
          status: 401,
          statusText: 'Unauthorized',
          headers: new AxiosHeaders(),
          config,
          data: { detail: 'Unauthorized' },
        },
      );
    };

    await expect(apiClient.get('/system/settings')).rejects.toThrow(
      'Unauthorized',
    );
    expect(refreshAccessToken).not.toHaveBeenCalled();
  });
});
