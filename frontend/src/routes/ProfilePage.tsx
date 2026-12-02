import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  KeyRound,
  LayoutDashboard,
  Loader2,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { StatusBadge } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { ApiClientError, normalizeApiError } from '../lib/apiClient';
import { fetchCurrentUser, updateCurrentUserProfile } from '../lib/authApi';

const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(160, 'Display name must be at most 160 characters.'),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const PROFILE_QUERY_KEY = ['users', 'me'] as const;

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Not verified';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function resolveOverviewRoute(roles: readonly string[]): string {
  if (roles.includes('SUPER_ADMIN')) return ROUTES.superAdmin;
  if (roles.includes('ADMIN')) return ROUTES.admin;
  if (roles.includes('PROFESSOR')) return ROUTES.professor;
  if (roles.includes('STUDENT')) return ROUTES.student;
  return ROUTES.home;
}

function toSafeProfileError(error: ApiClientError): string {
  if (error.isNetworkError) {
    return error.message;
  }
  if (error.status === 400) {
    return error.message || 'Check your display name and try again.';
  }
  if (error.status === 401) {
    return 'Your session expired. Sign in again to update your profile.';
  }
  return 'Unable to save profile changes right now.';
}

export function ProfilePage() {
  const { user, isAuthenticated, isRestoring, updateUser } = useAuth();
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<{
    tone: 'teal' | 'neutral';
    message: string;
  } | null>(null);

  const profileQuery = useQuery({
    queryKey: PROFILE_QUERY_KEY,
    queryFn: ({ signal }) => fetchCurrentUser(signal),
    enabled: isAuthenticated,
    initialData: user ?? undefined,
  });

  const activeProfile = profileQuery.data ?? user;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      displayName: activeProfile?.displayName ?? '',
    },
    values: activeProfile
      ? { displayName: activeProfile.displayName }
      : undefined,
    resetOptions: {
      keepDirtyValues: true,
    },
  });

  const updateMutation = useMutation({
    mutationFn: (payload: ProfileFormValues) =>
      updateCurrentUserProfile(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(PROFILE_QUERY_KEY, updated);
      updateUser(updated);
      reset({ displayName: updated.displayName });
      setFeedback({
        tone: 'teal',
        message: 'Profile changes saved to your account.',
      });
    },
    onError: (unknownError) => {
      setFeedback(null);
      const normalized = normalizeApiError(unknownError);
      if (normalized.status === 400) {
        for (const fieldError of normalized.fieldErrors) {
          if (fieldError.field === 'displayName') {
            setError('displayName', { message: fieldError.message });
          }
        }
      }
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="Account Profile"
        title="Restoring your session."
        description="Verifying your session cookie before loading your private profile."
      >
        <div role="status" aria-live="polite" className="space-y-3 py-6">
          <StatusBadge tone="neutral" label="Checking session" />
          <p className="text-sm text-[var(--text-secondary)]">
            Please wait while UniSphere restores your active session…
          </p>
        </div>
      </AuthLayout>
    );
  }

  if (!isAuthenticated || !activeProfile) {
    return (
      <AuthLayout
        eyebrow="401 / Authentication Required"
        title="Sign in to view your profile."
        description="Your private account profile, verified email, and role assignments are protected behind authentication."
      >
        <div className="space-y-5">
          <StatusBadge
            tone="brass"
            label="Sign in required"
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
          />
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            You are not currently signed in. Sign in to view or update your
            account profile.
          </p>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <ActionLink to={ROUTES.login} variant="primary" className="flex-1">
              Sign in to UniSphere
            </ActionLink>
            <ActionLink to={ROUTES.home} variant="secondary">
              Back to home
            </ActionLink>
          </div>
        </div>
      </AuthLayout>
    );
  }

  const overviewRoute = resolveOverviewRoute(activeProfile.roles);
  const navItems: WorkspaceNavItem[] = [
    {
      label: 'Role Overview',
      href: overviewRoute,
      icon: LayoutDashboard,
    },
    {
      label: 'Profile',
      href: ROUTES.profile,
      icon: UserCheck,
      active: true,
    },
  ];

  const onSubmit = handleSubmit((values) => {
    if (updateMutation.isPending) {
      return;
    }
    setFeedback(null);
    updateMutation.reset();
    updateMutation.mutate({
      displayName: values.displayName.trim(),
    });
  });

  function handleCancel() {
    reset(
      { displayName: activeProfile?.displayName ?? '' },
      { keepDirtyValues: false },
    );
    updateMutation.reset();
    setFeedback({
      tone: 'neutral',
      message: 'Unsaved edits discarded.',
    });
  }

  const saveError = updateMutation.error
    ? normalizeApiError(updateMutation.error)
    : null;

  return (
    <AppShell
      roleLabel="Account Profile"
      eyebrow="Users / Me"
      title={activeProfile.displayName}
      subtitle="Manage your supported account details and review your verified roles."
      navItems={navItems}
      headerActions={
        <button
          type="button"
          onClick={() => void profileQuery.refetch()}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/8 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/16"
        >
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="profile-edit-heading"
          className="glass-panel rounded-2xl p-6 sm:p-8 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center gap-4 border-b border-white/10 pb-5">
            <div
              aria-hidden="true"
              className="font-display grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-white/25 bg-[#123842] text-xl font-medium text-white"
            >
              {getInitials(activeProfile.displayName)}
            </div>
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                Editable Profile
              </p>
              <h2
                id="profile-edit-heading"
                className="font-display mt-0.5 text-xl font-medium text-white"
              >
                Account display details
              </h2>
            </div>
          </div>

          {profileQuery.isError ? (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-[#f0836d]/35 bg-[#361613]/65 p-4 text-xs text-[#ffd7ce]"
            >
              <p>{normalizeApiError(profileQuery.error).message}</p>
            </div>
          ) : null}

          <form onSubmit={onSubmit} noValidate className="mt-6 space-y-5">
            <div>
              <label
                htmlFor="profile-display-name"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                Display name
              </label>
              <input
                id="profile-display-name"
                type="text"
                autoComplete="name"
                aria-invalid={Boolean(errors.displayName)}
                aria-describedby={
                  errors.displayName
                    ? 'profile-display-name-hint profile-display-name-error'
                    : 'profile-display-name-hint'
                }
                disabled={updateMutation.isPending}
                className={`min-h-11 w-full rounded-xl border bg-white/8 px-3.5 text-sm text-white placeholder:text-white/40 transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                  errors.displayName
                    ? 'border-[#f0836d]/75 focus:border-[#f0836d]'
                    : 'border-white/18 focus:border-white/55'
                }`}
                {...register('displayName')}
              />
              <p
                id="profile-display-name-hint"
                className="mt-1.5 text-xs text-white/55"
              >
                Shown across your UniSphere workspace (2 to 160 characters).
              </p>
              {errors.displayName ? (
                <p
                  id="profile-display-name-error"
                  role="alert"
                  className="mt-1.5 text-xs text-[#ffb4a4]"
                >
                  {errors.displayName.message}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="profile-email-readonly"
                className="font-technical mb-1.5 block text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
              >
                Email address (read-only)
              </label>
              <input
                id="profile-email-readonly"
                type="email"
                readOnly
                value={activeProfile.email}
                className="min-h-11 w-full cursor-not-allowed rounded-xl border border-white/12 bg-white/4 px-3.5 text-sm text-white/70 focus:outline-none"
              />
            </div>

            {feedback ? (
              <div
                role="status"
                aria-live="polite"
                className={`rounded-xl border p-3.5 text-xs ${
                  feedback.tone === 'teal'
                    ? 'border-[#84c5d2]/35 bg-[#123842]/70 text-[#b6e8f2]'
                    : 'border-white/18 bg-white/8 text-white/85'
                }`}
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>{feedback.message}</span>
                </div>
              </div>
            ) : null}

            {saveError ? (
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
                    <p className="font-medium">{toSafeProfileError(saveError)}</p>
                    {saveError.requestId ? (
                      <p className="font-technical text-[10px] text-white/60">
                        REQ / {saveError.requestId}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={updateMutation.isPending || !isDirty}
                aria-busy={updateMutation.isPending}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#081217] shadow-sm transition-colors hover:bg-[#e5eff2] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {updateMutation.isPending ? (
                  <>
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                    <span>Saving…</span>
                  </>
                ) : (
                  <span>Save changes</span>
                )}
              </button>

              <button
                type="button"
                onClick={handleCancel}
                disabled={updateMutation.isPending || !isDirty}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/25 bg-white/8 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/16 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>

        <aside
          aria-labelledby="account-security-heading"
          className="glass-panel rounded-2xl p-6 sm:p-8 lg:col-span-5"
        >
          <div className="flex items-center gap-2 border-b border-white/10 pb-4">
            <KeyRound aria-hidden="true" className="h-4 w-4 text-[var(--accent-amber)]" />
            <h2
              id="account-security-heading"
              className="font-display text-xl font-medium text-white"
            >
              Account &amp; access posture
            </h2>
          </div>

          <dl className="mt-5 space-y-4 text-xs">
            <div className="glass-card-inset flex items-center justify-between rounded-xl px-4 py-3">
              <dt className="font-technical text-white/60 uppercase">Status</dt>
              <dd>
                <StatusBadge
                  tone={activeProfile.status === 'ACTIVE' ? 'teal' : 'brass'}
                  label={activeProfile.status}
                />
              </dd>
            </div>

            <div className="glass-card-inset flex items-center justify-between gap-2 rounded-xl px-4 py-3">
              <dt className="font-technical text-white/60 uppercase">
                Email verified
              </dt>
              <dd className="text-right text-white">
                {formatDateTime(activeProfile.emailVerifiedAt)}
              </dd>
            </div>

            <div className="glass-card-inset rounded-xl p-4">
              <dt className="font-technical text-white/60 uppercase">
                Assigned roles
              </dt>
              <dd className="mt-2 flex flex-wrap gap-1.5">
                {activeProfile.roles.map((role) => (
                  <span
                    key={role}
                    className="font-technical rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] text-white"
                  >
                    {role}
                  </span>
                ))}
              </dd>
            </div>

            <div className="glass-card-inset rounded-xl p-4">
              <dt className="font-technical text-white/60 uppercase">
                Granular permissions ({activeProfile.permissions.length})
              </dt>
              <dd className="mt-2 flex flex-wrap gap-1.5">
                {activeProfile.permissions.length > 0 ? (
                  activeProfile.permissions.map((perm) => (
                    <span
                      key={perm}
                      className="font-technical rounded-full border border-white/15 bg-white/6 px-2.5 py-0.5 text-[10px] text-[var(--accent-mist)]"
                    >
                      {perm}
                    </span>
                  ))
                ) : (
                  <span className="text-white/60">Role-based defaults only</span>
                )}
              </dd>
            </div>
          </dl>

          <p className="mt-5 text-xs leading-relaxed text-[var(--text-secondary)]">
            Profile avatars are not currently supported because the backend has no
            profile-picture field or file-storage endpoint yet.
          </p>
        </aside>
      </div>
    </AppShell>
  );
}
