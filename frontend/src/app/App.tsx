import { QueryClientProvider } from '@tanstack/react-query';
import { Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { AuthProvider } from './AuthContext';
import { queryClient } from './queryClient';
import { ROUTES } from './routes';
import { AdminOverviewPage } from '../routes/AdminOverviewPage';
import { ForgotPasswordPage } from '../routes/ForgotPasswordPage';
import { LandingPage } from '../routes/LandingPage';
import { LoginPage } from '../routes/LoginPage';
import { NotFoundPage } from '../routes/NotFoundPage';
import { NotificationsPage } from '../routes/NotificationsPage';
import { ProfessorOverviewPage } from '../routes/ProfessorOverviewPage';
import { ProfilePage } from '../routes/ProfilePage';
import { RegisterPage } from '../routes/RegisterPage';
import { ResetPasswordPage } from '../routes/ResetPasswordPage';
import { SettingsPage } from '../routes/SettingsPage';
import { StudentOverviewPage } from '../routes/StudentOverviewPage';
import { SuperAdminOverviewPage } from '../routes/SuperAdminOverviewPage';
import { UnauthorizedPage } from '../routes/UnauthorizedPage';
import { VerifyEmailPage } from '../routes/VerifyEmailPage';

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Routes>
            <Route path={ROUTES.home} element={<LandingPage />} />
            <Route path={ROUTES.login} element={<LoginPage />} />
            <Route path={ROUTES.register} element={<RegisterPage />} />
            <Route path={ROUTES.verifyEmail} element={<VerifyEmailPage />} />
            <Route path={ROUTES.forgotPassword} element={<ForgotPasswordPage />} />
            <Route path={ROUTES.resetPassword} element={<ResetPasswordPage />} />
            <Route path={ROUTES.student} element={<StudentOverviewPage />} />
            <Route path={ROUTES.professor} element={<ProfessorOverviewPage />} />
            <Route path={ROUTES.admin} element={<AdminOverviewPage />} />
            <Route path={ROUTES.superAdmin} element={<SuperAdminOverviewPage />} />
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
