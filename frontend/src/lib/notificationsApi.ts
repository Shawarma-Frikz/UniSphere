import { apiClient, normalizeApiError } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type {
  NotificationResponse,
  PageResponse,
  UnreadCountResponse,
} from '../types/api';

export const notificationsQueryKeys = {
  list: (page: number, size: number) =>
    ['notifications', 'list', page, size] as const,
  unreadCount: ['notifications', 'unread-count'] as const,
};

export async function fetchNotificationsPage(
  page = 0,
  size = 10,
  signal?: AbortSignal,
): Promise<PageResponse<NotificationResponse>> {
  try {
    const response = await apiClient.get<PageResponse<NotificationResponse>>(
      API_ENDPOINTS.communication.notificationsMe,
      {
        params: { page, size },
        signal,
      },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function fetchUnreadNotificationCount(
  signal?: AbortSignal,
): Promise<UnreadCountResponse> {
  try {
    const response = await apiClient.get<UnreadCountResponse>(
      API_ENDPOINTS.communication.unreadCount,
      { signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await apiClient.patch(
      API_ENDPOINTS.communication.markNotificationRead(notificationId),
    );
  } catch (error) {
    throw normalizeApiError(error);
  }
}
