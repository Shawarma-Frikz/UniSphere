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

export type AccountStatus =
  | 'PENDING_VERIFICATION'
  | 'ACTIVE'
  | 'LOCKED'
  | 'DISABLED';

export type UserRole = 'STUDENT' | 'PROFESSOR' | 'ADMIN' | 'SUPER_ADMIN';

export interface CurrentUserResponse {
  id: string;
  email: string;
  displayName: string;
  status: AccountStatus;
  emailVerifiedAt: string | null;
  roles: string[];
  permissions: string[];
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  displayName: string;
}

export interface RegistrationAccepted {
  message: string;
}

export interface VerifyEmailRequest {
  email: string;
  code: string;
}

export interface EmailRequest {
  email: string;
}

export interface PasswordResetRequest {
  email: string;
  code: string;
  newPassword: string;
}

export interface TokenResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: CurrentUserResponse;
}

export interface CsrfResponse {
  headerName: string;
  parameterName: string;
  token: string;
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
