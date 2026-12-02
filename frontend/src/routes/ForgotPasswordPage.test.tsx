import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../lib/apiClient';
import * as authApi from '../lib/authApi';
import { ForgotPasswordPage } from './ForgotPasswordPage';

vi.mock('../lib/authApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/authApi')>(
    '../lib/authApi',
  );
  return {
    ...actual,
    requestPasswordReset: vi.fn(),
  };
});

function renderForgotPasswordPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ForgotPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders email input and links to login and reset password', () => {
    renderForgotPasswordPage();

    expect(
      screen.getByRole('heading', { level: 2, name: /forgot password/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /return to sign in/i }),
    ).toHaveAttribute('href', '/login');
    expect(
      screen.getByRole('link', { name: /enter reset code/i }),
    ).toHaveAttribute('href', '/reset-password');
  });

  it('validates email before calling password-reset request endpoint', async () => {
    const user = userEvent.setup();
    renderForgotPasswordPage();

    await user.type(screen.getByLabelText(/email address/i), 'invalid-email');
    await user.click(screen.getByRole('button', { name: /send reset code/i }));

    expect(
      await screen.findByText(/enter a valid email address/i),
    ).toBeInTheDocument();
    expect(authApi.requestPasswordReset).not.toHaveBeenCalled();
  });

  it('shows enumeration-safe confirmation on 202 and prevents duplicate submissions', async () => {
    const user = userEvent.setup();
    let resolveRequest!: (
      value: Awaited<ReturnType<typeof authApi.requestPasswordReset>>,
    ) => void;

    vi.mocked(authApi.requestPasswordReset).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );

    renderForgotPasswordPage();

    await user.type(
      screen.getByLabelText(/email address/i),
      'anyone@gmail.com',
    );
    await user.click(screen.getByRole('button', { name: /send reset code/i }));

    const pendingButton = await screen.findByRole('button', {
      name: /sending request/i,
    });
    expect(pendingButton).toBeDisabled();
    await user.click(pendingButton);

    expect(authApi.requestPasswordReset).toHaveBeenCalledTimes(1);
    expect(authApi.requestPasswordReset).toHaveBeenCalledWith({
      email: 'anyone@gmail.com',
    });

    resolveRequest({
      message: 'If the account can be processed, an email will be sent shortly.',
    });

    expect(
      await screen.findByRole('heading', { level: 2, name: /check your inbox/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/if the account can be processed, an email will be sent shortly/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /enter reset code/i }),
    ).toHaveAttribute('href', '/reset-password');
  });

  it('displays safe rate-limit and network errors without revealing account existence', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.requestPasswordReset)
      .mockRejectedValueOnce(
        new ApiClientError({
          message: 'Too many attempts were made. Wait before trying again.',
          status: 429,
          code: 'RATE_LIMIT_EXCEEDED',
          requestId: 'req-fp-429',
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

    renderForgotPasswordPage();

    await user.type(
      screen.getByLabelText(/email address/i),
      'student@gmail.com',
    );
    await user.click(screen.getByRole('button', { name: /send reset code/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      /too many password reset requests were made/i,
    );
    expect(alert).toHaveTextContent('REQ / req-fp-429');

    await user.click(screen.getByRole('button', { name: /send reset code/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /could not be reached/i,
      );
    });
  });
});
