import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import { NotFoundPage } from './NotFoundPage';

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

function renderNotFoundPage(initialPath = '/missing-room') {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <NotFoundPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('NotFoundPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('shows Room 404, cycles interactive hallway notes, and links to landing/sign-in when unauthenticated', async () => {
    const user = userEvent.setup();
    renderNotFoundPage();

    expect(screen.getByText('Room 404')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'This room does not exist.',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'You wandered past the twilight library into an unscheduled wing.',
      ),
    ).toBeInTheDocument();

    const landingLink = screen.getByRole('link', {
      name: /Return to landing page/i,
    });
    expect(landingLink).toHaveAttribute('href', '/');

    const signInLink = screen.getByRole('link', { name: /Sign in/i });
    expect(signInLink).toHaveAttribute('href', '/login');

    await user.click(
      screen.getByRole('button', { name: /Check another hallway/i }),
    );
    expect(
      screen.getByText(
        'Even the registrar could not find this room on any semester timetable.',
      ),
    ).toBeInTheDocument();
  });

  it('links a signed-in professor safely to their dashboard and public landing', async () => {
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'tok-prof',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'prof-1',
        email: 'prof@unisphere.edu',
        displayName: 'Professor User',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['PROFESSOR'],
        permissions: [],
      },
    });

    renderNotFoundPage();

    const dashboardLink = await screen.findByRole('link', {
      name: /Go to Professor Overview/i,
    });
    expect(dashboardLink).toHaveAttribute('href', '/professor');

    const landingLink = screen.getByRole('link', { name: /Public landing/i });
    expect(landingLink).toHaveAttribute('href', '/');
  });
});
