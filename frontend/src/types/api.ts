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

export interface AssessmentResponse {
  id: string;
  offeringId: string;
  title: string;
  weightPercent: number;
  position: number;
}

export interface StudentAssessmentScoreResponse {
  assessmentId: string;
  title: string;
  weightPercent: number;
  score: number | null;
}

export interface ProfessorStudentGradeRow {
  enrollmentId: string;
  studentUserId: string;
  studentDisplayName: string;
  enrollmentStatus: 'ENROLLED' | 'COMPLETED' | string;
  gradeStatus: 'UNGRADED' | 'DRAFT' | 'PUBLISHED' | string;
  finalScore: number | null;
  passed: boolean | null;
  note: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
  scores: StudentAssessmentScoreResponse[];
}

export interface OfferingGradebookResponse {
  offeringId: string;
  courseCode: string;
  courseTitle: string;
  sectionCode: string;
  semesterName: string;
  totalWeightPercent: number;
  assessments: AssessmentResponse[];
  students: ProfessorStudentGradeRow[];
}

export interface SaveAssessmentsPayload {
  assessments: Array<{
    id?: string | null;
    title: string;
    weightPercent: number;
  }>;
}

export interface SaveGradesPayload {
  grades: Array<{
    enrollmentId: string;
    scores: Array<{
      assessmentId: string;
      score: number;
    }>;
    note?: string | null;
  }>;
}

export interface StudentCourseGradeResponse {
  enrollmentId: string;
  offeringId: string;
  courseCode: string;
  courseTitle: string;
  sectionCode: string;
  semesterId: string;
  semesterName: string;
  credits: number;
  enrollmentStatus: string;
  gradeStatus: 'PUBLISHED' | 'PENDING' | string;
  finalScore: number | null;
  passed: boolean | null;
  note: string | null;
  publishedAt: string | null;
  assessments: StudentAssessmentScoreResponse[];
}

export interface TranscriptTermSummary {
  semesterId: string;
  semesterName: string;
  totalCredits: number;
  gradedCredits: number;
  earnedCredits: number;
  termAverage: number | null;
  courses: StudentCourseGradeResponse[];
}

export interface StudentTranscriptResponse {
  totalEnrolledCredits: number;
  totalGradedCredits: number;
  totalEarnedCredits: number;
  cumulativeAverage: number | null;
  terms: TranscriptTermSummary[];
}

export interface Faculty {
  id: string;
  code: string;
  name: string;
  description: string | null;
  archivedAt: string | null;
}

export interface Department {
  id: string;
  facultyId: string;
  facultyName: string;
  code: string;
  name: string;
  description: string | null;
  archivedAt: string | null;
}

export interface AcademicYear {
  id: string;
  name: string;
  startsOn: string;
  endsOn: string;
  archivedAt: string | null;
}

export interface FacultyRequest {
  code: string;
  name: string;
  description?: string | null;
}

export interface DepartmentRequest {
  facultyId: string;
  code: string;
  name: string;
  description?: string | null;
}

export interface AcademicYearRequest {
  name: string;
  startsOn: string;
  endsOn: string;
}

export interface SemesterRequest {
  academicYearId: string;
  code: string;
  name: string;
  startsOn: string;
  endsOn: string;
}

export interface CourseRequest {
  departmentId: string;
  code: string;
  title: string;
  description?: string | null;
  credits: number;
  prerequisiteIds: string[];
}

export interface OfferingRequest {
  courseId: string;
  semesterId: string;
  sectionCode: string;
  capacity: number;
  professorIds: string[];
}

export interface Semester {
  id: string;
  academicYearId: string;
  academicYearName: string;
  code: string;
  name: string;
  startsOn: string;
  endsOn: string;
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
  bio?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  phoneNumber?: string | null;
  avatarDataUrl?: string | null;
}

export interface StaffInvitationRequest {
  email: string;
  displayName: string;
  role: 'ADMIN' | 'PROFESSOR';
}

export interface StaffInvitationResponse {
  userId: string;
  email: string;
  displayName: string;
  role: 'ADMIN' | 'PROFESSOR';
  status: AccountStatus;
}

export interface CompleteStaffInvitationRequest {
  email: string;
  code: string;
  newPassword: string;
}

export interface SystemSettingsResponse {
  studentRegistrationEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  updatedAt: string;
}

export interface UpdateSystemSettingsRequest {
  studentRegistrationEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface UpdateProfileRequest {
  displayName: string;
  bio?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  phoneNumber?: string | null;
  avatarDataUrl?: string | null;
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

export interface EligibleOffering {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  credits: number;
  semesterId: string;
  semesterName: string;
  sectionCode: string;
  capacity: number;
  seatsTaken: number;
}

export interface EnrollmentResponse {
  id: string;
  offeringId: string;
  courseId: string;
  semesterId: string;
  courseCode: string;
  courseTitle: string;
  sectionCode: string;
  semesterName: string;
  credits: number;
  status: string;
  enrolledAt: string;
}

export interface StudentSummary {
  id: string;
  displayName: string;
}

export interface SessionResponse {
  id: string;
  offeringId: string;
  resourceId: string;
  professorId: string;
  courseCode: string;
  courseTitle: string;
  sectionCode: string;
  title: string;
  startsAt: string;
  endsAt: string;
  resourceCode: string;
  resourceName: string;
  resourceLocation: string | null;
}

export type AttendanceStatusValue = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

export interface AttendanceEntryPayload {
  studentId: string;
  status: AttendanceStatusValue;
  note?: string;
}

export interface AttendanceBatchPayload {
  records: AttendanceEntryPayload[];
}

export interface AttendanceResponse {
  id: string;
  sessionId: string;
  studentId: string;
  studentName: string | null;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
  note: string | null;
  recordedAt: string;
  courseCode: string;
  courseTitle: string;
  sectionCode: string;
  startsAt: string;
  endsAt: string;
}

export interface ReservationResponse {
  id: string;
  resourceId: string;
  resourceCode: string;
  resourceName: string;
  requesterId: string;
  purpose: string;
  startsAt: string;
  endsAt: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reviewedBy: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReservationRequestPayload {
  resourceId: string;
  purpose: string;
  startsAt: string;
  endsAt: string;
}

export type ComplaintCategory =
  | 'ACADEMIC'
  | 'FACILITIES'
  | 'TECHNICAL'
  | 'SAFETY'
  | 'OTHER';

export interface CreateComplaintRequest {
  category: ComplaintCategory;
  title: string;
  description: string;
}

export interface ComplaintResponse {
  id: string;
  ticketCode: string;
  ownerId: string;
  category: string;
  title: string;
  description: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'WAITING_FOR_STUDENT' | 'RESOLVED' | 'CLOSED';
  assigneeId: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface ComplaintCommentResponse {
  id: string;
  authorId: string;
  authorName: string;
  visibility: string;
  body: string;
  createdAt: string;
}

export interface ComplaintStatusChangeResponse {
  id: string;
  actorId: string;
  fromStatus: string | null;
  toStatus: string;
  createdAt: string;
}

export interface ComplaintDetailResponse {
  complaint: ComplaintResponse;
  comments: ComplaintCommentResponse[];
  history: ComplaintStatusChangeResponse[];
}

export interface NotificationResponse {
  id: string;
  category: string;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface UnreadCountResponse {
  count: number;
}

export interface AnnouncementResponse {
  id: string;
  title: string;
  body: string;
  audienceRoles: string[];
  publisherId: string;
  publishedAt: string;
  offeringId: string | null;
}

export interface CourseAnnouncementRequest {
  title: string;
  body: string;
  sendEmail: boolean;
}

export interface CourseMaterialResponse {
  id: string;
  offeringId: string;
  title: string;
  description: string;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  uploaderId: string;
  createdAt: string;
}

export interface WindowRequest {
  semesterId: string;
  opensAt: string;
  closesAt: string;
  maxCreditsPerStudent: number;
}

export interface SessionRequest {
  offeringId: string;
  resourceId: string;
  professorUserId?: string;
  title: string;
  startsAt: string;
  endsAt: string;
}

export interface ScheduleSeriesRequest {
  offeringId: string;
  resourceId: string;
  professorUserId: string;
  title: string;
  startsOn: string;
  endsOn: string;
  dayOfWeek: number;
  startsAt: string;
  endsAt: string;
}

export interface ScheduleSeriesResponse extends ScheduleSeriesRequest {
  id: string;
}

export interface ScheduleBreakRequest {
  semesterId: string;
  title: string;
  startsOn: string;
  endsOn: string;
  dayOfWeek: number;
  startsAt: string;
  endsAt: string;
}

export interface ScheduleBreakResponse extends ScheduleBreakRequest {
  id: string;
}

export interface WindowResponse {
  id: string;
  semesterId: string;
  opensAt: string;
  closesAt: string;
  maxCreditsPerStudent: number;
  cancelledAt: string | null;
}

export interface ResourceRequest {
  code: string;
  name: string;
  kind: 'ROOM' | 'LAB' | 'EQUIPMENT';
  location?: string | null;
  capacity: number;
  status: 'AVAILABLE' | 'MAINTENANCE' | 'RETIRED';
  description?: string | null;
}

export interface ReservationDecisionRequest {
  decision: 'APPROVE' | 'REJECT';
  note?: string | null;
}

export interface ResourceResponse {
  id: string;
  code: string;
  name: string;
  kind: 'ROOM' | 'LAB' | 'EQUIPMENT';
  location: string | null;
  capacity: number;
  status: 'AVAILABLE' | 'MAINTENANCE' | 'RETIRED';
  description: string | null;
  archivedAt: string | null;
}

export interface SecurityEventResponse {
  id: string;
  actorUserId: string | null;
  targetUserId: string | null;
  eventType: string;
  safeMetadata: string | null;
  createdAt: string;
}

export interface AuditEventResponse {
  id: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  safeMetadata: string | null;
  requestId: string | null;
  createdAt: string;
}

export interface ActuatorMetricsResponse {
  names: string[];
}

export interface NotificationPreferenceResponse {
  inAppEnabled: boolean;
  emailEnabled: boolean;
  updatedAt: string;
}

export interface NotificationPreferenceRequest {
  inAppEnabled: boolean;
  emailEnabled: boolean;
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
