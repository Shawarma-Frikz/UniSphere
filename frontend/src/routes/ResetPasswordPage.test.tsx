import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../lib/apiClient';
import * as authApi from '../lib/authApi';
import { ResetPasswordPage } from './ResetPasswordPage';

vi.mock('../lib/authApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/authApi')>(
    '../lib/authApi',
  );
  return {
    ...actual,
    confirmPasswordReset: vi.fn(),
  };
});

function renderResetPasswordPage(initialState?: { email?: string }) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter
        initialEntries={[
          { pathname: '/reset-password', state: initialState ?? null },
        ]}
      >
        <ResetPasswordPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders fields, masked destination from state, and links to forgot/login', () => {
    renderResetPasswordPage({ email: 'student@gmail.com' });

    expect(
      screen.getByRole('heading', { level: 2, name: /confirm password reset/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('st***@gmail.com')).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toHaveValue(
      'student@gmail.com',
    );
    expect(screen.getByLabelText(/6-digit recovery code/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^new password$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/confirm new password/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /request reset code/i }),
    ).toHaveAttribute('href', '/forgot-password');
    expect(
      screen.getByRole('link', { name: /back to sign in/i }),
    ).toHaveAttribute('href', '/login');
  });

  it('validates code format, password length, and confirmation match', async () => {
    const user = userEvent.setup();
    renderResetPasswordPage();

    await user.type(screen.getByLabelText(/email address/i), 'student@gmail.com');
    await user.type(screen.getByLabelText(/6-digit recovery code/i), '123');
    await user.type(screen.getByLabelText(/^new password$/i), 'short');
    await user.type(screen.getByLabelText(/confirm new password/i), 'different');

    await user.click(screen.getByRole('button', { name: /^reset password$/i }));

    expect(
      await screen.findByText(/enter the 6-digit recovery code/i),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/new password must be at least 12 utf-8 bytes/i),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/passwords do not match/i),
    ).toBeInTheDocument();
    expect(authApi.confirmPasswordReset).not.toHaveBeenCalled();
  });

  it('prevents duplicate submissions and shows success only after 204 confirmation', async () => {
    const user = userEvent.setup();
    let resolveConfirm!: () => void;

    vi.mocked(authApi.confirmPasswordReset).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveConfirm = resolve;
        }),
    );

    renderResetPasswordPage();

    await user.type(screen.getByLabelText(/email address/i), 'student@gmail.com');
    await user.type(screen.getByLabelText(/6-digit recovery code/i), '654321');
    await user.type(
      screen.getByLabelText(/^new password$/i),
      'NewStrong!Passphrase-2026',
    );
    await user.type(
      screen.getByLabelText(/confirm new password/i),
      'NewStrong!Passphrase-2026',
    );

    await user.click(screen.getByRole('button', { name: /^reset password$/i }));

    const pendingButton = await screen.findByRole('button', {
      name: /resetting password/i,
    });
    expect(pendingButton).toBeDisabled();
    await user.click(pendingButton);

    expect(authApi.confirmPasswordReset).toHaveBeenCalledTimes(1);
    expect(authApi.confirmPasswordReset).toHaveBeenCalledWith({
      email: 'student@gmail.com',
      code: '654321',
      newPassword: 'NewStrong!Passphrase-2026',
    });

    resolveConfirm();

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: /your password has been reset/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /sign in with new password/i }),
    ).toHaveAttribute('href', '/login');
  });

  it('shows safe error feedback on invalid/expired code without claiming success', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.confirmPasswordReset).mockRejectedValueOnce(
      new ApiClientError({
        message: 'The code is invalid, expired, or already used.',
        status: 400,
        code: 'INVALID_OR_EXPIRED_CODE',
        requestId: 'req-rp-400',
        isNetworkError: false,
      }),
    );

    renderResetPasswordPage();

    await user.type(screen.getByLabelText(/email address/i), 'student@gmail.com');
    await user.type(screen.getByLabelText(/6-digit recovery code/i), '000000');
    await user.type(
      screen.getByLabelText(/^new password$/i),
      'NewStrong!Passphrase-2026',
    );
    await user.type(
      screen.getByLabelText(/confirm new password/i),
      'NewStrong!Passphrase-2026',
    );

    await user.click(screen.getByRole('button', { name: /^reset password$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /recovery code is invalid, expired, or has already been used/i,
      );
    });
    expect(screen.getByRole('alert')).toHaveTextContent('REQ / req-rp-400');
    expect(
      screen.queryByText(/your password has been reset/i),
    ).not.toBeInTheDocument();
  });
});
