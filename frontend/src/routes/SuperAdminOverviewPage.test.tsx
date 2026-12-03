import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as adminApi from '../lib/adminApi';
import * as authApi from '../lib/authApi';
import * as publicApi from '../lib/publicApi';
import * as superAdminApi from '../lib/superAdminApi';
import { SuperAdminOverviewPage } from './SuperAdminOverviewPage';

vi.mock('../lib/authApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/authApi')>(
    '../lib/authApi',
  );
  return {
    ...actual,
    refreshAuthSession: vi.fn(),
    logoutAuthSession: vi.fn(),
  };
});

vi.mock('../lib/publicApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/publicApi')>(
    '../lib/publicApi',
  );
  return {
    ...actual,
    fetchFoundationStatus: vi.fn(),
  };
});

vi.mock('../lib/adminApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/adminApi')>(
    '../lib/adminApi',
  );
  return {
    ...actual,
    fetchAdminUsers: vi.fn(),
  };
});

vi.mock('../lib/superAdminApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/superAdminApi')>(
    '../lib/superAdminApi',
  );
  return {
    ...actual,
    fetchAdminRoles: vi.fn(),
    fetchAdminPermissions: vi.fn(),
    fetchSecurityEvents: vi.fn(),
    fetchAuditEvents: vi.fn(),
    fetchActuatorMetricNames: vi.fn(),
  };
});

const EMPTY_USERS = {
  content: [],
  page: 0,
  size: 5,
  totalElements: 0,
  totalPages: 0,
};

function mockSuperAdminEmpty() {
  vi.mocked(publicApi.fetchFoundationStatus).mockResolvedValue({
    application: 'UniSphere',
    status: 'ready',
    latencyMs: 5,
  });
  vi.mocked(adminApi.fetchAdminUsers).mockResolvedValue(EMPTY_USERS);
  vi.mocked(superAdminApi.fetchAdminRoles).mockResolvedValue([]);
  vi.mocked(superAdminApi.fetchAdminPermissions).mockResolvedValue([]);
  vi.mocked(superAdminApi.fetchSecurityEvents).mockResolvedValue([]);
  vi.mocked(superAdminApi.fetchAuditEvents).mockResolvedValue([]);
  vi.mocked(superAdminApi.fetchActuatorMetricNames).mockResolvedValue({ names: [] });
}

function renderSuperAdminOverview() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/super-admin']}>
          <SuperAdminOverviewPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('SuperAdminOverviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('prompts unauthenticated visitors to sign in without calling governance endpoints', () => {
    renderSuperAdminOverview();

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /sign in to view the super-admin overview/i,
      }),
    ).toBeInTheDocument();
    expect(superAdminApi.fetchAuditEvents).not.toHaveBeenCalled();
  });

  it('shows forbidden view when signed-in user holds ADMIN without SUPER_ADMIN', async () => {
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'admin-jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 'a-1',
        email: 'admin@unisphere.local',
        displayName: 'Regular Admin',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['ADMIN'],
        permissions: ['USER_READ'],
      },
    });

    renderSuperAdminOverview();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /super-admin role required/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Access denied')).toBeInTheDocument();
    expect(superAdminApi.fetchAuditEvents).not.toHaveBeenCalled();
  });

  it('renders live governance data, roles, permissions, security/audit events, and metrics', async () => {
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'super-jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 'sa-1',
        email: 'super@unisphere.local',
        displayName: 'System Administrator',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['SUPER_ADMIN'],
        permissions: [
          'USER_READ',
          'USER_CREATE',
          'ROLE_PERMISSION_ASSIGN',
          'SECURITY_EVENT_READ',
          'AUDIT_EVENT_READ',
        ],
      },
    });

    vi.mocked(publicApi.fetchFoundationStatus).mockResolvedValue({
      application: 'UniSphere',
      status: 'ready',
      latencyMs: 6,
    });
    vi.mocked(adminApi.fetchAdminUsers).mockResolvedValue({
      content: [
        {
          id: 'u-1',
          email: 'student@gmail.com',
          displayName: 'Idris Student',
          status: 'ACTIVE',
          emailVerifiedAt: '2026-12-01T08:00:00Z',
          roles: ['STUDENT'],
          permissions: [],
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(superAdminApi.fetchAdminRoles).mockResolvedValue([
      'STUDENT',
      'PROFESSOR',
      'ADMIN',
      'SUPER_ADMIN',
    ]);
    vi.mocked(superAdminApi.fetchAdminPermissions).mockResolvedValue([
      'USER_READ',
      'USER_ROLE_ASSIGN',
      'AUDIT_EVENT_READ',
    ]);
    vi.mocked(superAdminApi.fetchSecurityEvents).mockResolvedValue([
      {
        id: 'se-1',
        actorUserId: 'sa-1',
        targetUserId: 'u-1',
        eventType: 'USER_ROLES_CHANGED',
        safeMetadata: 'roles=PROFESSOR',
        createdAt: '2026-12-02T10:00:00Z',
      },
    ]);
    vi.mocked(superAdminApi.fetchAuditEvents).mockResolvedValue([
      {
        id: 'ae-1',
        actorUserId: 'sa-1',
        action: 'ANNOUNCEMENT_PUBLISHED',
        entityType: 'ANNOUNCEMENT',
        entityId: 'ann-1',
        safeMetadata: 'audiences=STUDENT',
        requestId: 'req-audit-1',
        createdAt: '2026-12-02T11:00:00Z',
      },
    ]);
    vi.mocked(superAdminApi.fetchActuatorMetricNames).mockResolvedValue({
      names: [
        'http.server.requests',
        'unisphere.cache.operations',
        'unisphere.rate_limit.checks',
      ],
    });

    renderSuperAdminOverview();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /welcome, system administrator/i,
      }),
    ).toBeInTheDocument();

    expect(await screen.findByText('Idris Student')).toBeInTheDocument();
    expect(screen.getByText('USER_ROLE_ASSIGN')).toBeInTheDocument();
    expect(screen.getByText('USER_ROLES_CHANGED')).toBeInTheDocument();
    expect(screen.getByText('ANNOUNCEMENT_PUBLISHED')).toBeInTheDocument();
    expect(screen.getByText('unisphere.cache.operations')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /invite instructors & admins/i }),
    ).toHaveAttribute('href', '/admin/users');
    expect(
      screen.getByRole('link', { name: /admin operations/i, hidden: true }),
    ).toHaveAttribute('href', '/admin');
  });

  it('renders clear empty states when no security or audit events exist', async () => {
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'super-jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 'sa-1',
        email: 'super@unisphere.local',
        displayName: 'System Administrator',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['SUPER_ADMIN'],
        permissions: [
          'USER_READ',
          'ROLE_PERMISSION_ASSIGN',
          'SECURITY_EVENT_READ',
          'AUDIT_EVENT_READ',
        ],
      },
    });
    mockSuperAdminEmpty();

    renderSuperAdminOverview();

    expect(
      await screen.findByText(/no security events recorded/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/no audit events recorded yet/i),
    ).toBeInTheDocument();
  });

  it('isolates audit API failures with retry support', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'super-jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 'sa-1',
        email: 'super@unisphere.local',
        displayName: 'System Administrator',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['SUPER_ADMIN'],
        permissions: ['AUDIT_EVENT_READ'],
      },
    });
    mockSuperAdminEmpty();
    vi.mocked(superAdminApi.fetchAuditEvents)
      .mockRejectedValueOnce(
        new ApiClientError({
          message: 'Audit service unreachable.',
          status: 503,
          code: 'SERVICE_UNAVAILABLE',
          requestId: 'req-sa-503',
          isNetworkError: false,
        }),
      )
      .mockResolvedValueOnce([]);

    renderSuperAdminOverview();

    expect(
      await screen.findByText('Audit events unavailable'),
    ).toBeInTheDocument();
    expect(screen.getByText('REQ / req-sa-503')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^retry$/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/no audit events recorded yet/i),
      ).toBeInTheDocument();
    });
  });
});
