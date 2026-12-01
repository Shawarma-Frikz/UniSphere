import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import { ApiClientError, normalizeApiError } from './apiClient';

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
