import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { StatusBadge } from '../components/StatusBadge';
import { AuthLayout } from '../layouts/AuthLayout';
import { ApiClientError, normalizeApiError } from '../lib/apiClient';
import { requestPasswordReset } from '../lib/authApi';

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address.')
    .email('Enter a valid email address.')
    .max(320, 'Email address must be at most 320 characters.'),
});

type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

function toSafeResetRequestError(error: ApiClientError): string {
  if (error.isNetworkError) {
    return error.message;
  }
  if (error.status === 429) {
    return 'Too many password reset requests were made. Wait a moment before trying again.';
  }
  if (error.status === 503) {
    return 'Password recovery is temporarily unavailable while security checks recover. Try again shortly.';
  }
  if (error.status === 400) {
    return 'Enter a valid email address and try again.';
  }
  return 'Unable to process this request right now. Try again shortly.';
}

export function ForgotPasswordPage() {
  const [submittedEmail, setSubmittedEmail] = useState<string>('');

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: '',
    },
  });

  const resetRequestMutation = useMutation({
    mutationFn: (email: string) => requestPasswordReset({ email }),
    onSuccess: (_data, email) => {
      setSubmittedEmail(email);
    },
    onError: (unknownError) => {
      const normalized = normalizeApiError(unknownError);
      if (normalized.status === 400) {
        for (const fieldError of normalized.fieldErrors) {
          if (fieldError.field === 'email') {
            setError('email', { message: fieldError.message });
          }
        }
      }
    },
  });

  const onSubmit = handleSubmit((values) => {
    if (resetRequestMutation.isPending) {
      return;
    }
    resetRequestMutation.reset();
    resetRequestMutation.mutate(values.email.trim());
  });

  const safeError = resetRequestMutation.error
    ? normalizeApiError(resetRequestMutation.error)
    : null;

  return (
    <AuthLayout
      eyebrow="04 / Password Recovery"
      title="Reset your UniSphere password."
      description="Enter the email address associated with your account. Active, verified accounts receive a single-use 6-digit recovery code."
      asideFooter={
        <div className="flex flex-wrap items-center gap-3 text-sm text-white/75">
          <span>Remembered your password?</span>
          <Link
            to={ROUTES.login}
            className="inline-flex items-center gap-1.5 font-semibold text-white underline decoration-white/35 underline-offset-4 transition-colors hover:text-[var(--accent-mist)]"
          >
            <span>Return to sign in</span>
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>
      }
    >
      {resetRequestMutation.isSuccess && resetRequestMutation.data ? (
        <div role="status" aria-live="polite" className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <StatusBadge
              tone="teal"
              label="Request accepted"
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
            />
            <span className="font-technical text-[11px] text-white/60 uppercase">
              5 Min Expiry
            </span>
          </div>

          <div>
            <h2 className="font-display text-2xl font-medium text-white">
              Check your inbox
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {resetRequestMutation.data.message}
            </p>
          </div>

          <div className="glass-card-inset rounded-xl p-4 text-xs leading-relaxed text-white/75">
            For account security, this confirmation is identical whether or not an
            active account is registered for that address. Recovery codes expire
            after 5 minutes.
          </div>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
            <Link
              to={ROUTES.resetPassword}
              state={{ email: submittedEmail }}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-white bg-white px-4 py-2 text-sm font-semibold text-[#081217] shadow-sm transition-colors hover:bg-[#e5eff2]"
            >
              <span>Enter reset code</span>
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
            <ActionLink to={ROUTES.login} variant="secondary">
              Back to sign in
            </ActionLink>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <h2 className="font-display text-2xl font-medium tracking-[-0.02em] text-white">
              Forgot password
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Request a 6-digit password reset code by email.
            </p>
          </div>

          <form onSubmit={onSubmit} noValidate className="space-y-5">
            <div>
              <label
                htmlFor="forgot-email"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                Email address
              </label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@gmail.com"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'forgot-email-error' : undefined}
                disabled={resetRequestMutation.isPending}
                className={`min-h-11 w-full rounded-xl border bg-white/8 px-3.5 text-sm text-white placeholder:text-white/40 transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                  errors.email
                    ? 'border-[#f0836d]/75 focus:border-[#f0836d]'
                    : 'border-white/18 focus:border-white/55'
                }`}
                {...register('email')}
              />
              {errors.email ? (
                <p
                  id="forgot-email-error"
                  role="alert"
                  className="mt-1.5 text-xs text-[#ffb4a4]"
                >
                  {errors.email.message}
                </p>
              ) : null}
            </div>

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
                      {toSafeResetRequestError(safeError)}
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
              {resetRequestMutation.isPending
                ? 'Sending password reset request, please wait.'
                : ''}
            </div>

            <button
              type="submit"
              disabled={resetRequestMutation.isPending}
              aria-busy={resetRequestMutation.isPending}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#081217] shadow-sm transition-colors hover:bg-[#e5eff2] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {resetRequestMutation.isPending ? (
                <>
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  <span>Sending request…</span>
                </>
              ) : (
                <>
                  <span>Send reset code</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-5 text-xs text-[var(--text-secondary)]">
            <span>Already have a reset code?</span>
            <Link
              to={ROUTES.resetPassword}
              className="font-semibold text-white transition-colors hover:text-[var(--accent-mist)] hover:underline"
            >
              Enter reset code
            </Link>
          </div>
        </>
      )}
    </AuthLayout>
  );
}
