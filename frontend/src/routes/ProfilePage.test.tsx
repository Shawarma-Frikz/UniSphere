import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as authApi from '../lib/authApi';
import { ProfilePage } from './ProfilePage';

vi.mock('../lib/authApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/authApi')>(
    '../lib/authApi',
  );
  return {
    ...actual,
    refreshAuthSession: vi.fn(),
    logoutAuthSession: vi.fn(),
    fetchCurrentUser: vi.fn(),
    updateCurrentUserProfile: vi.fn(),
  };
});

function renderProfilePage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/profile']}>
          <ProfilePage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('prompts unauthenticated visitors to sign in without calling /users/me', () => {
    renderProfilePage();

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /sign in to view your profile/i,
      }),
    ).toBeInTheDocument();
    expect(authApi.fetchCurrentUser).not.toHaveBeenCalled();
  });

  it('loads private account profile and validates display name before saving', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    const currentUser = {
      id: 'u-1',
      email: 'student@gmail.com',
      displayName: 'Idris Student',
      status: 'ACTIVE' as const,
      emailVerifiedAt: '2026-12-01T08:00:00Z',
      roles: ['STUDENT'],
      permissions: [],
    };
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: currentUser,
    });
    vi.mocked(authApi.fetchCurrentUser).mockResolvedValue(currentUser);

    renderProfilePage();

    const nameInput = await screen.findByLabelText(/display name/i);
    await waitFor(() => {
      expect(nameInput).toHaveValue('Idris Student');
    });
    expect(screen.getByLabelText(/email address/i)).toHaveValue(
      'student@gmail.com',
    );
    expect(
      screen.getByText(/no profile-picture field or file-storage endpoint/i),
    ).toBeInTheDocument();

    await user.clear(nameInput);
    await user.type(nameInput, 'A');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(
      await screen.findByText(/display name must be at least 2 characters/i),
    ).toBeInTheDocument();
    expect(authApi.updateCurrentUserProfile).not.toHaveBeenCalled();
  });

  it('saves updated display name, prevents duplicate submits, and supports cancel', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    const initialUser = {
      id: 'u-1',
      email: 'student@gmail.com',
      displayName: 'Idris Student',
      status: 'ACTIVE' as const,
      emailVerifiedAt: '2026-12-01T08:00:00Z',
      roles: ['STUDENT'],
      permissions: [],
    };
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: initialUser,
    });
    vi.mocked(authApi.fetchCurrentUser).mockResolvedValue(initialUser);

    let resolveUpdate!: (
      value: Awaited<ReturnType<typeof authApi.updateCurrentUserProfile>>,
    ) => void;
    vi.mocked(authApi.updateCurrentUserProfile).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        }),
    );

    renderProfilePage();

    const nameInput = await screen.findByLabelText(/display name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Temporary Edit');
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));

    expect(nameInput).toHaveValue('Idris Student');
    expect(
      await screen.findByText(/unsaved edits discarded/i),
    ).toBeInTheDocument();

    await user.clear(nameInput);
    await user.type(nameInput, 'Idris Foudhaili');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    const savingButton = await screen.findByRole('button', { name: /saving/i });
    expect(savingButton).toBeDisabled();
    await user.click(savingButton);

    expect(authApi.updateCurrentUserProfile).toHaveBeenCalledTimes(1);
    expect(authApi.updateCurrentUserProfile).toHaveBeenCalledWith({
      displayName: 'Idris Foudhaili',
    });

    resolveUpdate({
      ...initialUser,
      displayName: 'Idris Foudhaili',
    });

    expect(
      await screen.findByText(/profile changes saved to your account/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Idris Foudhaili' }),
    ).toBeInTheDocument();
  });

  it('displays safe error feedback when profile save fails', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    const initialUser = {
      id: 'u-1',
      email: 'student@gmail.com',
      displayName: 'Idris Student',
      status: 'ACTIVE' as const,
      emailVerifiedAt: '2026-12-01T08:00:00Z',
      roles: ['STUDENT'],
      permissions: [],
    };
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: initialUser,
    });
    vi.mocked(authApi.fetchCurrentUser).mockResolvedValue(initialUser);
    vi.mocked(authApi.updateCurrentUserProfile).mockRejectedValueOnce(
      new ApiClientError({
        message: 'Server failed.',
        status: 500,
        code: 'INTERNAL_ERROR',
        requestId: 'req-prof-500',
        isNetworkError: false,
      }),
    );

    renderProfilePage();

    const nameInput = await screen.findByLabelText(/display name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Updated Name');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /unable to save profile changes right now/i,
      );
    });
    expect(screen.getByRole('alert')).toHaveTextContent('REQ / req-prof-500');
  });
});
