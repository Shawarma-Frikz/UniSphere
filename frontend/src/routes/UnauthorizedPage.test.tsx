import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import { UnauthorizedPage } from './UnauthorizedPage';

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

function renderUnauthorizedPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/unauthorized']}>
          <UnauthorizedPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('UnauthorizedPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('routes a signed-in student safely back to their student dashboard without server details', async () => {
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'tok-student',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'stu-1',
        email: 'student@unisphere.edu',
        displayName: 'Student User',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['STUDENT'],
        permissions: [],
      },
    });

    renderUnauthorizedPage();

    expect(screen.getByText('403 Forbidden')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Permission required' }),
    ).toBeInTheDocument();

    const dashboardLink = await screen.findByRole('link', {
      name: /Go to Student Overview/i,
    });
    expect(dashboardLink).toHaveAttribute('href', '/student');

    const homeLink = screen.getByRole('link', { name: /Public home/i });
    expect(homeLink).toHaveAttribute('href', '/');

    expect(document.body.textContent).not.toMatch(/stack|token|bearer|sql|exception/i);
  });

  it('routes a signed-in admin safely back to their admin dashboard', async () => {
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'tok-admin',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'adm-1',
        email: 'admin@unisphere.edu',
        displayName: 'Admin User',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['ADMIN'],
        permissions: [],
      },
    });

    renderUnauthorizedPage();

    const dashboardLink = await screen.findByRole('link', {
      name: /Go to Admin Overview/i,
    });
    expect(dashboardLink).toHaveAttribute('href', '/admin');
  });

  it('offers a sign-in route when no session is active', async () => {
    renderUnauthorizedPage();

    await waitFor(() => {
      const signInLink = screen.getByRole('link', {
        name: /Sign in to UniSphere/i,
      });
      expect(signInLink).toHaveAttribute('href', '/login');
    });
  });
});
