import { apiClient, normalizeApiError } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type {
  AcademicYearRequest,
  ComplaintResponse,
  CourseRequest,
  CurrentUserResponse,
  DepartmentRequest,
  FacultyRequest,
  OfferingRequest,
  PageResponse,
  ReservationResponse,
  ResourceResponse,
  SemesterRequest,
  SessionRequest,
  SessionResponse,
  WindowRequest,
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
