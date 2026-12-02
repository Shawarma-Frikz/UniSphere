import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import * as superAdminApi from '../lib/superAdminApi';
import { SuperAdminAuditPage } from './SuperAdminAuditPage';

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

vi.mock('../lib/superAdminApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/superAdminApi')>(
    '../lib/superAdminApi',
  );
  return {
    ...actual,
    fetchAuditEvents: vi.fn(),
    fetchSecurityEvents: vi.fn(),
  };
});

function renderAuditPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/super-admin/audit']}>
          <SuperAdminAuditPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('SuperAdminAuditPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'tok-sa',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'sa-1',
        email: 'root@unisphere.edu',
        displayName: 'Root Admin',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['SUPER_ADMIN'],
        permissions: ['AUDIT_EVENT_READ', 'SECURITY_EVENT_READ'],
      },
    });
  });

  it('loads audit and security events, validates entity UUID filter, and applies supported server filters', async () => {
    const user = userEvent.setup();

    vi.mocked(superAdminApi.fetchAuditEvents).mockResolvedValue([
      {
        id: 'aud-1',
        actorUserId: 'adm-1',
        action: 'COMPLAINT_STATUS_CHANGED',
        entityType: 'COMPLAINT',
        entityId: '11111111-1111-1111-1111-111111111111',
        safeMetadata: 'from=OPEN;to=IN_PROGRESS',
        requestId: 'req-aud-1',
        createdAt: '2026-12-02T17:00:00Z',
      },
    ]);

    vi.mocked(superAdminApi.fetchSecurityEvents).mockResolvedValue([
      {
        id: 'sec-1',
        actorUserId: 'u-1',
        targetUserId: 'u-1',
        eventType: 'LOGIN_SUCCEEDED',
        safeMetadata: 'method=password',
        createdAt: '2026-12-02T16:50:00Z',
      },
    ]);

    renderAuditPage();

    expect(
      await screen.findByText('COMPLAINT_STATUS_CHANGED · COMPLAINT'),
    ).toBeInTheDocument();
    expect(screen.getByText('from=OPEN;to=IN_PROGRESS')).toBeInTheDocument();
    expect(screen.getByText('LOGIN_SUCCEEDED')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter by entity UUID'), {
      target: { value: 'not-a-uuid' },
    });
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(
      await screen.findByText('Entity ID filter must be a valid UUID.'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter by entity type'), {
      target: { value: 'COMPLAINT' },
    });
    fireEvent.change(screen.getByLabelText('Filter by entity UUID'), {
      target: { value: '11111111-1111-1111-1111-111111111111' },
    });
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      expect(superAdminApi.fetchAuditEvents).toHaveBeenLastCalledWith(
        50,
        expect.any(AbortSignal),
        {
          entityType: 'COMPLAINT',
          entityId: '11111111-1111-1111-1111-111111111111',
        },
      );
    });
  });
});
