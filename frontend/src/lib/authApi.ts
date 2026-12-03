import { apiClient, clearCachedCsrfToken, normalizeApiError } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type {
  CurrentUserResponse,
  CompleteStaffInvitationRequest,
  EmailRequest,
  LoginRequest,
  PasswordResetRequest,
  RegisterRequest,
  RegistrationAccepted,
  TokenResponse,
  UpdateProfileRequest,
  VerifyEmailRequest,
} from '../types/api';

export async function registerAccount(
  payload: RegisterRequest,
): Promise<RegistrationAccepted> {
  try {
    const response = await apiClient.post<RegistrationAccepted>(
      API_ENDPOINTS.auth.register,
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function verifyEmailCode(payload: VerifyEmailRequest): Promise<void> {
  try {
    await apiClient.post(API_ENDPOINTS.auth.verifyEmail, payload);
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function resendVerificationCode(
  payload: EmailRequest,
): Promise<RegistrationAccepted> {
  try {
    const response = await apiClient.post<RegistrationAccepted>(
      API_ENDPOINTS.auth.resendVerification,
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function requestPasswordReset(
  payload: EmailRequest,
): Promise<RegistrationAccepted> {
  try {
    const response = await apiClient.post<RegistrationAccepted>(
      API_ENDPOINTS.auth.passwordResetRequest,
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function confirmPasswordReset(
  payload: PasswordResetRequest,
): Promise<void> {
  try {
    await apiClient.post(API_ENDPOINTS.auth.passwordResetConfirm, payload);
    clearCachedCsrfToken();
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function completeStaffInvitation(
  payload: CompleteStaffInvitationRequest,
): Promise<void> {
  try {
    await apiClient.post(API_ENDPOINTS.auth.staffInvitationComplete, payload);
    clearCachedCsrfToken();
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function loginWithPassword(payload: LoginRequest): Promise<TokenResponse> {
  try {
    const response = await apiClient.post<TokenResponse>(
      API_ENDPOINTS.auth.login,
      payload,
    );
    clearCachedCsrfToken();
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function refreshAuthSession(): Promise<TokenResponse> {
  try {
    const response = await apiClient.post<TokenResponse>(API_ENDPOINTS.auth.refresh);
    clearCachedCsrfToken();
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function logoutAuthSession(): Promise<void> {
  try {
    await apiClient.post(API_ENDPOINTS.auth.logout);
  } catch (error) {
    throw normalizeApiError(error);
  } finally {
    clearCachedCsrfToken();
  }
}

export async function fetchCurrentUser(
  signal?: AbortSignal,
): Promise<CurrentUserResponse> {
  try {
    const response = await apiClient.get<CurrentUserResponse>(
      API_ENDPOINTS.users.me,
      { signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function updateCurrentUserProfile(
  payload: UpdateProfileRequest,
): Promise<CurrentUserResponse> {
  try {
    const response = await apiClient.put<CurrentUserResponse>(
      API_ENDPOINTS.users.me,
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}
