import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as authApi from '../lib/authApi';
import * as settingsApi from '../lib/settingsApi';
import { SettingsPage } from './SettingsPage';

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

vi.mock('../lib/settingsApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/settingsApi')>(
    '../lib/settingsApi',
  );
  return {
    ...actual,
    fetchNotificationPreferences: vi.fn(),
    updateNotificationPreferences: vi.fn(),
  };
});

function renderSettingsPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/settings']}>
          <SettingsPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('SettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('prompts unauthenticated visitors to sign in without calling preferences API', () => {
    renderSettingsPage();

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /sign in to manage settings/i,
      }),
    ).toBeInTheDocument();
    expect(settingsApi.fetchNotificationPreferences).not.toHaveBeenCalled();
  });

  it('loads notification preferences, supports discard, and saves only after server confirmation', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'secret-jwt-should-never-render',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 'u-1',
        email: 'student@gmail.com',
        displayName: 'Idris Student',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['STUDENT'],
        permissions: [],
      },
    });
    vi.mocked(settingsApi.fetchNotificationPreferences).mockResolvedValue({
      inAppEnabled: true,
      emailEnabled: true,
      updatedAt: '2026-12-01T09:00:00Z',
    });

    let resolveSave!: (
      value: Awaited<ReturnType<typeof settingsApi.updateNotificationPreferences>>,
    ) => void;
    vi.mocked(settingsApi.updateNotificationPreferences).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        }),
    );

    renderSettingsPage();

    const inAppCheckbox = await screen.findByLabelText(/in-app notifications/i);
    const emailCheckbox = screen.getByLabelText(/email notifications/i);
    expect(inAppCheckbox).toBeChecked();
    expect(emailCheckbox).toBeChecked();
    expect(
      screen.queryByText(/secret-jwt-should-never-render/i),
    ).not.toBeInTheDocument();

    await user.click(emailCheckbox);
    expect(emailCheckbox).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: /^discard$/i }));
    expect(emailCheckbox).toBeChecked();
    expect(
      await screen.findByText(/unsaved preference changes discarded/i),
    ).toBeInTheDocument();

    await user.click(emailCheckbox);
    await user.click(screen.getByRole('button', { name: /save preferences/i }));

    const savingButton = await screen.findByRole('button', { name: /saving/i });
    expect(savingButton).toBeDisabled();
    await user.click(savingButton);

    expect(settingsApi.updateNotificationPreferences).toHaveBeenCalledTimes(1);
    expect(settingsApi.updateNotificationPreferences).toHaveBeenCalledWith({
      inAppEnabled: true,
      emailEnabled: false,
    });
    expect(
      screen.queryByText(/notification preferences saved/i),
    ).not.toBeInTheDocument();

    resolveSave({
      inAppEnabled: true,
      emailEnabled: false,
      updatedAt: '2026-12-02T13:30:00Z',
    });

    expect(
      await screen.findByText(/notification preferences saved/i),
    ).toBeInTheDocument();
  });

  it('shows safe error feedback on save failure and supports session refresh/sign-out', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    const sessionPayload = {
      accessToken: 'secret-jwt-token',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 'u-1',
        email: 'student@gmail.com',
        displayName: 'Idris Student',
        status: 'ACTIVE' as const,
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['STUDENT'],
        permissions: [],
      },
    };
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue(sessionPayload);
    vi.mocked(authApi.logoutAuthSession).mockResolvedValue();
    vi.mocked(settingsApi.fetchNotificationPreferences).mockResolvedValue({
      inAppEnabled: true,
      emailEnabled: true,
      updatedAt: '2026-12-01T09:00:00Z',
    });
    vi.mocked(settingsApi.updateNotificationPreferences).mockRejectedValueOnce(
      new ApiClientError({
        message: 'Server error.',
        status: 500,
        code: 'INTERNAL_ERROR',
        requestId: 'req-set-500',
        isNetworkError: false,
      }),
    );

    renderSettingsPage();

    const inAppCheckbox = await screen.findByLabelText(/in-app notifications/i);
    await user.click(inAppCheckbox);
    await user.click(screen.getByRole('button', { name: /save preferences/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /unable to save notification preferences right now/i,
      );
    });
    expect(screen.getByRole('alert')).toHaveTextContent('REQ / req-set-500');
    expect(
      screen.queryByText(/notification preferences saved/i),
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole('link', { name: /reset password via email/i }),
    ).toHaveAttribute('href', '/forgot-password');

    await user.click(screen.getByRole('button', { name: /refresh session/i }));
    expect(
      await screen.findByText(/session refreshed and refresh cookie rotated/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/secret-jwt-token/i)).not.toBeInTheDocument();

    await user.click(
      screen.getAllByRole('button', { name: /^sign out$/i })[0],
    );
    await waitFor(() => {
      expect(authApi.logoutAuthSession).toHaveBeenCalledTimes(1);
    });
  });
});
