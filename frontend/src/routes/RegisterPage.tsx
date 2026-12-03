import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Loader2, MailCheck, ShieldAlert } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { PasswordField } from '../components/PasswordField';
import { StatusBadge } from '../components/StatusBadge';
import { AuthLayout } from '../layouts/AuthLayout';
import { ApiClientError, normalizeApiError } from '../lib/apiClient';
import { registerAccount } from '../lib/authApi';
import {
  fetchPublicSystemSettings,
  systemSettingsQueryKeys,
} from '../lib/systemSettingsApi';

const textEncoder = new TextEncoder();

const registerSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(2, 'Display name must be at least 2 characters.')
      .max(160, 'Display name must be at most 160 characters.'),
    email: z
      .string()
      .trim()
      .min(1, 'Enter your email address.')
      .email('Enter a valid email address.')
      .max(320, 'Email address must be at most 320 characters.'),
    password: z
      .string()
      .refine(
        (value) => textEncoder.encode(value).length >= 12,
        'Password must be at least 12 UTF-8 bytes.',
      )
      .refine(
        (value) => textEncoder.encode(value).length <= 72,
        'Password must be at most 72 UTF-8 bytes.',
      ),
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

function toSafeRegisterError(error: ApiClientError): string {
  if (error.isNetworkError) {
    return error.message;
  }
  if (error.status === 429) {
    return 'Too many registration attempts were made. Wait a moment before trying again.';
  }
  if (error.code === 'REGISTRATION_DISABLED') {
    return 'New student registration is currently disabled by the university.';
  }
  if (error.code === 'MAINTENANCE_MODE') {
    return error.message;
  }
  if (error.status === 503) {
    return 'Registration is temporarily unavailable while security checks recover. Try again shortly.';
  }
  if (error.status === 400) {
    return error.message || 'Check the highlighted fields and try again.';
  }
  return 'Unable to process registration right now. No account confirmation was recorded.';
}

export function RegisterPage() {
  const [submittedEmail, setSubmittedEmail] = useState<string>('');
  const settingsQuery = useQuery({
    queryKey: systemSettingsQueryKeys.public,
    queryFn: ({ signal }) => fetchPublicSystemSettings(signal),
    staleTime: 15_000,
  });
  const registrationClosed = Boolean(
    settingsQuery.data &&
      (settingsQuery.data.maintenanceMode ||
        !settingsQuery.data.studentRegistrationEnabled),
  );

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      displayName: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const registerMutation = useMutation({
    mutationFn: (payload: {
      email: string;
      password: string;
      displayName: string;
    }) => registerAccount(payload),
    onSuccess: (_data, variables) => {
      setSubmittedEmail(variables.email);
    },
    onError: (unknownError) => {
      const normalized = normalizeApiError(unknownError);
      if (normalized.status === 400) {
        for (const fieldError of normalized.fieldErrors) {
          if (
            fieldError.field === 'email' ||
            fieldError.field === 'password' ||
            fieldError.field === 'displayName'
          ) {
            setError(fieldError.field, { message: fieldError.message });
          }
        }
      }
    },
  });

  const onSubmit = handleSubmit((values) => {
    if (registerMutation.isPending) {
      return;
    }
    registerMutation.reset();
    registerMutation.mutate({
      displayName: values.displayName.trim(),
      email: values.email.trim(),
      password: values.password,
    });
  });

  const safeError = registerMutation.error
    ? normalizeApiError(registerMutation.error)
    : null;

  return (
    <AuthLayout
      eyebrow="02 / Student Registration"
      title="Create your UniSphere student account."
      description="Register with your ordinary email address, including Gmail or personal providers. New accounts receive the student role after email verification."
      asideFooter={
        <div className="flex flex-wrap items-center gap-3 text-sm text-white/75">
          <span>Already verified your email?</span>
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
      {settingsQuery.isError ? (
        <p role="status" className="mb-4 text-xs text-[#fae2b4]">
          Registration availability could not be checked. The server will
          confirm whether registration is open when you submit.
        </p>
      ) : null}

      {registrationClosed ? (
        <section
          role="status"
          className="glass-panel space-y-3 rounded-2xl p-5"
        >
          <StatusBadge tone="brass" label="Registration unavailable" />
          <h2 className="font-display text-2xl font-medium text-white">
            {settingsQuery.data?.maintenanceMode
              ? 'UniSphere is under maintenance'
              : 'Student registration is closed'}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {settingsQuery.data?.maintenanceMode
              ? settingsQuery.data.maintenanceMessage
              : 'New student accounts are not being accepted right now. You can still sign in to an existing account.'}
          </p>
          <ActionLink to={ROUTES.login} variant="secondary">
            Sign in to UniSphere
          </ActionLink>
        </section>
      ) : registerMutation.isSuccess && registerMutation.data ? (
        <div role="status" aria-live="polite" className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <StatusBadge
              tone="teal"
              label="Request accepted"
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
            />
            <span className="font-technical text-[11px] text-white/60 uppercase">
              OTP Pending
            </span>
          </div>

          <div>
            <h2 className="font-display text-2xl font-medium text-white">
              Check your email for a verification code
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {registerMutation.data.message}
            </p>
          </div>

          <div className="glass-card-inset rounded-xl p-4 text-xs leading-relaxed text-white/80">
            <p className="font-technical text-[10px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
              Submitted address
            </p>
            <p className="mt-1 font-medium text-white">{submittedEmail}</p>
            <p className="mt-2 text-white/65">
              Enter the 6-digit single-use verification code on the verification page
              before signing in.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
            <Link
              to={ROUTES.verifyEmail}
              state={{ email: submittedEmail }}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-white bg-white px-4 py-2 text-sm font-semibold text-[#081217] shadow-sm transition-colors hover:bg-[#e5eff2]"
            >
              <span>Verify email code</span>
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
            <ActionLink to={ROUTES.login} variant="secondary">
              Back to sign in
            </ActionLink>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-5">
            <h2 className="font-display text-2xl font-medium tracking-[-0.02em] text-white">
              Create account
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Use any valid personal or university email address.
            </p>
          </div>

          <div className="glass-card-inset mb-5 flex items-start gap-2.5 rounded-xl p-3.5 text-xs text-white/80">
            <MailCheck
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-mist)]"
            />
            <p className="leading-relaxed">
              A 6-digit email verification code will be sent to verify your address
              before you can sign in.
            </p>
          </div>

          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="register-display-name"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                Display name
              </label>
              <input
                id="register-display-name"
                type="text"
                autoComplete="name"
                placeholder="Idris Foudhaili"
                aria-invalid={Boolean(errors.displayName)}
                aria-describedby={
                  errors.displayName ? 'register-display-name-error' : undefined
                }
                disabled={registerMutation.isPending}
                className={`min-h-11 w-full rounded-xl border bg-white/8 px-3.5 text-sm text-white placeholder:text-white/40 transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                  errors.displayName
                    ? 'border-[#f0836d]/75 focus:border-[#f0836d]'
                    : 'border-white/18 focus:border-white/55'
                }`}
                {...register('displayName')}
              />
              {errors.displayName ? (
                <p
                  id="register-display-name-error"
                  role="alert"
                  className="mt-1.5 text-xs text-[#ffb4a4]"
                >
                  {errors.displayName.message}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="register-email"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                Email address
              </label>
              <input
                id="register-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@gmail.com"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'register-email-error' : undefined}
                disabled={registerMutation.isPending}
                className={`min-h-11 w-full rounded-xl border bg-white/8 px-3.5 text-sm text-white placeholder:text-white/40 transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                  errors.email
                    ? 'border-[#f0836d]/75 focus:border-[#f0836d]'
                    : 'border-white/18 focus:border-white/55'
                }`}
                {...register('email')}
              />
              {errors.email ? (
                <p
                  id="register-email-error"
                  role="alert"
                  className="mt-1.5 text-xs text-[#ffb4a4]"
                >
                  {errors.email.message}
                </p>
              ) : null}
            </div>

            <PasswordField
              id="register-password"
              label="Password"
              autoComplete="new-password"
              placeholder="At least 12 characters"
              hint="Use 12 to 72 UTF-8 bytes — a memorable passphrase or mix of letters, numbers, and symbols."
              disabled={registerMutation.isPending}
              error={errors.password?.message}
              {...register('password')}
            />

            <PasswordField
              id="register-confirm-password"
              label="Confirm password"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              disabled={registerMutation.isPending}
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
                      {toSafeRegisterError(safeError)}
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
              {registerMutation.isPending ? 'Submitting registration, please wait.' : ''}
            </div>

            <button
              type="submit"
              disabled={registerMutation.isPending}
              aria-busy={registerMutation.isPending}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#081217] shadow-sm transition-colors hover:bg-[#e5eff2] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {registerMutation.isPending ? (
                <>
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  <span>Submitting…</span>
                </>
              ) : (
                <>
                  <span>Create student account</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-5 text-xs text-[var(--text-secondary)]">
            <span>Already have an account?</span>
            <Link
              to={ROUTES.login}
              className="font-semibold text-white transition-colors hover:text-[var(--accent-mist)] hover:underline"
            >
              Sign in
            </Link>
          </div>
        </>
      )}
    </AuthLayout>
  );
}
