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
  rolePermissions: (roleName: string) =>
    ['super-admin', 'role-permissions', roleName] as const,
  securityEvents: (limit: number) =>
    ['super-admin', 'security-events', limit] as const,
  auditEvents: (limit: number, entityType = '', entityId = '') =>
    ['super-admin', 'audit-events', limit, entityType, entityId] as const,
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

export async function fetchRolePermissions(
  roleName: string,
  signal?: AbortSignal,
): Promise<string[]> {
  try {
    const response = await apiClient.get<string[]>(
      API_ENDPOINTS.admin.rolePermissions(roleName),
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
  filters?: { entityType?: string; entityId?: string },
): Promise<AuditEventResponse[]> {
  const trimmedType = filters?.entityType?.trim() ?? '';
  const trimmedEntityId = filters?.entityId?.trim() ?? '';
  try {
    const response = await apiClient.get<AuditEventResponse[]>(
      API_ENDPOINTS.admin.auditEvents,
      {
        params: {
          limit,
          ...(trimmedType.length > 0 ? { entityType: trimmedType } : {}),
          ...(trimmedEntityId.length > 0 ? { entityId: trimmedEntityId } : {}),
        },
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
