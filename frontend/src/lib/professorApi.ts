import { apiClient, normalizeApiError } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type {
  AnnouncementResponse,
  AttendanceBatchPayload,
  CourseAnnouncementRequest,
  CourseMaterialResponse,
  NotificationResponse,
  Offering,
  OfferingGradebookResponse,
  PageResponse,
  ReservationResponse,
  SaveAssessmentsPayload,
  SaveGradesPayload,
  SessionResponse,
  StudentSummary,
  UnreadCountResponse,
} from '../types/api';

export const professorQueryKeys = {
  offerings: (page: number, size: number) =>
    ['professor', 'offerings', page, size] as const,
  timetable: (page: number, size: number) =>
    ['professor', 'timetable', page, size] as const,
  roster: (sessionId: string) =>
    ['professor', 'roster', sessionId] as const,
  gradebook: (offeringId: string) =>
    ['professor', 'gradebook', offeringId] as const,
  reservations: (page: number, size: number) =>
    ['professor', 'reservations', page, size] as const,
  notifications: (page: number, size: number) =>
    ['professor', 'notifications', page, size] as const,
  unreadCount: ['professor', 'notifications', 'unread-count'] as const,
  announcements: (page: number, size: number) =>
    ['professor', 'announcements', page, size] as const,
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

export function fetchPublicOfferingsBatch(
  page = 0,
  size = 100,
  signal?: AbortSignal,
) {
  return fetchPage<Offering>(
    API_ENDPOINTS.catalogue.offerings,
    page,
    size,
    signal,
  );
}

export function fetchProfessorTimetable(
  page = 0,
  size = 10,
  signal?: AbortSignal,
) {
  return fetchPage<SessionResponse>(
    API_ENDPOINTS.scheduling.timetableMe,
    page,
    size,
    signal,
  );
}

export async function fetchSessionRoster(
  sessionId: string,
  signal?: AbortSignal,
): Promise<StudentSummary[]> {
  try {
    const response = await apiClient.get<StudentSummary[]>(
      API_ENDPOINTS.scheduling.sessionRoster(sessionId),
      { signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function recordSessionAttendance(
  sessionId: string,
  batch: AttendanceBatchPayload,
): Promise<void> {
  try {
    await apiClient.post(
      API_ENDPOINTS.scheduling.sessionAttendance(sessionId),
      batch,
    );
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export function fetchProfessorReservations(
  page = 0,
  size = 5,
  signal?: AbortSignal,
) {
  return fetchPage<ReservationResponse>(
    API_ENDPOINTS.scheduling.reservationsMe,
    page,
    size,
    signal,
  );
}

export function fetchProfessorNotifications(
  page = 0,
  size = 5,
  signal?: AbortSignal,
) {
  return fetchPage<NotificationResponse>(
    API_ENDPOINTS.communication.notificationsMe,
    page,
    size,
    signal,
  );
}

export async function fetchProfessorUnreadCount(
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

export function fetchProfessorAnnouncements(
  page = 0,
  size = 4,
  signal?: AbortSignal,
) {
  return fetchPage<AnnouncementResponse>(
    API_ENDPOINTS.communication.announcements,
    page,
    size,
    signal,
  );
}

export async function publishOfferingAnnouncement(
  offeringId: string,
  payload: CourseAnnouncementRequest,
): Promise<AnnouncementResponse> {
  try {
    const response = await apiClient.post<AnnouncementResponse>(
      API_ENDPOINTS.communication.professorOfferingAnnouncements(offeringId),
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function archiveOfferingAnnouncement(
  offeringId: string,
  announcementId: string,
): Promise<void> {
  try {
    await apiClient.delete(
      API_ENDPOINTS.communication.professorOfferingAnnouncement(
        offeringId,
        announcementId,
      ),
    );
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function uploadOfferingMaterial(
  offeringId: string,
  title: string,
  description: string,
  file: File,
): Promise<CourseMaterialResponse> {
  const formData = new FormData();
  formData.append('title', title);
  formData.append('description', description);
  formData.append('file', file);
  try {
    const response = await apiClient.post<CourseMaterialResponse>(
      API_ENDPOINTS.communication.professorOfferingMaterials(offeringId),
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function archiveOfferingMaterial(
  offeringId: string,
  materialId: string,
): Promise<void> {
  try {
    await apiClient.delete(
      API_ENDPOINTS.communication.professorOfferingMaterial(
        offeringId,
        materialId,
      ),
    );
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function fetchOfferingGradebook(
  offeringId: string,
  signal?: AbortSignal,
): Promise<OfferingGradebookResponse> {
  try {
    const response = await apiClient.get<OfferingGradebookResponse>(
      API_ENDPOINTS.grading.professorOffering(offeringId),
      { signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function saveOfferingAssessments(
  offeringId: string,
  payload: SaveAssessmentsPayload,
): Promise<OfferingGradebookResponse> {
  try {
    const response = await apiClient.put<OfferingGradebookResponse>(
      API_ENDPOINTS.grading.professorAssessments(offeringId),
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function saveOfferingDraftGrades(
  offeringId: string,
  payload: SaveGradesPayload,
): Promise<OfferingGradebookResponse> {
  try {
    const response = await apiClient.put<OfferingGradebookResponse>(
      API_ENDPOINTS.grading.professorGrades(offeringId),
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function publishOfferingGrades(
  offeringId: string,
  enrollmentIds?: string[],
): Promise<OfferingGradebookResponse> {
  try {
    const response = await apiClient.post<OfferingGradebookResponse>(
      API_ENDPOINTS.grading.professorPublish(offeringId),
      enrollmentIds && enrollmentIds.length > 0 ? { enrollmentIds } : {},
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}
