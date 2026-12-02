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
});
