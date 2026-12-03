import { apiClient, normalizeApiError } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type {
  SystemSettingsResponse,
  UpdateSystemSettingsRequest,
} from '../types/api';

export const systemSettingsQueryKeys = {
  public: ['system', 'settings'] as const,
  admin: ['super-admin', 'system-settings'] as const,
};

export async function fetchPublicSystemSettings(
  signal?: AbortSignal,
): Promise<SystemSettingsResponse> {
  try {
    const response = await apiClient.get<SystemSettingsResponse>(
      API_ENDPOINTS.system.settings,
      { signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function fetchAdminSystemSettings(
  signal?: AbortSignal,
): Promise<SystemSettingsResponse> {
  try {
    const response = await apiClient.get<SystemSettingsResponse>(
      API_ENDPOINTS.admin.systemSettings,
      { signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function updateAdminSystemSettings(
  payload: UpdateSystemSettingsRequest,
): Promise<SystemSettingsResponse> {
  try {
    const response = await apiClient.put<SystemSettingsResponse>(
      API_ENDPOINTS.admin.systemSettings,
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}
