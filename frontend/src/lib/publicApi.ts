import { apiClient, normalizeApiError } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type {
  Course,
  Faculty,
  FoundationStatusResponse,
  Offering,
  PageResponse,
} from '../types/api';

export const publicQueryKeys = {
  foundation: ['public', 'foundation'] as const,
  faculties: (page: number, size: number) => ['public', 'faculties', page, size] as const,
  courses: (page: number, size: number, q = '') =>
    ['public', 'courses', page, size, q] as const,
  offerings: (page: number, size: number) => ['public', 'offerings', page, size] as const,
};

export interface FoundationHealthSnapshot extends FoundationStatusResponse {
  latencyMs: number;
}

export async function fetchFoundationStatus(
  signal?: AbortSignal,
): Promise<FoundationHealthSnapshot> {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const response = await apiClient.get<FoundationStatusResponse>(
      API_ENDPOINTS.foundation,
      { signal },
    );
    const finishedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      ...response.data,
      latencyMs: Math.max(1, Math.round(finishedAt - startedAt)),
    };
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function fetchPublicFaculties(
  page = 0,
  size = 6,
  signal?: AbortSignal,
): Promise<PageResponse<Faculty>> {
  try {
    const response = await apiClient.get<PageResponse<Faculty>>(
      API_ENDPOINTS.catalogue.faculties,
      {
        params: { page, size },
        signal,
      },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function fetchPublicCourses(
  page = 0,
  size = 6,
  q = '',
  signal?: AbortSignal,
): Promise<PageResponse<Course>> {
  const trimmedQuery = q.trim();
  try {
    const response = await apiClient.get<PageResponse<Course>>(
      API_ENDPOINTS.catalogue.courses,
      {
        params: {
          page,
          size,
          ...(trimmedQuery.length > 0 ? { q: trimmedQuery } : {}),
        },
        signal,
      },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function fetchPublicOfferings(
  page = 0,
  size = 1,
  signal?: AbortSignal,
): Promise<PageResponse<Offering>> {
  try {
    const response = await apiClient.get<PageResponse<Offering>>(
      API_ENDPOINTS.catalogue.offerings,
      {
        params: { page, size },
        signal,
      },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}
