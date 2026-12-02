import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  MailCheck,
  ShieldAlert,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router-dom';
import { z } from 'zod';
import { ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { PasswordField } from '../components/PasswordField';
import { StatusBadge } from '../components/StatusBadge';
import { AuthLayout } from '../layouts/AuthLayout';
import { ApiClientError, normalizeApiError } from '../lib/apiClient';
import { confirmPasswordReset } from '../lib/authApi';

const textEncoder = new TextEncoder();

const resetPasswordSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, 'Enter your email address.')
      .email('Enter a valid email address.')
      .max(320, 'Email address must be at most 320 characters.'),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Enter the 6-digit recovery code.'),
    newPassword: z
      .string()
      .refine(
        (value) => textEncoder.encode(value).length >= 12,
        'New password must be at least 12 UTF-8 bytes.',
      )
      .refine(
        (value) => textEncoder.encode(value).length <= 72,
        'New password must be at most 72 UTF-8 bytes.',
      ),
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

interface ResetLocationState {
  email?: string;
}

function maskEmail(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return trimmed;
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex);
  if (local.length <= 2) {
    return `${local[0]}***${domain}`;
  }
  return `${local.slice(0, 2)}***${domain}`;
}

function toSafeResetConfirmError(error: ApiClientError): string {
  if (error.isNetworkError) {
    return error.message;
  }
  if (error.code === 'INVALID_OR_EXPIRED_CODE') {
    return 'The recovery code is invalid, expired, or has already been used. Request a new code if needed.';
  }
  if (error.status === 429) {
    return 'Too many password reset attempts were made. Wait before trying again.';
  }
  if (error.status === 503) {
    return 'Password reset is temporarily unavailable while security checks recover. Try again shortly.';
  }
  if (error.status === 400) {
    return error.message || 'Check the highlighted fields and try again.';
  }
  return 'Unable to reset your password right now. Your password was not changed.';
}

export function ResetPasswordPage() {
  const location = useLocation();
  const state = (location.state as ResetLocationState | null) ?? null;
  const initialEmail =
    typeof state?.email === 'string' ? state.email.trim() : '';

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      email: initialEmail,
      code: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const resetMutation = useMutation({
    mutationFn: (payload: {
      email: string;
      code: string;
      newPassword: string;
    }) => confirmPasswordReset(payload),
    onError: (unknownError) => {
      const normalized = normalizeApiError(unknownError);
      if (normalized.status === 400) {
        for (const fieldError of normalized.fieldErrors) {
          if (
            fieldError.field === 'email' ||
            fieldError.field === 'code' ||
            fieldError.field === 'newPassword'
          ) {
            setError(fieldError.field, { message: fieldError.message });
          }
        }
      }
    },
  });

  const onSubmit = handleSubmit((values) => {
    if (resetMutation.isPending) {
      return;
    }
    resetMutation.reset();
    resetMutation.mutate({
      email: values.email.trim(),
      code: values.code.trim(),
      newPassword: values.newPassword,
    });
  });

  const safeError = resetMutation.error
    ? normalizeApiError(resetMutation.error)
    : null;

  return (
    <AuthLayout
      eyebrow="05 / Reset Password"
      title="Set a new password."
      description="Enter your account email, the 6-digit single-use recovery code, and your new password. Active sessions are revoked once your password is updated."
      asideFooter={
        <div className="flex flex-wrap items-center gap-3 text-sm text-white/75">
          <span>Need a new recovery code?</span>
          <Link
            to={ROUTES.forgotPassword}
            className="inline-flex items-center gap-1.5 font-semibold text-white underline decoration-white/35 underline-offset-4 transition-colors hover:text-[var(--accent-mist)]"
          >
            <span>Request reset code</span>
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>
      }
    >
      {resetMutation.isSuccess ? (
        <div role="status" aria-live="polite" className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <StatusBadge
              tone="teal"
              label="Password updated"
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
            />
            <span className="font-technical text-[11px] text-white/60 uppercase">
              Sessions Revoked
            </span>
          </div>

          <div>
            <h2 className="font-display text-2xl font-medium text-white">
              Your password has been reset
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Your new password is active and any previous refresh sessions were
              revoked for security. Sign in with your updated credentials.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
            <ActionLink to={ROUTES.login} variant="primary" className="flex-1">
              <span>Sign in with new password</span>
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </ActionLink>
            <ActionLink to={ROUTES.home} variant="secondary">
              Back to home
            </ActionLink>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-5">
            <h2 className="font-display text-2xl font-medium tracking-[-0.02em] text-white">
              Confirm password reset
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Recovery codes expire after 5 minutes and can only be used once.
            </p>
          </div>

          {initialEmail ? (
            <div className="glass-card-inset mb-5 flex items-start gap-2.5 rounded-xl p-3.5 text-xs text-white/80">
              <MailCheck
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-mist)]"
              />
              <div>
                <span className="font-technical block text-[10px] tracking-[0.08em] text-[var(--accent-mist)] uppercase">
                  Destination
                </span>
                <p className="mt-0.5">
                  Resetting password for{' '}
                  <span className="font-semibold text-white">
                    {maskEmail(initialEmail)}
                  </span>
                  .
                </p>
              </div>
            </div>
          ) : null}

          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="reset-email"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                Email address
              </label>
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@gmail.com"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'reset-email-error' : undefined}
                disabled={resetMutation.isPending}
                className={`min-h-11 w-full rounded-xl border bg-white/8 px-3.5 text-sm text-white placeholder:text-white/40 transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                  errors.email
                    ? 'border-[#f0836d]/75 focus:border-[#f0836d]'
                    : 'border-white/18 focus:border-white/55'
                }`}
                {...register('email')}
              />
              {errors.email ? (
                <p
                  id="reset-email-error"
                  role="alert"
                  className="mt-1.5 text-xs text-[#ffb4a4]"
                >
                  {errors.email.message}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="reset-code"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                6-digit recovery code
              </label>
              <input
                id="reset-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                aria-invalid={Boolean(errors.code)}
                aria-describedby={
                  errors.code ? 'reset-code-hint reset-code-error' : 'reset-code-hint'
                }
                disabled={resetMutation.isPending}
                className={`font-technical min-h-12 w-full rounded-xl border bg-white/8 px-3.5 text-center text-lg tracking-[0.35em] text-white placeholder:tracking-[0.25em] placeholder:text-white/30 transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                  errors.code
                    ? 'border-[#f0836d]/75 focus:border-[#f0836d]'
                    : 'border-white/18 focus:border-white/55'
                }`}
                {...register('code')}
              />
              <p id="reset-code-hint" className="mt-1.5 text-xs text-white/55">
                Enter the 6-digit numeric code from your recovery email.
              </p>
              {errors.code ? (
                <p
                  id="reset-code-error"
                  role="alert"
                  className="mt-1.5 text-xs text-[#ffb4a4]"
                >
                  {errors.code.message}
                </p>
              ) : null}
            </div>

            <PasswordField
              id="reset-new-password"
              label="New password"
              autoComplete="new-password"
              placeholder="At least 12 characters"
              hint="Use 12 to 72 UTF-8 bytes — a memorable passphrase or mix of letters, numbers, and symbols."
              disabled={resetMutation.isPending}
              error={errors.newPassword?.message}
              {...register('newPassword')}
            />

            <PasswordField
              id="reset-confirm-password"
              label="Confirm new password"
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              disabled={resetMutation.isPending}
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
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
                      {toSafeResetConfirmError(safeError)}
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
              {resetMutation.isPending
                ? 'Resetting password, please wait.'
                : ''}
            </div>

            <button
              type="submit"
              disabled={resetMutation.isPending}
              aria-busy={resetMutation.isPending}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#081217] shadow-sm transition-colors hover:bg-[#e5eff2] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {resetMutation.isPending ? (
                <>
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  <span>Resetting password…</span>
                </>
              ) : (
                <>
                  <span>Reset password</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-5 text-xs text-[var(--text-secondary)]">
            <span>Remembered your password?</span>
            <Link
              to={ROUTES.login}
              className="font-semibold text-white transition-colors hover:text-[var(--accent-mist)] hover:underline"
            >
              Back to sign in
            </Link>
          </div>
        </>
      )}
    </AuthLayout>
  );
}
