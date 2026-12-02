import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Loader2, LogOut, ShieldAlert } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { PasswordField } from '../components/PasswordField';
import { StatusBadge } from '../components/StatusBadge';
import { AuthLayout } from '../layouts/AuthLayout';
import { ApiClientError, normalizeApiError } from '../lib/apiClient';
import { loginWithPassword } from '../lib/authApi';

const textEncoder = new TextEncoder();

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address.')
    .email('Enter a valid email address.')
    .max(320, 'Email address must be at most 320 characters.'),
  password: z
    .string()
    .min(1, 'Enter your password.')
    .refine(
      (value) => textEncoder.encode(value).length <= 72,
      'Password must be at most 72 bytes.',
    ),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function toSafeLoginError(error: ApiClientError): string {
  if (error.isNetworkError) {
    return error.message;
  }
  if (error.status === 401) {
    return 'The email or password you entered is incorrect, or this account is not yet eligible to sign in.';
  }
  if (error.status === 429) {
    return 'Too many sign-in attempts were made. Wait a moment before trying again.';
  }
  if (error.status === 503) {
    return 'Sign-in is temporarily unavailable while security checks recover. Try again shortly.';
  }
  if (error.status === 400) {
    return 'Check your email and password format and try again.';
  }
  return 'Unable to sign in right now. Try again shortly.';
}

export function LoginPage() {
  const { user, isAuthenticated, isRestoring, applyTokenResponse, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const loginMutation = useMutation({
    mutationFn: (payload: LoginFormValues) => loginWithPassword(payload),
    onSuccess: (tokenResponse) => {
      applyTokenResponse(tokenResponse);
    },
    onError: (unknownError) => {
      const normalized = normalizeApiError(unknownError);
      if (normalized.status === 400) {
        for (const fieldError of normalized.fieldErrors) {
          if (fieldError.field === 'email' || fieldError.field === 'password') {
            setError(fieldError.field, { message: fieldError.message });
          }
        }
      }
    },
  });

  const onSubmit = handleSubmit((values) => {
    if (loginMutation.isPending) {
      return;
    }
    loginMutation.reset();
    loginMutation.mutate({
      email: values.email.trim(),
      password: values.password,
    });
  });

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      loginMutation.reset();
    } finally {
      setSigningOut(false);
    }
  }

  const safeError = loginMutation.error
    ? normalizeApiError(loginMutation.error)
    : null;

  return (
    <AuthLayout
      eyebrow="01 / Campus Sign In"
      title="Welcome back to your workspace."
      description="Sign in with your verified UniSphere account to access enrollments, schedules, campus reservations, and official notices."
      asideFooter={
        <div className="flex flex-wrap items-center gap-3 text-sm text-white/75">
          <span>New student at UniSphere?</span>
          <Link
            to={ROUTES.register}
            className="inline-flex items-center gap-1.5 font-semibold text-white underline decoration-white/35 underline-offset-4 transition-colors hover:text-[var(--accent-mist)]"
          >
            <span>Create a student account</span>
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>
      }
    >
      {isRestoring ? (
        <div role="status" aria-live="polite" className="space-y-3 py-6">
          <StatusBadge tone="neutral" label="Restoring session" />
          <p className="text-sm text-[var(--text-secondary)]">
            Checking for an active session cookie…
          </p>
        </div>
      ) : isAuthenticated && user ? (
        <div role="status" aria-live="polite" className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <StatusBadge
              tone="teal"
              label="Session active"
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
            />
            <span className="font-technical text-[11px] text-white/60 uppercase">
              {user.status}
            </span>
          </div>

          <div>
            <h2 className="font-display text-2xl font-medium text-white">
              Signed in as {user.displayName}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{user.email}</p>
          </div>

          <div className="glass-card-inset rounded-xl p-4">
            <span className="font-technical block text-[10px] tracking-[0.1em] text-white/55 uppercase">
              Assigned Roles
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {user.roles.map((role) => (
                <span
                  key={role}
                  className="rounded-full border border-white/20 bg-white/10 px-3 py-1 font-technical text-[11px] font-medium text-white"
                >
                  {role}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
            {user.roles.includes('SUPER_ADMIN') ? (
              <ActionLink to={ROUTES.superAdmin} variant="primary" className="flex-1">
                <span>Open Super-Admin Overview</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </ActionLink>
            ) : user.roles.includes('ADMIN') ? (
              <ActionLink to={ROUTES.admin} variant="primary" className="flex-1">
                <span>Open Admin Overview</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </ActionLink>
            ) : user.roles.includes('PROFESSOR') ? (
              <ActionLink to={ROUTES.professor} variant="primary" className="flex-1">
                <span>Open Professor Overview</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </ActionLink>
            ) : user.roles.includes('STUDENT') ? (
              <ActionLink to={ROUTES.student} variant="primary" className="flex-1">
                <span>Open Student Overview</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </ActionLink>
            ) : (
              <ActionLink to={ROUTES.home} variant="primary" className="flex-1">
                <span>Return to UniSphere</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </ActionLink>
            )}
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/18 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LogOut aria-hidden="true" className="h-4 w-4" />
              <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <h2 className="font-display text-2xl font-medium tracking-[-0.02em] text-white">
              Sign in
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Enter your account email and password to continue.
            </p>
          </div>

          <form onSubmit={onSubmit} noValidate className="space-y-5">
            <div>
              <label
                htmlFor="login-email"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@university.edu"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'login-email-error' : undefined}
                disabled={loginMutation.isPending}
                className={`min-h-11 w-full rounded-xl border bg-white/8 px-3.5 text-sm text-white placeholder:text-white/40 transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                  errors.email
                    ? 'border-[#f0836d]/75 focus:border-[#f0836d]'
                    : 'border-white/18 focus:border-white/55'
                }`}
                {...register('email')}
              />
              {errors.email ? (
                <p
                  id="login-email-error"
                  role="alert"
                  className="mt-1.5 text-xs text-[#ffb4a4]"
                >
                  {errors.email.message}
                </p>
              ) : null}
            </div>

            <PasswordField
              id="login-password"
              label="Password"
              autoComplete="current-password"
              placeholder="Enter your password"
              disabled={loginMutation.isPending}
              error={errors.password?.message}
              labelAction={
                <Link
                  to={ROUTES.forgotPassword}
                  className="text-xs font-medium text-[var(--accent-mist)] transition-colors hover:text-white hover:underline"
                >
                  Forgot password?
                </Link>
              }
              {...register('password')}
            />

            {safeError ? (
              <div
                role="alert"
                className="rounded-xl border border-[#f0836d]/40 bg-[#3a1613]/75 p-3.5 text-xs text-[#ffd7ce]"
              >
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#f0836d]"
                  />
                  <div className="space-y-1">
                    <p className="leading-relaxed font-medium">
                      {toSafeLoginError(safeError)}
                    </p>
                    {safeError.requestId ? (
                      <p className="font-technical text-[10px] text-white/60">
                        REQ / {safeError.requestId}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}

            <div role="status" aria-live="polite" className="sr-only">
              {loginMutation.isPending ? 'Signing in, please wait.' : ''}
            </div>

            <button
              type="submit"
              disabled={loginMutation.isPending}
              aria-busy={loginMutation.isPending}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#081217] shadow-sm transition-colors hover:bg-[#e5eff2] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {loginMutation.isPending ? (
                <>
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  <span>Signing in…</span>
                </>
              ) : (
                <>
                  <span>Sign in</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-5 text-xs text-[var(--text-secondary)]">
            <span>Need a student account?</span>
            <Link
              to={ROUTES.register}
              className="font-semibold text-white transition-colors hover:text-[var(--accent-mist)] hover:underline"
            >
              Register with email
            </Link>
          </div>
        </>
      )}
    </AuthLayout>
  );
}
