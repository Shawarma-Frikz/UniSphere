import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  MailCheck,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router-dom';
import { z } from 'zod';
import { ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { StatusBadge } from '../components/StatusBadge';
import { AuthLayout } from '../layouts/AuthLayout';
import { ApiClientError, normalizeApiError } from '../lib/apiClient';
import { resendVerificationCode, verifyEmailCode } from '../lib/authApi';

const RESEND_COOLDOWN_SECONDS = 60;

const verifySchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address.')
    .email('Enter a valid email address.')
    .max(320, 'Email address must be at most 320 characters.'),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit verification code.'),
});

type VerifyFormValues = z.infer<typeof verifySchema>;

interface VerifyLocationState {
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

function toSafeVerifyError(error: ApiClientError): string {
  if (error.isNetworkError) {
    return error.message;
  }
  if (error.code === 'INVALID_OR_EXPIRED_CODE') {
    return 'The verification code is invalid, expired, or has already been used. Request a new code if needed.';
  }
  if (error.status === 429) {
    return 'Too many verification attempts were made. Wait before trying again.';
  }
  if (error.status === 503) {
    return 'Verification is temporarily unavailable while security checks recover. Try again shortly.';
  }
  if (error.status === 400) {
    return error.message || 'Check your email and 6-digit code and try again.';
  }
  return 'Unable to verify this code right now. Try again shortly.';
}

function toSafeResendError(error: ApiClientError): string {
  if (error.isNetworkError) {
    return error.message;
  }
  if (error.status === 429) {
    return 'Too many resend requests were made. Wait for the cooldown before trying again.';
  }
  if (error.status === 503) {
    return 'Resend is temporarily unavailable while security checks recover. Try again shortly.';
  }
  if (error.status === 400) {
    return 'Enter a valid email address before requesting a new code.';
  }
  return 'Unable to resend the verification code right now.';
}

export function VerifyEmailPage() {
  const location = useLocation();
  const state = (location.state as VerifyLocationState | null) ?? null;
  const initialEmail =
    typeof state?.email === 'string' ? state.email.trim() : '';

  const [cooldownSeconds, setCooldownSeconds] = useState<number>(() =>
    initialEmail.length > 0 ? RESEND_COOLDOWN_SECONDS : 0,
  );
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds > 0]);

  const {
    register,
    handleSubmit,
    getValues,
    trigger,
    setError,
    formState: { errors },
  } = useForm<VerifyFormValues>({
    resolver: zodResolver(verifySchema),
    defaultValues: {
      email: initialEmail,
      code: '',
    },
  });

  const verifyMutation = useMutation({
    mutationFn: (payload: VerifyFormValues) => verifyEmailCode(payload),
    onError: (unknownError) => {
      const normalized = normalizeApiError(unknownError);
      if (normalized.status === 400) {
        for (const fieldError of normalized.fieldErrors) {
          if (fieldError.field === 'email' || fieldError.field === 'code') {
            setError(fieldError.field, { message: fieldError.message });
          }
        }
      }
    },
  });

  const resendMutation = useMutation({
    mutationFn: (email: string) => resendVerificationCode({ email }),
    onSuccess: (response) => {
      setResendNotice(response.message);
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
    },
    onError: (unknownError) => {
      const normalized = normalizeApiError(unknownError);
      if (normalized.retryAfterSeconds) {
        setCooldownSeconds(normalized.retryAfterSeconds);
      }
      setResendNotice(null);
    },
  });

  const onSubmit = handleSubmit((values) => {
    if (verifyMutation.isPending) {
      return;
    }
    verifyMutation.reset();
    verifyMutation.mutate({
      email: values.email.trim(),
      code: values.code.trim(),
    });
  });

  async function handleResend() {
    if (resendMutation.isPending || cooldownSeconds > 0) {
      return;
    }
    const emailValid = await trigger('email');
    if (!emailValid) {
      return;
    }
    resendMutation.reset();
    resendMutation.mutate(getValues('email').trim());
  }

  const verifyError = verifyMutation.error
    ? normalizeApiError(verifyMutation.error)
    : null;
  const resendError = resendMutation.error
    ? normalizeApiError(resendMutation.error)
    : null;

  return (
    <AuthLayout
      eyebrow="03 / Email Verification"
      title="Verify your email address."
      description="Enter the 6-digit single-use verification code sent to your inbox to activate your UniSphere student account."
      asideFooter={
        <div className="flex flex-wrap items-center gap-3 text-sm text-white/75">
          <span>Already verified?</span>
          <Link
            to={ROUTES.login}
            className="inline-flex items-center gap-1.5 font-semibold text-white underline decoration-white/35 underline-offset-4 transition-colors hover:text-[var(--accent-mist)]"
          >
            <span>Sign in to portal</span>
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>
      }
    >
      {verifyMutation.isSuccess ? (
        <div role="status" aria-live="polite" className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <StatusBadge
              tone="teal"
              label="Email verified"
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
            />
            <span className="font-technical text-[11px] text-white/60 uppercase">
              Account Active
            </span>
          </div>

          <div>
            <h2 className="font-display text-2xl font-medium text-white">
              Your email is verified
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Your student account is now active. You can sign in using your email
              and password.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
            <ActionLink to={ROUTES.login} variant="primary" className="flex-1">
              <span>Sign in to UniSphere</span>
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
              Enter verification code
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Codes expire after 5 minutes and can only be used once.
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
                  Verification code requested for{' '}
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
                htmlFor="verify-email"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                Email address
              </label>
              <input
                id="verify-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@gmail.com"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'verify-email-error' : undefined}
                disabled={verifyMutation.isPending}
                className={`min-h-11 w-full rounded-xl border bg-white/8 px-3.5 text-sm text-white placeholder:text-white/40 transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                  errors.email
                    ? 'border-[#f0836d]/75 focus:border-[#f0836d]'
                    : 'border-white/18 focus:border-white/55'
                }`}
                {...register('email')}
              />
              {errors.email ? (
                <p
                  id="verify-email-error"
                  role="alert"
                  className="mt-1.5 text-xs text-[#ffb4a4]"
                >
                  {errors.email.message}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="verify-code"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                6-digit verification code
              </label>
              <input
                id="verify-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                aria-invalid={Boolean(errors.code)}
                aria-describedby={
                  errors.code ? 'verify-code-hint verify-code-error' : 'verify-code-hint'
                }
                disabled={verifyMutation.isPending}
                className={`font-technical min-h-12 w-full rounded-xl border bg-white/8 px-3.5 text-center text-lg tracking-[0.35em] text-white placeholder:tracking-[0.25em] placeholder:text-white/30 transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                  errors.code
                    ? 'border-[#f0836d]/75 focus:border-[#f0836d]'
                    : 'border-white/18 focus:border-white/55'
                }`}
                {...register('code')}
              />
              <p id="verify-code-hint" className="mt-1.5 text-xs text-white/55">
                Enter the 6-digit numeric code from your email.
              </p>
              {errors.code ? (
                <p
                  id="verify-code-error"
                  role="alert"
                  className="mt-1.5 text-xs text-[#ffb4a4]"
                >
                  {errors.code.message}
                </p>
              ) : null}
            </div>

            {verifyError ? (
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
                      {toSafeVerifyError(verifyError)}
                    </p>
                    {verifyError.requestId ? (
                      <p className="font-technical text-[10px] text-white/60">
                        REQ / {verifyError.requestId}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}

            <div role="status" aria-live="polite" className="sr-only">
              {verifyMutation.isPending ? 'Verifying code, please wait.' : ''}
            </div>

            <button
              type="submit"
              disabled={verifyMutation.isPending}
              aria-busy={verifyMutation.isPending}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#081217] shadow-sm transition-colors hover:bg-[#e5eff2] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {verifyMutation.isPending ? (
                <>
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  <span>Verifying…</span>
                </>
              ) : (
                <>
                  <span>Verify email</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 space-y-3 border-t border-white/12 pt-5">
            {resendNotice ? (
              <p
                role="status"
                aria-live="polite"
                className="rounded-xl border border-[#84c5d2]/30 bg-[#123842]/65 p-3 text-xs text-[#b6e8f2]"
              >
                {resendNotice}
              </p>
            ) : null}

            {resendError ? (
              <p
                role="alert"
                className="rounded-xl border border-[#f0836d]/35 bg-[#3a1613]/65 p-3 text-xs text-[#ffd7ce]"
              >
                {toSafeResendError(resendError)}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[var(--text-secondary)]">
                Didn&apos;t receive a code?
              </span>
              <button
                type="button"
                onClick={() => void handleResend()}
                disabled={resendMutation.isPending || cooldownSeconds > 0}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/8 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/16 disabled:cursor-not-allowed disabled:opacity-55"
              >
                {resendMutation.isPending ? (
                  <>
                    <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                    <span>Sending…</span>
                  </>
                ) : cooldownSeconds > 0 ? (
                  <>
                    <Clock aria-hidden="true" className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                    <span>Resend in {cooldownSeconds}s</span>
                  </>
                ) : (
                  <>
                    <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Resend verification code</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </AuthLayout>
  );
}
