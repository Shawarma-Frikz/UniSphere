import { apiClient, normalizeApiError } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type {
  AnnouncementResponse,
  AttendanceResponse,
  ComplaintDetailResponse,
  ComplaintResponse,
  CreateComplaintRequest,
  EligibleOffering,
  EnrollmentResponse,
  NotificationResponse,
  PageResponse,
  ReservationRequestPayload,
  ReservationResponse,
  ResourceResponse,
  SessionResponse,
  StudentTranscriptResponse,
  UnreadCountResponse,
} from '../types/api';

export const studentQueryKeys = {
  eligibleOfferings: (page: number, size: number, q = '') =>
    ['student', 'eligible-offerings', page, size, q] as const,
  enrollments: (page: number, size: number) =>
    ['student', 'enrollments', page, size] as const,
  grades: ['student', 'grades'] as const,
  timetable: (page: number, size: number) =>
    ['student', 'timetable', page, size] as const,
  attendance: (page: number, size: number) =>
    ['student', 'attendance', page, size] as const,
  resources: (page: number, size: number, kind = '', status = '') =>
    ['student', 'resources', page, size, kind, status] as const,
  reservations: (page: number, size: number) =>
    ['student', 'reservations', page, size] as const,
  complaints: (page: number, size: number) =>
    ['student', 'complaints', page, size] as const,
  complaintDetail: (id: string) =>
    ['student', 'complaint', id] as const,
  notifications: (page: number, size: number) =>
    ['student', 'notifications', page, size] as const,
  unreadCount: ['student', 'notifications', 'unread-count'] as const,
  announcements: (page: number, size: number) =>
    ['student', 'announcements', page, size] as const,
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

export async function fetchEligibleOfferings(
  page = 0,
  size = 5,
  signal?: AbortSignal,
  q = '',
): Promise<PageResponse<EligibleOffering>> {
  const trimmedQuery = q.trim();
  try {
    const response = await apiClient.get<PageResponse<EligibleOffering>>(
      API_ENDPOINTS.enrollments.eligibleOfferings,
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

export async function enrollInOffering(
  offeringId: string,
): Promise<EnrollmentResponse> {
  try {
    const response = await apiClient.post<EnrollmentResponse>(
      API_ENDPOINTS.enrollments.create,
      { offeringId },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export function fetchMyEnrollments(page = 0, size = 5, signal?: AbortSignal) {
  return fetchPage<EnrollmentResponse>(
    API_ENDPOINTS.enrollments.mine,
    page,
    size,
    signal,
  );
}

export function fetchMyTimetable(page = 0, size = 5, signal?: AbortSignal) {
  return fetchPage<SessionResponse>(
    API_ENDPOINTS.scheduling.timetableMe,
    page,
    size,
    signal,
  );
}

export function fetchMyAttendance(page = 0, size = 5, signal?: AbortSignal) {
  return fetchPage<AttendanceResponse>(
    API_ENDPOINTS.scheduling.attendanceMe,
    page,
    size,
    signal,
  );
}

export async function fetchCampusResources(
  page = 0,
  size = 10,
  kind = '',
  status = '',
  signal?: AbortSignal,
): Promise<PageResponse<ResourceResponse>> {
  const trimmedKind = kind.trim();
  const trimmedStatus = status.trim();
  try {
    const response = await apiClient.get<PageResponse<ResourceResponse>>(
      API_ENDPOINTS.scheduling.resources,
      {
        params: {
          page,
          size,
          ...(trimmedKind.length > 0 ? { kind: trimmedKind } : {}),
          ...(trimmedStatus.length > 0 ? { status: trimmedStatus } : {}),
        },
        signal,
      },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export function fetchMyReservations(page = 0, size = 5, signal?: AbortSignal) {
  return fetchPage<ReservationResponse>(
    API_ENDPOINTS.scheduling.reservationsMe,
    page,
    size,
    signal,
  );
}

export async function createReservation(
  payload: ReservationRequestPayload,
): Promise<ReservationResponse> {
  try {
    const response = await apiClient.post<ReservationResponse>(
      API_ENDPOINTS.scheduling.reservations,
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function cancelReservation(id: string): Promise<void> {
  try {
    await apiClient.post(API_ENDPOINTS.scheduling.cancelReservation(id));
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export function fetchMyComplaints(page = 0, size = 5, signal?: AbortSignal) {
  return fetchPage<ComplaintResponse>(
    API_ENDPOINTS.complaints.mine,
    page,
    size,
    signal,
  );
}

export async function createComplaint(
  payload: CreateComplaintRequest,
): Promise<ComplaintResponse> {
  try {
    const response = await apiClient.post<ComplaintResponse>(
      API_ENDPOINTS.complaints.create,
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function fetchComplaintDetail(
  id: string,
  signal?: AbortSignal,
): Promise<ComplaintDetailResponse> {
  try {
    const response = await apiClient.get<ComplaintDetailResponse>(
      API_ENDPOINTS.complaints.detail(id),
      { signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function addComplaintComment(
  id: string,
  body: string,
): Promise<void> {
  try {
    await apiClient.post(API_ENDPOINTS.complaints.comments(id), {
      body,
      internalNote: false,
    });
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export function fetchMyNotifications(page = 0, size = 5, signal?: AbortSignal) {
  return fetchPage<NotificationResponse>(
    API_ENDPOINTS.communication.notificationsMe,
    page,
    size,
    signal,
  );
}

export async function fetchUnreadNotificationCount(
  signal?: AbortSignal,
): Promise<UnreadCountResponse> {
  try {
    const response = await apiClient.get<UnreadCountResponse>(
      API_ENDPOINTS.communication.unreadCount,
      { signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await apiClient.patch(
      API_ENDPOINTS.communication.markNotificationRead(notificationId),
    );
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export function fetchAnnouncements(page = 0, size = 4, signal?: AbortSignal) {
  return fetchPage<AnnouncementResponse>(
    API_ENDPOINTS.communication.announcements,
    page,
    size,
    signal,
  );
}

export async function fetchMyGrades(
  signal?: AbortSignal,
): Promise<StudentTranscriptResponse> {
  try {
    const response = await apiClient.get<StudentTranscriptResponse>(
      API_ENDPOINTS.grading.studentMe,
      { signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}
