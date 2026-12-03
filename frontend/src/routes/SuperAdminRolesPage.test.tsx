import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as adminApi from '../lib/adminApi';
import * as authApi from '../lib/authApi';
import * as superAdminApi from '../lib/superAdminApi';
import { SuperAdminRolesPage } from './SuperAdminRolesPage';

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
    fetchRolePermissions: vi.fn(),
    replaceRolePermissions: vi.fn(),
    replaceUserRoles: vi.fn(),
  };
});

function renderRolesPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/super-admin/roles']}>
          <SuperAdminRolesPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('SuperAdminRolesPage', () => {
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
        permissions: ['ROLE_PERMISSION_ASSIGN', 'USER_ROLE_ASSIGN', 'USER_READ'],
      },
    });
    vi.mocked(superAdminApi.fetchAdminRoles).mockResolvedValue([
      'ADMIN',
      'PROFESSOR',
      'STUDENT',
      'SUPER_ADMIN',
    ]);
    vi.mocked(superAdminApi.fetchAdminPermissions).mockResolvedValue([
      'CATALOGUE_WRITE',
      'USER_READ',
    ]);
    vi.mocked(superAdminApi.fetchRolePermissions).mockImplementation(
      async (roleName) =>
        roleName === 'ADMIN' || roleName === 'SUPER_ADMIN'
          ? ['CATALOGUE_WRITE', 'USER_READ']
          : [],
    );
    vi.mocked(adminApi.fetchAdminUsers).mockResolvedValue({
      content: [
        {
          id: 'u-1',
          email: 'staff@unisphere.edu',
          displayName: 'Staff User',
          status: 'ACTIVE',
          emailVerifiedAt: '2026-12-01T08:00:00Z',
          roles: ['PROFESSOR'],
          permissions: [],
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
  });

  it('requires confirmation before replacing role permissions and user roles using only server-defined values', async () => {
    const user = userEvent.setup();
    vi.mocked(superAdminApi.replaceRolePermissions).mockResolvedValue();
    vi.mocked(superAdminApi.replaceUserRoles).mockResolvedValue();

    renderRolesPage();

    expect(await screen.findByText('CATALOGUE_WRITE')).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', { name: 'CATALOGUE_WRITE' }),
      ).toBeChecked();
      expect(screen.getByRole('checkbox', { name: 'USER_READ' })).toBeChecked();
    });

    await user.click(screen.getByRole('checkbox', { name: 'USER_READ' }));
    await user.click(
      screen.getByRole('button', { name: /Review & apply role permissions/i }),
    );
    expect(superAdminApi.replaceRolePermissions).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole('button', { name: 'Confirm role permissions update' }),
    );
    await waitFor(() => {
      expect(superAdminApi.replaceRolePermissions).toHaveBeenCalledWith(
        'ADMIN',
        ['CATALOGUE_WRITE'],
      );
    });

    await user.selectOptions(
      screen.getByLabelText('Select user for role assignment'),
      'u-1',
    );
    await user.click(screen.getByRole('checkbox', { name: 'ADMIN' }));
    await user.click(
      screen.getByRole('button', { name: /Review & apply user roles/i }),
    );
    expect(superAdminApi.replaceUserRoles).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole('button', { name: 'Confirm user roles update' }),
    );
    await waitFor(() => {
      expect(superAdminApi.replaceUserRoles).toHaveBeenCalledWith('u-1', [
        'PROFESSOR',
        'ADMIN',
      ]);
    });
  });

  it('loads the selected role’s current permission defaults', async () => {
    const user = userEvent.setup();
    renderRolesPage();

    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', { name: 'CATALOGUE_WRITE' }),
      ).toBeChecked();
    });

    await user.selectOptions(
      screen.getByLabelText('Select target role'),
      'PROFESSOR',
    );
    await waitFor(() => {
      expect(superAdminApi.fetchRolePermissions).toHaveBeenCalledWith(
        'PROFESSOR',
        expect.any(AbortSignal),
      );
      expect(
        screen.getByRole('checkbox', { name: 'CATALOGUE_WRITE' }),
      ).not.toBeChecked();
    });

    await user.selectOptions(
      screen.getByLabelText('Select target role'),
      'SUPER_ADMIN',
    );
    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', { name: 'USER_READ' }),
      ).toBeChecked();
    });
  });
});
