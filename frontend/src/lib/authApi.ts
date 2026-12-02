import { apiClient, clearCachedCsrfToken, normalizeApiError } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type {
  CurrentUserResponse,
  LoginRequest,
  RegisterRequest,
  RegistrationAccepted,
  TokenResponse,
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

export async function fetchCurrentUser(): Promise<CurrentUserResponse> {
  try {
    const response = await apiClient.get<CurrentUserResponse>(API_ENDPOINTS.users.me);
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}
