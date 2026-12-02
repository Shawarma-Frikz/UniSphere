import { apiClient, normalizeApiError, resolveApiBaseUrl } from './apiClient';
import { API_ENDPOINTS } from './endpoints';
import type {
  ActuatorMetricsResponse,
  AuditEventResponse,
  SecurityEventResponse,
} from '../types/api';

export const superAdminQueryKeys = {
  roles: ['super-admin', 'roles'] as const,
  permissions: ['super-admin', 'permissions'] as const,
  securityEvents: (limit: number) =>
    ['super-admin', 'security-events', limit] as const,
  auditEvents: (limit: number) =>
    ['super-admin', 'audit-events', limit] as const,
  actuatorMetrics: ['super-admin', 'actuator-metrics'] as const,
};

function resolveBackendRootUrl(): string {
  return resolveApiBaseUrl().replace(/\/api\/v1$/, '');
}

export async function fetchAdminRoles(signal?: AbortSignal): Promise<string[]> {
  try {
    const response = await apiClient.get<string[]>(API_ENDPOINTS.admin.roles, {
      signal,
    });
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function fetchAdminPermissions(
  signal?: AbortSignal,
): Promise<string[]> {
  try {
    const response = await apiClient.get<string[]>(
      API_ENDPOINTS.admin.permissions,
      { signal },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function fetchSecurityEvents(
  limit = 15,
  signal?: AbortSignal,
): Promise<SecurityEventResponse[]> {
  try {
    const response = await apiClient.get<SecurityEventResponse[]>(
      API_ENDPOINTS.admin.securityEvents,
      {
        params: { limit },
        signal,
      },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function fetchAuditEvents(
  limit = 15,
  signal?: AbortSignal,
): Promise<AuditEventResponse[]> {
  try {
    const response = await apiClient.get<AuditEventResponse[]>(
      API_ENDPOINTS.admin.auditEvents,
      {
        params: { limit },
        signal,
      },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function fetchActuatorMetricNames(
  signal?: AbortSignal,
): Promise<ActuatorMetricsResponse> {
  try {
    const response = await apiClient.get<ActuatorMetricsResponse>(
      API_ENDPOINTS.actuator.metrics,
      {
        baseURL: resolveBackendRootUrl(),
        signal,
      },
    );
    return response.data;
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function replaceRolePermissions(
  roleName: string,
  permissions: string[],
): Promise<void> {
  try {
    await apiClient.put(API_ENDPOINTS.admin.rolePermissions(roleName), {
      permissions,
    });
  } catch (error) {
    throw normalizeApiError(error);
  }
}

export async function replaceUserRoles(
  userId: string,
  roles: string[],
): Promise<void> {
  try {
    await apiClient.put(API_ENDPOINTS.admin.userRoles(userId), { roles });
  } catch (error) {
    throw normalizeApiError(error);
  }
}
