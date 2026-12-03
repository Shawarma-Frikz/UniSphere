import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../lib/apiClient';
import * as authApi from '../lib/authApi';
import * as systemSettingsApi from '../lib/systemSettingsApi';
import { RegisterPage } from './RegisterPage';

vi.mock('../lib/authApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/authApi')>(
    '../lib/authApi',
  );
  return {
    ...actual,
    registerAccount: vi.fn(),
  };
});

vi.mock('../lib/systemSettingsApi', async () => {
  const actual = await vi.importActual<
    typeof import('../lib/systemSettingsApi')
  >('../lib/systemSettingsApi');
  return {
    ...actual,
    fetchPublicSystemSettings: vi.fn(),
  };
});

function renderRegisterPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(systemSettingsApi.fetchPublicSystemSettings).mockResolvedValue({
      studentRegistrationEnabled: true,
      maintenanceMode: false,
      maintenanceMessage: 'Planned maintenance.',
      updatedAt: '2026-12-01T08:00:00Z',
    });
  });

  it('renders fields, password guidance, verification code notice, and sign-in link', () => {
    renderRegisterPage();

    expect(
      screen.getByRole('heading', { level: 2, name: /create account/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/display name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument();
    expect(screen.getByText(/12 to 72 utf-8 bytes/i)).toBeInTheDocument();
    expect(
      screen.getByText(/6-digit email verification code will be sent/i),
    ).toBeInTheDocument();

    expect(
      screen.getByRole('link', { name: /^sign in$/i }),
    ).toHaveAttribute('href', '/login');
  });

  it('validates short display name, invalid email, short password, and mismatched confirmation', async () => {
    const user = userEvent.setup();
    renderRegisterPage();

    await user.type(screen.getByLabelText(/display name/i), 'A');
    await user.type(screen.getByLabelText(/email address/i), 'bad-email');
    await user.type(screen.getByLabelText(/^password$/i), 'short');
    await user.type(screen.getByLabelText(/confirm password/i), 'different');

    await user.click(
      screen.getByRole('button', { name: /create student account/i }),
    );

    expect(
      await screen.findByText(/display name must be at least 2 characters/i),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/enter a valid email address/i),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/password must be at least 12 utf-8 bytes/i),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/passwords do not match/i),
    ).toBeInTheDocument();
    expect(authApi.registerAccount).not.toHaveBeenCalled();
  });

  it('submits Gmail registration, prevents duplicate submits, and shows verification step on 202', async () => {
    const user = userEvent.setup();
    let resolveRegister!: (
      value: Awaited<ReturnType<typeof authApi.registerAccount>>,
    ) => void;

    vi.mocked(authApi.registerAccount).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRegister = resolve;
        }),
    );

    renderRegisterPage();

    await user.type(screen.getByLabelText(/display name/i), 'Idris Student');
    await user.type(
      screen.getByLabelText(/email address/i),
      'idris.student@gmail.com',
    );
    await user.type(screen.getByLabelText(/^password$/i), 'Strong!Passphrase-2026');
    await user.type(
      screen.getByLabelText(/confirm password/i),
      'Strong!Passphrase-2026',
    );

    await user.click(
      screen.getByRole('button', { name: /create student account/i }),
    );

    const pendingButton = await screen.findByRole('button', {
      name: /submitting/i,
    });
    expect(pendingButton).toBeDisabled();
    await user.click(pendingButton);

    expect(authApi.registerAccount).toHaveBeenCalledTimes(1);
    expect(authApi.registerAccount).toHaveBeenCalledWith({
      displayName: 'Idris Student',
      email: 'idris.student@gmail.com',
      password: 'Strong!Passphrase-2026',
    });

    resolveRegister({
      message: 'If the account can be processed, an email will be sent shortly.',
    });

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: /check your email for a verification code/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/if the account can be processed, an email will be sent shortly/i),
    ).toBeInTheDocument();
    expect(screen.getByText('idris.student@gmail.com')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /verify email code/i }),
    ).toHaveAttribute('href', '/verify-email');
  });

  it('handles server and rate-limit errors without falsely claiming account creation', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.registerAccount)
      .mockRejectedValueOnce(
        new ApiClientError({
          message: 'Too many attempts were made. Wait before trying again.',
          status: 429,
          code: 'RATE_LIMIT_EXCEEDED',
          requestId: 'req-reg-429',
          isNetworkError: false,
        }),
      )
      .mockRejectedValueOnce(
        new ApiClientError({
          message: 'The UniSphere API could not be reached.',
          status: null,
          code: 'NETWORK_UNAVAILABLE',
          isNetworkError: true,
        }),
      );

    renderRegisterPage();

    await user.type(screen.getByLabelText(/display name/i), 'Idris Student');
    await user.type(
      screen.getByLabelText(/email address/i),
      'idris.student@gmail.com',
    );
    await user.type(screen.getByLabelText(/^password$/i), 'Strong!Passphrase-2026');
    await user.type(
      screen.getByLabelText(/confirm password/i),
      'Strong!Passphrase-2026',
    );

    await user.click(
      screen.getByRole('button', { name: /create student account/i }),
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/too many registration attempts were made/i);
    expect(alert).toHaveTextContent('REQ / req-reg-429');
    expect(
      screen.queryByText(/check your email for a verification code/i),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /create student account/i }),
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /could not be reached/i,
      );
    });
    expect(
      screen.queryByText(/check your email for a verification code/i),
    ).not.toBeInTheDocument();
  });

  it('explains when student registration is disabled and prevents submission', async () => {
    vi.mocked(systemSettingsApi.fetchPublicSystemSettings).mockResolvedValue({
      studentRegistrationEnabled: false,
      maintenanceMode: false,
      maintenanceMessage: 'Planned maintenance.',
      updatedAt: '2026-12-01T08:00:00Z',
    });

    renderRegisterPage();

    expect(
      await screen.findByRole('heading', {
        name: 'Student registration is closed',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Sign in to UniSphere' }),
    ).toHaveAttribute('href', '/login');
    expect(
      screen.queryByRole('button', { name: /create student account/i }),
    ).not.toBeInTheDocument();
    expect(authApi.registerAccount).not.toHaveBeenCalled();
  });
});
