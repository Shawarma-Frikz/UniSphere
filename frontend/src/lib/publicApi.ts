import { apiClient, normalizeApiError } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type {
  AcademicYear,
  Course,
  Department,
  Faculty,
  FoundationStatusResponse,
  Offering,
  PageResponse,
  Semester,
} from '../types/api';

export const publicQueryKeys = {
  foundation: ['public', 'foundation'] as const,
  faculties: (page: number, size: number, q = '') =>
    ['public', 'faculties', page, size, q] as const,
  departments: (page: number, size: number, facultyId = '', q = '') =>
    ['public', 'departments', page, size, facultyId, q] as const,
  academicYears: (page: number, size: number, q = '') =>
    ['public', 'academic-years', page, size, q] as const,
  semesters: (page: number, size: number, academicYearId = '') =>
    ['public', 'semesters', page, size, academicYearId] as const,
  courses: (page: number, size: number, q = '', departmentId = '') =>
    ['public', 'courses', page, size, q, departmentId] as const,
  courseDetail: (id: string) => ['public', 'course', id] as const,
  offerings: (page: number, size: number, q = '', courseId = '', semesterId = '') =>
    ['public', 'offerings', page, size, q, courseId, semesterId] as const,
  offeringDetail: (id: string) => ['public', 'offering', id] as const,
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
  q = '',
): Promise<PageResponse<Faculty>> {
  const trimmedQuery = q.trim();
  try {
    const response = await apiClient.get<PageResponse<Faculty>>(
      API_ENDPOINTS.catalogue.faculties,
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

export async function fetchPublicAcademicYears(
  page = 0,
  size = 50,
  q = '',
  signal?: AbortSignal,
): Promise<PageResponse<AcademicYear>> {
  const trimmedQuery = q.trim();
  try {
    const response = await apiClient.get<PageResponse<AcademicYear>>(
      API_ENDPOINTS.catalogue.academicYears,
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

export async function fetchPublicDepartments(
  page = 0,
  size = 50,
  facultyId = '',
  q = '',
  signal?: AbortSignal,
): Promise<PageResponse<Department>> {
  const trimmedQuery = q.trim();
  const trimmedFaculty = facultyId.trim();
  try {
    const response = await apiClient.get<PageResponse<Department>>(
      API_ENDPOINTS.catalogue.departments,
      {
        params: {
          page,
          size,
          ...(trimmedFaculty.length > 0 ? { facultyId: trimmedFaculty } : {}),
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

export async function fetchPublicSemesters(
  page = 0,
  size = 50,
  signal?: AbortSignal,
  academicYearId = '',
): Promise<PageResponse<Semester>> {
  const trimmedYear = academicYearId.trim();
  try {
    const response = await apiClient.get<PageResponse<Semester>>(
      API_ENDPOINTS.catalogue.semesters,
      {
        params: {
          page,
          size,
          ...(trimmedYear.length > 0 ? { academicYearId: trimmedYear } : {}),
        },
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
  departmentId = '',
): Promise<PageResponse<Course>> {
  const trimmedQuery = q.trim();
  const trimmedDepartment = departmentId.trim();
  try {
    const response = await apiClient.get<PageResponse<Course>>(
      API_ENDPOINTS.catalogue.courses,
      {
        params: {
          page,
          size,
          ...(trimmedQuery.length > 0 ? { q: trimmedQuery } : {}),
          ...(trimmedDepartment.length > 0 ? { departmentId: trimmedDepartment } : {}),
        },
        signal,
      },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function fetchPublicCourseById(
  id: string,
  signal?: AbortSignal,
): Promise<Course> {
  try {
    const response = await apiClient.get<Course>(
      API_ENDPOINTS.catalogue.courseById(id),
      { signal },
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
  filters?: { q?: string; courseId?: string; semesterId?: string },
): Promise<PageResponse<Offering>> {
  const trimmedQuery = filters?.q?.trim() ?? '';
  const trimmedCourse = filters?.courseId?.trim() ?? '';
  const trimmedSemester = filters?.semesterId?.trim() ?? '';
  try {
    const response = await apiClient.get<PageResponse<Offering>>(
      API_ENDPOINTS.catalogue.offerings,
      {
        params: {
          page,
          size,
          ...(trimmedQuery.length > 0 ? { q: trimmedQuery } : {}),
          ...(trimmedCourse.length > 0 ? { courseId: trimmedCourse } : {}),
          ...(trimmedSemester.length > 0 ? { semesterId: trimmedSemester } : {}),
        },
        signal,
      },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function fetchPublicOfferingById(
  id: string,
  signal?: AbortSignal,
): Promise<Offering> {
  try {
    const response = await apiClient.get<Offering>(
      API_ENDPOINTS.catalogue.offeringById(id),
      { signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}
