import { apiClient, normalizeApiError } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type {
  NotificationPreferenceRequest,
  NotificationPreferenceResponse,
} from '../types/api';

export const settingsQueryKeys = {
  notificationPreferences: ['settings', 'notification-preferences'] as const,
};

export async function fetchNotificationPreferences(
  signal?: AbortSignal,
): Promise<NotificationPreferenceResponse> {
  try {
    const response = await apiClient.get<NotificationPreferenceResponse>(
      API_ENDPOINTS.communication.notificationPreferences,
      { signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function updateNotificationPreferences(
  payload: NotificationPreferenceRequest,
): Promise<NotificationPreferenceResponse> {
  try {
    const response = await apiClient.put<NotificationPreferenceResponse>(
      API_ENDPOINTS.communication.notificationPreferences,
      payload,
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}
