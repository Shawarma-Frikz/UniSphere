import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { ROUTES } from '../app/routes';
import { PasswordField } from '../components/PasswordField';
import { StatusBadge } from '../components/StatusBadge';
import { AuthLayout } from '../layouts/AuthLayout';
import { normalizeApiError } from '../lib/apiClient';
import { completeStaffInvitation } from '../lib/authApi';

const textEncoder = new TextEncoder();

const invitationSchema = z
  .object({
    email: z.string().trim().email('Enter a valid email address.').max(320),
    code: z.string().regex(/^[0-9]{6}$/, 'Enter the 6-digit invitation code.'),
    newPassword: z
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
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

type InvitationFormValues = z.infer<typeof invitationSchema>;

export function AcceptInvitationPage() {
  const [searchParams] = useSearchParams();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<InvitationFormValues>({
    resolver: zodResolver(invitationSchema),
    defaultValues: {
      email: searchParams.get('email') ?? '',
      code: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const completeMutation = useMutation({
    mutationFn: completeStaffInvitation,
  });

  const onSubmit = handleSubmit((values) => {
    completeMutation.mutate({
      email: values.email.trim(),
      code: values.code,
      newPassword: values.newPassword,
    });
  });

  const apiError = completeMutation.error
    ? normalizeApiError(completeMutation.error)
    : null;

  return (
    <AuthLayout
      eyebrow="STAFF ACCOUNT SETUP"
      title="Accept your UniSphere invitation."
      description="Verify the invitation sent by your Super Admin, then choose a password for your staff account."
      asideFooter={
        <div className="flex flex-wrap items-center gap-2 text-sm text-white/75">
          <span>Already set up your account?</span>
          <Link
            to={ROUTES.login}
            className="inline-flex items-center gap-1 font-semibold text-white underline decoration-white/35 underline-offset-4 hover:text-[var(--accent-mist)]"
          >
            Sign in <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </div>
      }
    >
      {completeMutation.isSuccess ? (
        <section role="status" aria-live="polite" className="space-y-5">
          <StatusBadge
            tone="teal"
            label="Account activated"
            icon={<CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />}
          />
          <div>
            <h2 className="font-display text-2xl font-medium text-white">
              Your staff account is ready
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Your email is verified and your password has been set. Sign in to
              continue to your workspace.
            </p>
          </div>
          <Link
            to={ROUTES.login}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#081217] shadow-sm hover:bg-[#e5eff2]"
          >
            Sign in to UniSphere
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </section>
      ) : (
        <>
          <div className="mb-5">
            <StatusBadge tone="brass" label="One-time invitation" />
            <h2 className="font-display mt-3 text-2xl font-medium text-white">
              Set up your account
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Use the 6-digit code from your invitation email. It expires
              shortly and can only be used once.
            </p>
          </div>

          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="invitation-email"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                Email address
              </label>
              <input
                id="invitation-email"
                type="email"
                autoComplete="email"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'invitation-email-error' : undefined}
                className="min-h-11 w-full rounded-xl border border-white/18 bg-white/8 px-3.5 text-sm text-white placeholder:text-white/40 focus:outline-none"
                {...register('email')}
              />
              {errors.email ? (
                <p id="invitation-email-error" role="alert" className="mt-1 text-xs text-[#ffb4a4]">
                  {errors.email.message}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="invitation-code"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                Invitation code
              </label>
              <input
                id="invitation-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                aria-invalid={Boolean(errors.code)}
                aria-describedby={errors.code ? 'invitation-code-error' : undefined}
                className="font-technical min-h-12 w-full rounded-xl border border-white/18 bg-white/8 px-3.5 text-center text-lg tracking-[0.35em] text-white placeholder:text-white/40 focus:outline-none"
                {...register('code')}
              />
              {errors.code ? (
                <p id="invitation-code-error" role="alert" className="mt-1 text-xs text-[#ffb4a4]">
                  {errors.code.message}
                </p>
              ) : null}
            </div>

            <PasswordField
              id="invitation-password"
              label="Create password"
              autoComplete="new-password"
              placeholder="At least 12 characters"
              hint="Use 12 to 72 UTF-8 bytes."
              error={errors.newPassword?.message}
              {...register('newPassword')}
            />
            <PasswordField
              id="invitation-confirm-password"
              label="Confirm password"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />

            {apiError ? (
              <div role="alert" className="rounded-xl border border-[#f0836d]/40 bg-[#3a1613]/75 p-3.5 text-xs text-[#ffd7ce]">
                <p>{apiError.message}</p>
                {apiError.requestId ? (
                  <p className="font-technical mt-1 text-[10px] text-white/60">
                    REQ / {apiError.requestId}
                  </p>
                ) : null}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={completeMutation.isPending}
              aria-busy={completeMutation.isPending}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#081217] shadow-sm hover:bg-[#e5eff2] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {completeMutation.isPending ? 'Activating account…' : 'Set password and activate'}
              {!completeMutation.isPending ? (
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              ) : null}
            </button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
