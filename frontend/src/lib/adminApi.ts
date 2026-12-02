import { apiClient, normalizeApiError } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type {
  ComplaintResponse,
  CurrentUserResponse,
  PageResponse,
  ReservationResponse,
  ResourceResponse,
  SessionResponse,
  WindowResponse,
} from '../types/api';

export const adminQueryKeys = {
  enrollmentWindows: (page: number, size: number) =>
    ['admin', 'enrollment-windows', page, size] as const,
  sessions: (page: number, size: number) =>
    ['admin', 'sessions', page, size] as const,
  resources: (page: number, size: number) =>
    ['admin', 'resources', page, size] as const,
  pendingReservations: (page: number, size: number) =>
    ['admin', 'reservations', page, size] as const,
  complaints: (page: number, size: number) =>
    ['admin', 'complaints', page, size] as const,
  users: (page: number, size: number) =>
    ['admin', 'users', page, size] as const,
};

async function fetchPage<T>(
  url: string,
  page: number,
  size: number,
  signal?: AbortSignal,
): Promise<PageResponse<T>> {
  try {
    const response = await apiClient.get<PageResponse<T>>(url, {
      params: { page, size },
      signal,
    });
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export function fetchAdminEnrollmentWindows(
  page = 0,
  size = 5,
  signal?: AbortSignal,
) {
  return fetchPage<WindowResponse>(
    API_ENDPOINTS.admin.enrollmentWindows,
    page,
    size,
    signal,
  );
}

export function fetchAdminSessions(page = 0, size = 5, signal?: AbortSignal) {
  return fetchPage<SessionResponse>(
    API_ENDPOINTS.admin.sessions,
    page,
    size,
    signal,
  );
}

export function fetchCampusResources(page = 0, size = 5, signal?: AbortSignal) {
  return fetchPage<ResourceResponse>(
    API_ENDPOINTS.scheduling.resources,
    page,
    size,
    signal,
  );
}

export function fetchAdminPendingReservations(
  page = 0,
  size = 5,
  signal?: AbortSignal,
) {
  return fetchPage<ReservationResponse>(
    API_ENDPOINTS.admin.reservations,
    page,
    size,
    signal,
  );
}

export function fetchAdminComplaints(page = 0, size = 5, signal?: AbortSignal) {
  return fetchPage<ComplaintResponse>(
    API_ENDPOINTS.admin.complaints,
    page,
    size,
    signal,
  );
}

export function fetchAdminUsers(page = 0, size = 5, signal?: AbortSignal) {
  return fetchPage<CurrentUserResponse>(
    API_ENDPOINTS.admin.users,
    page,
    size,
    signal,
  );
}
