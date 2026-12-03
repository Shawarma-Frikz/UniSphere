import { apiClient, normalizeApiError } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type {
  AcademicYearRequest,
  AccountStatus,
  ComplaintDetailResponse,
  ComplaintResponse,
  CourseRequest,
  CurrentUserResponse,
  DepartmentRequest,
  FacultyRequest,
  OfferingRequest,
  PageResponse,
  ReservationDecisionRequest,
  ReservationResponse,
  ResourceRequest,
  ResourceResponse,
  SemesterRequest,
  SessionRequest,
  SessionResponse,
  ScheduleSeriesRequest,
  ScheduleSeriesResponse,
  ScheduleBreakRequest,
  ScheduleBreakResponse,
  StaffInvitationRequest,
  StaffInvitationResponse,
  WindowRequest,
  WindowResponse,
} from '../types/api';

export const adminQueryKeys = {
  enrollmentWindows: (page: number, size: number) =>
    ['admin', 'enrollment-windows', page, size] as const,
  sessions: (page: number, size: number) =>
    ['admin', 'sessions', page, size] as const,
  scheduleSeries: (semesterId: string) =>
    ['admin', 'schedule-series', semesterId] as const,
  scheduleBreaks: (semesterId: string) =>
    ['admin', 'schedule-breaks', semesterId] as const,
  resources: (page: number, size: number, kind = '', status = '') =>
    ['admin', 'resources', page, size, kind, status] as const,
  pendingReservations: (page: number, size: number) =>
    ['admin', 'reservations', page, size] as const,
  complaints: (page: number, size: number, status = '') =>
    ['admin', 'complaints', page, size, status] as const,
  complaintDetail: (id: string) => ['admin', 'complaint', id] as const,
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

export async function fetchScheduleSeries(
  semesterId: string,
  signal?: AbortSignal,
): Promise<ScheduleSeriesResponse[]> {
  try {
    const response = await apiClient.get<ScheduleSeriesResponse[]>(
      API_ENDPOINTS.admin.scheduleSeries,
      { params: { semesterId }, signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function saveScheduleSeries(
  payload: ScheduleSeriesRequest,
  id?: string,
): Promise<ScheduleSeriesResponse> {
  try {
    const response = id
      ? await apiClient.put<ScheduleSeriesResponse>(
          API_ENDPOINTS.admin.scheduleSeriesById(id),
          payload,
        )
      : await apiClient.post<ScheduleSeriesResponse>(
          API_ENDPOINTS.admin.scheduleSeries,
          payload,
        );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function cancelScheduleSeries(id: string): Promise<void> {
  return deleteResource(API_ENDPOINTS.admin.scheduleSeriesById(id));
}

export async function fetchScheduleBreaks(
  semesterId: string,
  signal?: AbortSignal,
): Promise<ScheduleBreakResponse[]> {
  try {
    const response = await apiClient.get<ScheduleBreakResponse[]>(
      API_ENDPOINTS.admin.scheduleBreaks,
      { params: { semesterId }, signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function saveScheduleBreak(
  payload: ScheduleBreakRequest,
  id?: string,
): Promise<ScheduleBreakResponse> {
  try {
    const response = id
      ? await apiClient.put<ScheduleBreakResponse>(
          API_ENDPOINTS.admin.scheduleBreakById(id),
          payload,
        )
      : await apiClient.post<ScheduleBreakResponse>(
          API_ENDPOINTS.admin.scheduleBreaks,
          payload,
        );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function deleteScheduleBreak(id: string): Promise<void> {
  return deleteResource(API_ENDPOINTS.admin.scheduleBreakById(id));
}

export async function fetchCampusResources(
  page = 0,
  size = 5,
  signal?: AbortSignal,
  kind = '',
  status = '',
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

export async function fetchAdminComplaints(
  page = 0,
  size = 5,
  signal?: AbortSignal,
  status = '',
): Promise<PageResponse<ComplaintResponse>> {
  const trimmedStatus = status.trim();
  try {
    const response = await apiClient.get<PageResponse<ComplaintResponse>>(
      API_ENDPOINTS.admin.complaints,
      {
        params: {
          page,
          size,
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

export function fetchAdminUsers(page = 0, size = 5, signal?: AbortSignal) {
  return fetchPage<CurrentUserResponse>(
    API_ENDPOINTS.admin.users,
    page,
    size,
    signal,
  );
}

export async function createStaffInvitation(
  payload: StaffInvitationRequest,
): Promise<StaffInvitationResponse> {
  try {
    const response = await apiClient.post<StaffInvitationResponse>(
      API_ENDPOINTS.admin.staffInvitations,
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function resendStaffInvitation(userId: string): Promise<void> {
  return postJson(API_ENDPOINTS.admin.resendStaffInvitation(userId), {});
}

async function postJson<T>(url: string, body: T): Promise<void> {
  try {
    await apiClient.post(url, body);
  } catch (error) {
    throw normalizeApiError(error);
  }
}

async function putJson<T>(url: string, body: T): Promise<void> {
  try {
    await apiClient.put(url, body);
  } catch (error) {
    throw normalizeApiError(error);
  }
}

async function deleteResource(url: string): Promise<void> {
  try {
    await apiClient.delete(url);
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export const createFaculty = (payload: FacultyRequest) =>
  postJson(API_ENDPOINTS.catalogue.faculties, payload);
export const updateFaculty = (id: string, payload: FacultyRequest) =>
  putJson(API_ENDPOINTS.catalogue.facultyById(id), payload);
export const archiveFaculty = (id: string) =>
  deleteResource(API_ENDPOINTS.catalogue.facultyById(id));

export const createDepartment = (payload: DepartmentRequest) =>
  postJson(API_ENDPOINTS.catalogue.departments, payload);
export const updateDepartment = (id: string, payload: DepartmentRequest) =>
  putJson(API_ENDPOINTS.catalogue.departmentById(id), payload);
export const archiveDepartment = (id: string) =>
  deleteResource(API_ENDPOINTS.catalogue.departmentById(id));

export const createAcademicYear = (payload: AcademicYearRequest) =>
  postJson(API_ENDPOINTS.catalogue.academicYears, payload);
export const updateAcademicYear = (id: string, payload: AcademicYearRequest) =>
  putJson(API_ENDPOINTS.catalogue.academicYearById(id), payload);
export const archiveAcademicYear = (id: string) =>
  deleteResource(API_ENDPOINTS.catalogue.academicYearById(id));

export const createSemester = (payload: SemesterRequest) =>
  postJson(API_ENDPOINTS.catalogue.semesters, payload);
export const updateSemester = (id: string, payload: SemesterRequest) =>
  putJson(API_ENDPOINTS.catalogue.semesterById(id), payload);
export const archiveSemester = (id: string) =>
  deleteResource(API_ENDPOINTS.catalogue.semesterById(id));

export const createCourse = (payload: CourseRequest) =>
  postJson(API_ENDPOINTS.catalogue.courses, payload);
export const updateCourse = (id: string, payload: CourseRequest) =>
  putJson(API_ENDPOINTS.catalogue.courseById(id), payload);
export const archiveCourse = (id: string) =>
  deleteResource(API_ENDPOINTS.catalogue.courseById(id));

export const createOffering = (payload: OfferingRequest) =>
  postJson(API_ENDPOINTS.catalogue.offerings, payload);
export const updateOffering = (id: string, payload: OfferingRequest) =>
  putJson(API_ENDPOINTS.catalogue.offeringById(id), payload);
export const archiveOffering = (id: string) =>
  deleteResource(API_ENDPOINTS.catalogue.offeringById(id));

export async function createEnrollmentWindow(
  payload: WindowRequest,
): Promise<WindowResponse> {
  try {
    const response = await apiClient.post<WindowResponse>(
      API_ENDPOINTS.admin.enrollmentWindows,
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function updateEnrollmentWindow(
  id: string,
  payload: WindowRequest,
): Promise<WindowResponse> {
  try {
    const response = await apiClient.put<WindowResponse>(
      API_ENDPOINTS.admin.enrollmentWindowById(id),
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export const cancelEnrollmentWindow = (id: string) =>
  deleteResource(API_ENDPOINTS.admin.enrollmentWindowById(id));

export async function createAdminSession(
  payload: SessionRequest,
): Promise<SessionResponse> {
  try {
    const response = await apiClient.post<SessionResponse>(
      API_ENDPOINTS.scheduling.sessions,
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export const cancelAdminSession = (id: string) =>
  deleteResource(API_ENDPOINTS.scheduling.sessionById(id));

export async function createCampusResource(
  payload: ResourceRequest,
): Promise<ResourceResponse> {
  try {
    const response = await apiClient.post<ResourceResponse>(
      API_ENDPOINTS.admin.resources,
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function updateCampusResource(
  id: string,
  payload: ResourceRequest,
): Promise<ResourceResponse> {
  try {
    const response = await apiClient.put<ResourceResponse>(
      API_ENDPOINTS.admin.resourceById(id),
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export const archiveCampusResource = (id: string) =>
  deleteResource(API_ENDPOINTS.admin.resourceById(id));

export async function decideAdminReservation(
  id: string,
  payload: ReservationDecisionRequest,
): Promise<ReservationResponse> {
  try {
    const response = await apiClient.put<ReservationResponse>(
      API_ENDPOINTS.admin.reservationDecision(id),
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function updateAdminUserStatus(
  userId: string,
  status: AccountStatus,
): Promise<void> {
  return putJson(API_ENDPOINTS.admin.userStatus(userId), { status });
}

export async function fetchAdminComplaintDetail(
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

export async function assignAdminComplaint(
  id: string,
  assigneeUserId: string | null,
): Promise<ComplaintResponse> {
  try {
    const response = await apiClient.put<ComplaintResponse>(
      API_ENDPOINTS.admin.complaintAssignment(id),
      { assigneeUserId },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function updateAdminComplaintStatus(
  id: string,
  status: ComplaintResponse['status'],
): Promise<ComplaintResponse> {
  try {
    const response = await apiClient.patch<ComplaintResponse>(
      API_ENDPOINTS.admin.complaintStatus(id),
      { status },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function addAdminComplaintComment(
  id: string,
  body: string,
  internalNote: boolean,
): Promise<void> {
  return postJson(API_ENDPOINTS.admin.complaintComments(id), {
    body,
    internalNote,
  });
}
