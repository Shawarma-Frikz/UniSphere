export interface FoundationStatusResponse {
  application: string;
  status: string;
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface Faculty {
  id: string;
  code: string;
  name: string;
  description: string | null;
  archivedAt: string | null;
}

export interface Course {
  id: string;
  departmentId: string;
  departmentName: string;
  code: string;
  title: string;
  description: string | null;
  credits: number;
  prerequisiteIds: string[];
  archivedAt: string | null;
}

export interface Offering {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  semesterId: string;
  semesterName: string;
  sectionCode: string;
  capacity: number;
  professorIds: string[];
  archivedAt: string | null;
}

export interface ProblemFieldError {
  field: string;
  message: string;
}

export interface ApiProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  instance?: string;
  timestamp?: string;
  requestId?: string;
  fieldErrors?: ProblemFieldError[];
}
