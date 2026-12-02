import { apiClient, normalizeApiError } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type {
  AnnouncementResponse,
  AttendanceResponse,
  ComplaintResponse,
  EligibleOffering,
  EnrollmentResponse,
  NotificationResponse,
  PageResponse,
  ReservationResponse,
  SessionResponse,
  UnreadCountResponse,
} from '../types/api';

export const studentQueryKeys = {
  eligibleOfferings: (page: number, size: number) =>
    ['student', 'eligible-offerings', page, size] as const,
  enrollments: (page: number, size: number) =>
    ['student', 'enrollments', page, size] as const,
  timetable: (page: number, size: number) =>
    ['student', 'timetable', page, size] as const,
  attendance: (page: number, size: number) =>
    ['student', 'attendance', page, size] as const,
  reservations: (page: number, size: number) =>
    ['student', 'reservations', page, size] as const,
  complaints: (page: number, size: number) =>
    ['student', 'complaints', page, size] as const,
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

export function fetchEligibleOfferings(page = 0, size = 5, signal?: AbortSignal) {
  return fetchPage<EligibleOffering>(
    API_ENDPOINTS.enrollments.eligibleOfferings,
    page,
    size,
    signal,
  );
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

export function fetchMyReservations(page = 0, size = 5, signal?: AbortSignal) {
  return fetchPage<ReservationResponse>(
    API_ENDPOINTS.scheduling.reservationsMe,
    page,
    size,
    signal,
  );
}

export function fetchMyComplaints(page = 0, size = 5, signal?: AbortSignal) {
  return fetchPage<ComplaintResponse>(
    API_ENDPOINTS.complaints.mine,
    page,
    size,
    signal,
  );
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
