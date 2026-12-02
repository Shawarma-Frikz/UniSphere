import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../lib/apiClient';
import * as authApi from '../lib/authApi';
import { VerifyEmailPage } from './VerifyEmailPage';

vi.mock('../lib/authApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/authApi')>(
    '../lib/authApi',
  );
  return {
    ...actual,
    verifyEmailCode: vi.fn(),
    resendVerificationCode: vi.fn(),
  };
});

function renderVerifyEmailPage(initialState?: { email?: string }) {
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
          { pathname: '/verify-email', state: initialState ?? null },
        ]}
      >
        <VerifyEmailPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('VerifyEmailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('masks destination email safely from route state and starts resend cooldown', () => {
    renderVerifyEmailPage({ email: 'idris.student@gmail.com' });

    expect(screen.getByText('id***@gmail.com')).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toHaveValue(
      'idris.student@gmail.com',
    );
    expect(
      screen.getByRole('button', { name: /resend in 60s/i }),
    ).toBeDisabled();
  });

  it('validates email and 6-digit numeric OTP before calling verify endpoint', async () => {
    const user = userEvent.setup();
    renderVerifyEmailPage();

    await user.type(screen.getByLabelText(/email address/i), 'student@gmail.com');
    await user.type(screen.getByLabelText(/6-digit verification code/i), '12ab');
    await user.click(screen.getByRole('button', { name: /verify email/i }));

    expect(
      await screen.findByText(/enter the 6-digit verification code/i),
    ).toBeInTheDocument();
    expect(authApi.verifyEmailCode).not.toHaveBeenCalled();
  });

  it('verifies OTP, prevents duplicate submissions, and displays sign-in CTA', async () => {
    const user = userEvent.setup();
    let resolveVerify!: () => void;

    vi.mocked(authApi.verifyEmailCode).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveVerify = resolve;
        }),
    );

    renderVerifyEmailPage();

    await user.type(screen.getByLabelText(/email address/i), 'student@gmail.com');
    await user.type(screen.getByLabelText(/6-digit verification code/i), '482910');
    await user.click(screen.getByRole('button', { name: /verify email/i }));

    const pendingButton = await screen.findByRole('button', {
      name: /verifying/i,
    });
    expect(pendingButton).toBeDisabled();
    await user.click(pendingButton);

    expect(authApi.verifyEmailCode).toHaveBeenCalledTimes(1);
    expect(authApi.verifyEmailCode).toHaveBeenCalledWith({
      email: 'student@gmail.com',
      code: '482910',
    });

    resolveVerify();

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: /your email is verified/i,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText('482910')).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /sign in to unisphere/i }),
    ).toHaveAttribute('href', '/login');
  });

  it('shows expiry/invalid code error and allows resend with cooldown', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.verifyEmailCode).mockRejectedValueOnce(
      new ApiClientError({
        message: 'The code is invalid, expired, or already used.',
        status: 400,
        code: 'INVALID_OR_EXPIRED_CODE',
        requestId: 'req-otp-400',
        isNetworkError: false,
      }),
    );
    vi.mocked(authApi.resendVerificationCode).mockResolvedValueOnce({
      message: 'If the account can be processed, an email will be sent shortly.',
    });

    renderVerifyEmailPage();

    await user.type(screen.getByLabelText(/email address/i), 'student@gmail.com');
    await user.type(screen.getByLabelText(/6-digit verification code/i), '999999');
    await user.click(screen.getByRole('button', { name: /verify email/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      /verification code is invalid, expired, or has already been used/i,
    );
    expect(alert).toHaveTextContent('REQ / req-otp-400');

    const resendButton = screen.getByRole('button', {
      name: /resend verification code/i,
    });
    await user.click(resendButton);

    expect(authApi.resendVerificationCode).toHaveBeenCalledWith({
      email: 'student@gmail.com',
    });
    expect(
      await screen.findByText(/if the account can be processed, an email will be sent shortly/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /resend in 60s/i }),
    ).toBeDisabled();
  });
});
