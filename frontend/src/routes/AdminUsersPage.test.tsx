import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as adminApi from '../lib/adminApi';
import * as authApi from '../lib/authApi';
import { AdminUsersPage } from './AdminUsersPage';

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

vi.mock('../lib/adminApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/adminApi')>(
    '../lib/adminApi',
  );
  return {
    ...actual,
    fetchAdminUsers: vi.fn(),
    createStaffInvitation: vi.fn(),
    resendStaffInvitation: vi.fn(),
    updateAdminUserStatus: vi.fn(),
  };
});

function renderUsersPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/users']}>
          <AdminUsersPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AdminUsersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'tok-admin',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'adm-1',
        email: 'admin@unisphere.edu',
        displayName: 'Identity Admin',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['ADMIN'],
        permissions: ['USER_READ', 'ACCOUNT_STATUS_UPDATE'],
      },
    });
    vi.mocked(adminApi.createStaffInvitation).mockResolvedValue({
      userId: 'prof-1',
      email: 'new.professor@unisphere.edu',
      displayName: 'New Professor',
      role: 'PROFESSOR',
      status: 'PENDING_VERIFICATION',
    });
    vi.mocked(adminApi.resendStaffInvitation).mockResolvedValue();
  });

  it('lists safe user summaries, filters loaded records, and updates account status without exposing secrets', async () => {
    const user = userEvent.setup();

    vi.mocked(adminApi.fetchAdminUsers).mockResolvedValue({
      content: [
        {
          id: 'stu-1',
          email: 'alice@unisphere.edu',
          displayName: 'Alice Student',
          status: 'ACTIVE',
          emailVerifiedAt: '2026-12-01T08:00:00Z',
          roles: ['STUDENT'],
          permissions: [],
        },
        {
          id: 'adm-1',
          email: 'admin@unisphere.edu',
          displayName: 'Identity Admin',
          status: 'ACTIVE',
          emailVerifiedAt: '2026-12-01T08:00:00Z',
          roles: ['ADMIN'],
          permissions: ['USER_READ', 'ACCOUNT_STATUS_UPDATE'],
        },
      ],
      page: 0,
      size: 10,
      totalElements: 2,
      totalPages: 1,
    });

    vi.mocked(adminApi.updateAdminUserStatus).mockResolvedValue();

    renderUsersPage();

    expect(await screen.findByText('Alice Student')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/password|otp|secret/i);

    await user.click(screen.getByRole('button', { name: 'Lock' }));

    await waitFor(() => {
      expect(adminApi.updateAdminUserStatus).toHaveBeenCalledWith(
        'stu-1',
        'LOCKED',
      );
    });
    expect(
      await screen.findByText('Account status updated to LOCKED.'),
    ).toBeInTheDocument();
  });

  it('lets a Super Admin invite staff with a one-time setup workflow', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'tok-super-admin',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'sa-1',
        email: 'root@unisphere.edu',
        displayName: 'Root Admin',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['SUPER_ADMIN'],
        permissions: ['USER_READ', 'USER_CREATE', 'ACCOUNT_STATUS_UPDATE'],
      },
    });
    vi.mocked(adminApi.fetchAdminUsers).mockResolvedValue({
      content: [],
      page: 0,
      size: 10,
      totalElements: 0,
      totalPages: 0,
    });

    renderUsersPage();

    await user.type(await screen.findByLabelText('Full name'), 'New Professor');
    await user.type(
      await screen.findByLabelText('Work email'),
      'new.professor@unisphere.edu',
    );
    await user.click(screen.getByRole('button', { name: 'Send invitation' }));

    await waitFor(() => {
      expect(adminApi.createStaffInvitation).toHaveBeenCalledWith(
        {
          displayName: 'New Professor',
          email: 'new.professor@unisphere.edu',
          role: 'PROFESSOR',
        },
        expect.anything(),
      );
    });
    expect(
      await screen.findByText(
        'PROFESSOR invitation sent to new.professor@unisphere.edu.',
      ),
    ).toBeInTheDocument();
  });

  it('allows invitation resends but does not activate pending staff accounts', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'tok-super-admin',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'sa-1',
        email: 'root@unisphere.edu',
        displayName: 'Root Admin',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['SUPER_ADMIN'],
        permissions: ['USER_READ', 'USER_CREATE', 'ACCOUNT_STATUS_UPDATE'],
      },
    });
    vi.mocked(adminApi.fetchAdminUsers).mockResolvedValue({
      content: [
        {
          id: 'prof-pending',
          email: 'pending.professor@unisphere.edu',
          displayName: 'Pending Professor',
          status: 'PENDING_VERIFICATION',
          emailVerifiedAt: null,
          roles: ['PROFESSOR'],
          permissions: [],
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
    });

    renderUsersPage();

    expect(await screen.findByText('Pending Professor')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Activate' }),
    ).not.toBeInTheDocument();
    const resendButton = await screen.findByRole('button', {
      name: 'Resend invitation',
    });
    expect(resendButton).toBeEnabled();
    await user.click(resendButton);

    await waitFor(() => {
      expect(adminApi.resendStaffInvitation).toHaveBeenCalledWith(
        'prof-pending',
        expect.anything(),
      );
    });
    expect(
      await screen.findByText(
        'Invitation email resent to pending.professor@unisphere.edu.',
      ),
    ).toBeInTheDocument();
  });
});
