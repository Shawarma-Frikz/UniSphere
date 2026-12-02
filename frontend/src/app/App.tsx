import { QueryClientProvider } from '@tanstack/react-query';
import { Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { AuthProvider } from './AuthContext';
import { queryClient } from './queryClient';
import { ROUTES } from './routes';
import { AdminCataloguePage } from '../routes/AdminCataloguePage';
import { AdminComplaintsPage } from '../routes/AdminComplaintsPage';
import { AdminEnrollmentControlsPage } from '../routes/AdminEnrollmentControlsPage';
import { AdminOrganizationPage } from '../routes/AdminOrganizationPage';
import { AdminOverviewPage } from '../routes/AdminOverviewPage';
import { AdminReservationsPage } from '../routes/AdminReservationsPage';
import { AdminResourcesPage } from '../routes/AdminResourcesPage';
import { AdminSchedulesPage } from '../routes/AdminSchedulesPage';
import { AdminUsersPage } from '../routes/AdminUsersPage';
import { CataloguePage } from '../routes/CataloguePage';
import { EnrollPage } from '../routes/EnrollPage';
import { ForgotPasswordPage } from '../routes/ForgotPasswordPage';
import { LandingPage } from '../routes/LandingPage';
import { LoginPage } from '../routes/LoginPage';
import { MyEnrollmentsPage } from '../routes/MyEnrollmentsPage';
import { NotFoundPage } from '../routes/NotFoundPage';
import { NotificationsPage } from '../routes/NotificationsPage';
import { ProfessorAttendancePage } from '../routes/ProfessorAttendancePage';
import { ProfessorCommunicationsPage } from '../routes/ProfessorCommunicationsPage';
import { ProfessorCoursesPage } from '../routes/ProfessorCoursesPage';
import { ProfessorGradesPage } from '../routes/ProfessorGradesPage';
import { ProfessorOverviewPage } from '../routes/ProfessorOverviewPage';
import { ProfessorRosterPage } from '../routes/ProfessorRosterPage';
import { ProfilePage } from '../routes/ProfilePage';
import { RegisterPage } from '../routes/RegisterPage';
import { ResetPasswordPage } from '../routes/ResetPasswordPage';
import { SettingsPage } from '../routes/SettingsPage';
import { StudentAttendancePage } from '../routes/StudentAttendancePage';
import { StudentComplaintsPage } from '../routes/StudentComplaintsPage';
import { StudentGradesPage } from '../routes/StudentGradesPage';
import { StudentOverviewPage } from '../routes/StudentOverviewPage';
import { StudentReservationsPage } from '../routes/StudentReservationsPage';
import { StudentTimetablePage } from '../routes/StudentTimetablePage';
import { SuperAdminAuditPage } from '../routes/SuperAdminAuditPage';
import { SuperAdminOverviewPage } from '../routes/SuperAdminOverviewPage';
import { SuperAdminRolesPage } from '../routes/SuperAdminRolesPage';
import { SuperAdminSystemPage } from '../routes/SuperAdminSystemPage';
import { UnauthorizedPage } from '../routes/UnauthorizedPage';
import { VerifyEmailPage } from '../routes/VerifyEmailPage';

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Routes>
            <Route path={ROUTES.home} element={<LandingPage />} />
            <Route path={ROUTES.catalogue} element={<CataloguePage />} />
            <Route path={ROUTES.login} element={<LoginPage />} />
            <Route path={ROUTES.register} element={<RegisterPage />} />
            <Route path={ROUTES.verifyEmail} element={<VerifyEmailPage />} />
            <Route path={ROUTES.forgotPassword} element={<ForgotPasswordPage />} />
            <Route path={ROUTES.resetPassword} element={<ResetPasswordPage />} />
            <Route path={ROUTES.student} element={<StudentOverviewPage />} />
            <Route path={ROUTES.studentTimetable} element={<StudentTimetablePage />} />
            <Route path={ROUTES.studentAttendance} element={<StudentAttendancePage />} />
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
            <Route path={ROUTES.professorCommunications} element={<ProfessorCommunicationsPage />} />
            <Route path={ROUTES.admin} element={<AdminOverviewPage />} />
            <Route path={ROUTES.adminOrganization} element={<AdminOrganizationPage />} />
            <Route path={ROUTES.adminCatalogue} element={<AdminCataloguePage />} />
            <Route path={ROUTES.adminEnrollmentControls} element={<AdminEnrollmentControlsPage />} />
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
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
