import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as authApi from '../lib/authApi';
import { LoginPage } from './LoginPage';

vi.mock('../lib/authApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/authApi')>(
    '../lib/authApi',
  );
  return {
    ...actual,
    loginWithPassword: vi.fn(),
    refreshAuthSession: vi.fn(),
    logoutAuthSession: vi.fn(),
  };
});

function renderLoginPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('renders email, password, show/hide toggle, and registration/recovery links', () => {
    renderLoginPage();

    expect(
      screen.getByRole('heading', { level: 2, name: 'Sign in' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toHaveAttribute('type', 'password');
    expect(
      screen.getByRole('button', { name: /show password/i }),
    ).toHaveAttribute('aria-pressed', 'false');

    expect(
      screen.getByRole('link', { name: /forgot password/i }),
    ).toHaveAttribute('href', '/forgot-password');

    const registerLinks = screen.getAllByRole('link', {
      name: /create a student account|register with email/i,
    });
    expect(registerLinks).toHaveLength(2);
    for (const link of registerLinks) {
      expect(link).toHaveAttribute('href', '/register');
    }
  });

  it('uses the Cambridge video as an autoplaying, muted authentication backdrop', () => {
    const { container } = renderLoginPage();
    const backgroundVideo = container.querySelector('.auth-background-video');

    expect(backgroundVideo).toHaveProperty('autoplay', true);
    expect(backgroundVideo).toHaveProperty('muted', true);
    expect(backgroundVideo).toHaveProperty('loop', true);
    expect(backgroundVideo).toHaveProperty('playsInline', true);
    expect(backgroundVideo).toHaveAttribute('aria-hidden', 'true');
    expect(backgroundVideo?.querySelector('source')).toHaveAttribute(
      'src',
      '/videos/welcome-to-cambridge.mp4',
    );
    expect(backgroundVideo).toHaveAttribute('poster');
  });

  it('toggles password visibility via show/hide control', async () => {
    const user = userEvent.setup();
    renderLoginPage();

    const passwordInput = screen.getByLabelText(/^password$/i);
    const toggleButton = screen.getByRole('button', { name: /show password/i });

    expect(passwordInput).toHaveAttribute('type', 'password');
    await user.click(toggleButton);

    expect(passwordInput).toHaveAttribute('type', 'text');
    expect(
      screen.getByRole('button', { name: /hide password/i }),
    ).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: /hide password/i }));
    expect(passwordInput).toHaveAttribute('type', 'password');
  });

  it('validates invalid email and empty password before calling login API', async () => {
    const user = userEvent.setup();
    renderLoginPage();

    await user.type(screen.getByLabelText(/email address/i), 'not-an-email');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(
      await screen.findByText(/enter a valid email address/i),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/enter your password/i),
    ).toBeInTheDocument();
    expect(authApi.loginWithPassword).not.toHaveBeenCalled();
  });

  it('prevents duplicate submissions while login request is pending and completes sign-in/sign-out', async () => {
    const user = userEvent.setup();
    let resolveLogin!: (value: Awaited<ReturnType<typeof authApi.loginWithPassword>>) => void;

    vi.mocked(authApi.loginWithPassword).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        }),
    );
    vi.mocked(authApi.logoutAuthSession).mockResolvedValue();

    renderLoginPage();

    await user.type(screen.getByLabelText(/email address/i), 'student@gmail.com');
    await user.type(screen.getByLabelText(/^password$/i), 'Strong!Passphrase-2026');

    const submitButton = screen.getByRole('button', { name: /^sign in$/i });
    await user.click(submitButton);

    const pendingButton = await screen.findByRole('button', {
      name: /signing in/i,
    });
    expect(pendingButton).toBeDisabled();
    await user.click(pendingButton);

    expect(authApi.loginWithPassword).toHaveBeenCalledTimes(1);
    expect(authApi.loginWithPassword).toHaveBeenCalledWith({
      email: 'student@gmail.com',
      password: 'Strong!Passphrase-2026',
    });

    resolveLogin({
      accessToken: 'jwt-token-in-memory',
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

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: /signed in as idris student/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('STUDENT')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /sign out/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 2, name: 'Sign in' }),
      ).toBeInTheDocument();
    });
    expect(authApi.logoutAuthSession).toHaveBeenCalledTimes(1);
  });

  it('shows friendly, non-enumerating sign-in errors without exposing request IDs', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.loginWithPassword)
      .mockRejectedValueOnce(
        new ApiClientError({
          message: 'The credentials or session are invalid.',
          status: 401,
          code: 'INVALID_CREDENTIALS',
          requestId: 'req-401',
          isNetworkError: false,
        }),
      )
      .mockRejectedValueOnce(
        new ApiClientError({
          message: 'Too many attempts were made. Wait before trying again.',
          status: 429,
          code: 'RATE_LIMIT_EXCEEDED',
          requestId: 'req-429',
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

    renderLoginPage();

    await user.type(screen.getByLabelText(/email address/i), 'unknown@gmail.com');
    await user.type(screen.getByLabelText(/^password$/i), 'WrongPassphrase123');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    const authAlert = await screen.findByRole('alert');
    expect(authAlert).toHaveTextContent(
      /couldn’t sign you in with those details.*check your email and password.*if you just registered.*email is verified/i,
    );
    expect(authAlert).not.toHaveTextContent('req-401');

    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /for your security, please wait a little before trying again/i,
      );
    });

    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /having trouble connecting to unisphere.*check your internet connection and try again/i,
      );
    });
  });
});
