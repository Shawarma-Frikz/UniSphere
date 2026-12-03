import { lazy, Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { SystemRuntimeNotice } from '../components/SystemRuntimeNotice';
import { AuthProvider } from './AuthContext';
import { queryClient } from './queryClient';
import { ROUTES } from './routes';

const AdminCataloguePage = lazy(async () => ({
  default: (await import('../routes/AdminCataloguePage')).AdminCataloguePage,
}));
const AdminComplaintsPage = lazy(async () => ({
  default: (await import('../routes/AdminComplaintsPage')).AdminComplaintsPage,
}));
const AdminEnrollmentControlsPage = lazy(async () => ({
  default: (await import('../routes/AdminEnrollmentControlsPage')).AdminEnrollmentControlsPage,
}));
const AdminOrganizationPage = lazy(async () => ({
  default: (await import('../routes/AdminOrganizationPage')).AdminOrganizationPage,
}));
const AdminOverviewPage = lazy(async () => ({
  default: (await import('../routes/AdminOverviewPage')).AdminOverviewPage,
}));
const AdminReservationsPage = lazy(async () => ({
  default: (await import('../routes/AdminReservationsPage')).AdminReservationsPage,
}));
const AdminResourcesPage = lazy(async () => ({
  default: (await import('../routes/AdminResourcesPage')).AdminResourcesPage,
}));
const AdminSchedulesPage = lazy(async () => ({
  default: (await import('../routes/AdminSchedulesPage')).AdminSchedulesPage,
}));
const AdminUsersPage = lazy(async () => ({
  default: (await import('../routes/AdminUsersPage')).AdminUsersPage,
}));
const AcceptInvitationPage = lazy(async () => ({
  default: (await import('../routes/AcceptInvitationPage')).AcceptInvitationPage,
}));
const CataloguePage = lazy(async () => ({
  default: (await import('../routes/CataloguePage')).CataloguePage,
}));
const EnrollPage = lazy(async () => ({
  default: (await import('../routes/EnrollPage')).EnrollPage,
}));
const ForgotPasswordPage = lazy(async () => ({
  default: (await import('../routes/ForgotPasswordPage')).ForgotPasswordPage,
}));
const LandingPage = lazy(async () => ({
  default: (await import('../routes/LandingPage')).LandingPage,
}));
const LoginPage = lazy(async () => ({
  default: (await import('../routes/LoginPage')).LoginPage,
}));
const MyEnrollmentsPage = lazy(async () => ({
  default: (await import('../routes/MyEnrollmentsPage')).MyEnrollmentsPage,
}));
const NotFoundPage = lazy(async () => ({
  default: (await import('../routes/NotFoundPage')).NotFoundPage,
}));
const NotificationsPage = lazy(async () => ({
  default: (await import('../routes/NotificationsPage')).NotificationsPage,
}));
const ProfessorAttendancePage = lazy(async () => ({
  default: (await import('../routes/ProfessorAttendancePage')).ProfessorAttendancePage,
}));
const ProfessorCommunicationsPage = lazy(async () => ({
  default: (await import('../routes/ProfessorCommunicationsPage')).ProfessorCommunicationsPage,
}));
const ProfessorCoursesPage = lazy(async () => ({
  default: (await import('../routes/ProfessorCoursesPage')).ProfessorCoursesPage,
}));
const ProfessorGradesPage = lazy(async () => ({
  default: (await import('../routes/ProfessorGradesPage')).ProfessorGradesPage,
}));
const ProfessorOverviewPage = lazy(async () => ({
  default: (await import('../routes/ProfessorOverviewPage')).ProfessorOverviewPage,
}));
const ProfessorRosterPage = lazy(async () => ({
  default: (await import('../routes/ProfessorRosterPage')).ProfessorRosterPage,
}));
const ProfilePage = lazy(async () => ({
  default: (await import('../routes/ProfilePage')).ProfilePage,
}));
const RegisterPage = lazy(async () => ({
  default: (await import('../routes/RegisterPage')).RegisterPage,
}));
const ResetPasswordPage = lazy(async () => ({
  default: (await import('../routes/ResetPasswordPage')).ResetPasswordPage,
}));
const SettingsPage = lazy(async () => ({
  default: (await import('../routes/SettingsPage')).SettingsPage,
}));
const StudentAttendancePage = lazy(async () => ({
  default: (await import('../routes/StudentAttendancePage')).StudentAttendancePage,
}));
const StudentCommunicationsPage = lazy(async () => ({
  default: (await import('../routes/StudentCommunicationsPage')).StudentCommunicationsPage,
}));
const StudentComplaintsPage = lazy(async () => ({
  default: (await import('../routes/StudentComplaintsPage')).StudentComplaintsPage,
}));
const StudentGradesPage = lazy(async () => ({
  default: (await import('../routes/StudentGradesPage')).StudentGradesPage,
}));
const StudentOverviewPage = lazy(async () => ({
  default: (await import('../routes/StudentOverviewPage')).StudentOverviewPage,
}));
const StudentReservationsPage = lazy(async () => ({
  default: (await import('../routes/StudentReservationsPage')).StudentReservationsPage,
}));
const StudentTimetablePage = lazy(async () => ({
  default: (await import('../routes/StudentTimetablePage')).StudentTimetablePage,
}));
const SuperAdminAuditPage = lazy(async () => ({
  default: (await import('../routes/SuperAdminAuditPage')).SuperAdminAuditPage,
}));
const SuperAdminOverviewPage = lazy(async () => ({
  default: (await import('../routes/SuperAdminOverviewPage')).SuperAdminOverviewPage,
}));
const SuperAdminRolesPage = lazy(async () => ({
  default: (await import('../routes/SuperAdminRolesPage')).SuperAdminRolesPage,
}));
const SuperAdminSystemPage = lazy(async () => ({
  default: (await import('../routes/SuperAdminSystemPage')).SuperAdminSystemPage,
}));
const UnauthorizedPage = lazy(async () => ({
  default: (await import('../routes/UnauthorizedPage')).UnauthorizedPage,
}));
const VerifyEmailPage = lazy(async () => ({
  default: (await import('../routes/VerifyEmailPage')).VerifyEmailPage,
}));

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen items-center justify-center bg-(--bg-canvas) px-6 text-sm text-(--text-primary)"
    >
      Loading UniSphere…
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SystemRuntimeNotice />
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              <Route path={ROUTES.home} element={<LandingPage />} />
              <Route path={ROUTES.catalogue} element={<CataloguePage />} />
              <Route path={ROUTES.login} element={<LoginPage />} />
              <Route path={ROUTES.register} element={<RegisterPage />} />
              <Route path={ROUTES.verifyEmail} element={<VerifyEmailPage />} />
              <Route path={ROUTES.forgotPassword} element={<ForgotPasswordPage />} />
              <Route path={ROUTES.resetPassword} element={<ResetPasswordPage />} />
              <Route
                path={ROUTES.acceptInvitation}
                element={<AcceptInvitationPage />}
              />
              <Route path={ROUTES.student} element={<StudentOverviewPage />} />
              <Route path={ROUTES.studentTimetable} element={<StudentTimetablePage />} />
              <Route path={ROUTES.studentAttendance} element={<StudentAttendancePage />} />
              <Route
                path={ROUTES.studentCommunications}
                element={<StudentCommunicationsPage />}
              />
              <Route path={ROUTES.studentGrades} element={<StudentGradesPage />} />
              <Route path={ROUTES.studentReservations} element={<StudentReservationsPage />} />
              <Route path={ROUTES.studentComplaints} element={<StudentComplaintsPage />} />
              <Route path={ROUTES.enroll} element={<EnrollPage />} />
              <Route path={ROUTES.enrollments} element={<MyEnrollmentsPage />} />
              <Route path={ROUTES.professor} element={<ProfessorOverviewPage />} />
              <Route path={ROUTES.professorCourses} element={<ProfessorCoursesPage />} />
              <Route path={ROUTES.professorRoster} element={<ProfessorRosterPage />} />
              <Route path={ROUTES.professorAttendance} element={<ProfessorAttendancePage />} />
              <Route path={ROUTES.professorGrades} element={<ProfessorGradesPage />} />
              <Route
                path={ROUTES.professorCommunications}
                element={<ProfessorCommunicationsPage />}
              />
              <Route path={ROUTES.admin} element={<AdminOverviewPage />} />
              <Route path={ROUTES.adminOrganization} element={<AdminOrganizationPage />} />
              <Route path={ROUTES.adminCatalogue} element={<AdminCataloguePage />} />
              <Route
                path={ROUTES.adminEnrollmentControls}
                element={<AdminEnrollmentControlsPage />}
              />
              <Route path={ROUTES.adminSchedules} element={<AdminSchedulesPage />} />
              <Route path={ROUTES.adminResources} element={<AdminResourcesPage />} />
              <Route path={ROUTES.adminReservations} element={<AdminReservationsPage />} />
              <Route path={ROUTES.adminUsers} element={<AdminUsersPage />} />
              <Route path={ROUTES.adminComplaints} element={<AdminComplaintsPage />} />
              <Route path={ROUTES.superAdmin} element={<SuperAdminOverviewPage />} />
              <Route path={ROUTES.superAdminRoles} element={<SuperAdminRolesPage />} />
              <Route path={ROUTES.superAdminSystem} element={<SuperAdminSystemPage />} />
              <Route path={ROUTES.superAdminAudit} element={<SuperAdminAuditPage />} />
              <Route path={ROUTES.profile} element={<ProfilePage />} />
              <Route path={ROUTES.settings} element={<SettingsPage />} />
              <Route path={ROUTES.notifications} element={<NotificationsPage />} />
              <Route path={ROUTES.unauthorized} element={<UnauthorizedPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
