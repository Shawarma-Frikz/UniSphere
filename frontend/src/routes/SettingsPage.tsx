import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  RefreshCw,
  Settings,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { StatusBadge } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { ApiClientError, normalizeApiError } from '../lib/apiClient';
import {
  fetchNotificationPreferences,
  settingsQueryKeys,
  updateNotificationPreferences,
} from '../lib/settingsApi';

const preferencesSchema = z.object({
  inAppEnabled: z.boolean(),
  emailEnabled: z.boolean(),
});

type PreferencesFormValues = z.infer<typeof preferencesSchema>;

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function resolveOverviewRoute(roles: readonly string[]): string {
  if (roles.includes('SUPER_ADMIN')) return ROUTES.superAdmin;
  if (roles.includes('ADMIN')) return ROUTES.admin;
  if (roles.includes('PROFESSOR')) return ROUTES.professor;
  if (roles.includes('STUDENT')) return ROUTES.student;
  return ROUTES.home;
}

function toSafePreferenceError(error: ApiClientError): string {
  if (error.isNetworkError) {
    return error.message;
  }
  if (error.status === 401) {
    return 'Your session expired. Sign in again to save notification settings.';
  }
  return 'Unable to save notification preferences right now.';
}

export function SettingsPage() {
  const { user, isAuthenticated, isRestoring, refreshSession, logout } =
    useAuth();
  const queryClient = useQueryClient();

  const [prefFeedback, setPrefFeedback] = useState<{
    tone: 'teal' | 'neutral';
    message: string;
  } | null>(null);
  const [sessionStatus, setSessionStatus] = useState<{
    tone: 'teal' | 'clay';
    message: string;
  } | null>(null);
  const [refreshingSession, setRefreshingSession] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const preferencesQuery = useQuery({
    queryKey: settingsQueryKeys.notificationPreferences,
    queryFn: ({ signal }) => fetchNotificationPreferences(signal),
    enabled: isAuthenticated,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { isDirty },
  } = useForm<PreferencesFormValues>({
    resolver: zodResolver(preferencesSchema),
    defaultValues: {
      inAppEnabled: true,
      emailEnabled: true,
    },
    values: preferencesQuery.data
      ? {
          inAppEnabled: preferencesQuery.data.inAppEnabled,
          emailEnabled: preferencesQuery.data.emailEnabled,
        }
      : undefined,
    resetOptions: {
      keepDirtyValues: true,
    },
  });

  const saveMutation = useMutation({
    mutationFn: (payload: PreferencesFormValues) =>
      updateNotificationPreferences(payload),
    onSuccess: (saved) => {
      queryClient.setQueryData(settingsQueryKeys.notificationPreferences, saved);
      reset(
        {
          inAppEnabled: saved.inAppEnabled,
          emailEnabled: saved.emailEnabled,
        },
        { keepDirtyValues: false },
      );
      setPrefFeedback({
        tone: 'teal',
        message: 'Notification preferences saved.',
      });
    },
    onError: () => {
      setPrefFeedback(null);
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="Account Settings"
        title="Restoring your session."
        description="Verifying your session cookie before loading your account preferences."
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

  if (!isAuthenticated || !user) {
    return (
      <AuthLayout
        eyebrow="401 / Authentication Required"
        title="Sign in to manage settings."
        description="Notification delivery preferences and session controls require an authenticated UniSphere account."
      >
        <div className="space-y-5">
          <StatusBadge
            tone="brass"
            label="Sign in required"
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
          />
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            You are not currently signed in. Sign in to view or update your
            settings.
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

  const overviewRoute = resolveOverviewRoute(user.roles);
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
    },
    {
      label: 'Settings',
      href: ROUTES.settings,
      icon: Settings,
      active: true,
    },
  ];

  const onSubmitPreferences = handleSubmit((values) => {
    if (saveMutation.isPending) {
      return;
    }
    setPrefFeedback(null);
    saveMutation.reset();
    saveMutation.mutate({
      inAppEnabled: values.inAppEnabled,
      emailEnabled: values.emailEnabled,
    });
  });

  function handleDiscardPreferences() {
    if (!preferencesQuery.data) return;
    reset(
      {
        inAppEnabled: preferencesQuery.data.inAppEnabled,
        emailEnabled: preferencesQuery.data.emailEnabled,
      },
      { keepDirtyValues: false },
    );
    saveMutation.reset();
    setPrefFeedback({
      tone: 'neutral',
      message: 'Unsaved preference changes discarded.',
    });
  }

  async function handleRotateSession() {
    if (refreshingSession) return;
    setRefreshingSession(true);
    setSessionStatus(null);
    try {
      const token = await refreshSession();
      if (token) {
        setSessionStatus({
          tone: 'teal',
          message: 'Session refreshed and refresh cookie rotated.',
        });
      } else {
        setSessionStatus({
          tone: 'clay',
          message: 'Session could not be refreshed. Sign in again.',
        });
      }
    } finally {
      setRefreshingSession(false);
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
    }
  }

  const saveError = saveMutation.error
    ? normalizeApiError(saveMutation.error)
    : null;

  return (
    <AppShell
      roleLabel="Account Settings"
      eyebrow="Preferences &amp; Security"
      title="Account &amp; Notification Settings"
      subtitle="Manage delivery channels and active session controls supported by the API."
      navItems={navItems}
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="notification-prefs-heading"
          className="glass-panel rounded-2xl p-6 sm:p-8 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-2.5">
              <Bell aria-hidden="true" className="h-4 w-4 text-[var(--accent-amber)]" />
              <div>
                <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                  Communication
                </p>
                <h2
                  id="notification-prefs-heading"
                  className="font-display mt-0.5 text-xl font-medium text-white"
                >
                  Notification preferences
                </h2>
              </div>
            </div>
            {preferencesQuery.data ? (
              <span className="font-technical text-[10px] text-white/55">
                Updated {formatDateTime(preferencesQuery.data.updatedAt)}
              </span>
            ) : null}
          </div>

          {preferencesQuery.isPending ? (
            <div
              role="status"
              aria-live="polite"
              className="glass-card-inset mt-6 rounded-xl p-5"
            >
              <p className="font-technical text-[11px] tracking-[0.08em] text-white/65 uppercase">
                Loading notification preferences…
              </p>
            </div>
          ) : preferencesQuery.isError ? (
            <div
              role="alert"
              className="mt-6 rounded-xl border border-[#f0836d]/35 bg-[#361613]/65 p-4 text-xs text-[#ffd7ce]"
            >
              <p>{normalizeApiError(preferencesQuery.error).message}</p>
              <button
                type="button"
                onClick={() => void preferencesQuery.refetch()}
                className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/18"
              >
                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            </div>
          ) : (
            <form onSubmit={onSubmitPreferences} noValidate className="mt-6 space-y-4">
              <label
                htmlFor="pref-in-app"
                className="glass-card-inset flex cursor-pointer items-start justify-between gap-4 rounded-xl p-4 transition-colors hover:border-white/25"
              >
                <div>
                  <span className="block text-sm font-medium text-white">
                    In-app notifications
                  </span>
                  <span className="mt-1 block text-xs text-[var(--text-secondary)]">
                    Receive enrollment receipts, complaint updates, and
                    announcements inside UniSphere.
                  </span>
                </div>
                <input
                  id="pref-in-app"
                  type="checkbox"
                  disabled={saveMutation.isPending}
                  className="mt-1 h-5 w-5 shrink-0 accent-[#84c5d2]"
                  {...register('inAppEnabled')}
                />
              </label>

              <label
                htmlFor="pref-email"
                className="glass-card-inset flex cursor-pointer items-start justify-between gap-4 rounded-xl p-4 transition-colors hover:border-white/25"
              >
                <div>
                  <span className="block text-sm font-medium text-white">
                    Email notifications
                  </span>
                  <span className="mt-1 block text-xs text-[var(--text-secondary)]">
                    Receive asynchronous SMTP email updates for complaints and
                    targeted announcements.
                  </span>
                </div>
                <input
                  id="pref-email"
                  type="checkbox"
                  disabled={saveMutation.isPending}
                  className="mt-1 h-5 w-5 shrink-0 accent-[#84c5d2]"
                  {...register('emailEnabled')}
                />
              </label>

              {prefFeedback ? (
                <div
                  role="status"
                  aria-live="polite"
                  className={`rounded-xl border p-3.5 text-xs ${
                    prefFeedback.tone === 'teal'
                      ? 'border-[#84c5d2]/35 bg-[#123842]/70 text-[#b6e8f2]'
                      : 'border-white/18 bg-white/8 text-white/85'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>{prefFeedback.message}</span>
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
                      <p className="font-medium">
                        {toSafePreferenceError(saveError)}
                      </p>
                      {saveError.requestId ? (
                        <p className="font-technical text-[10px] text-white/60">
                          REQ / {saveError.requestId}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saveMutation.isPending || !isDirty}
                  aria-busy={saveMutation.isPending}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#081217] shadow-sm transition-colors hover:bg-[#e5eff2] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {saveMutation.isPending ? (
                    <>
                      <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                      <span>Saving…</span>
                    </>
                  ) : (
                    <span>Save preferences</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDiscardPreferences}
                  disabled={saveMutation.isPending || !isDirty}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/25 bg-white/8 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/16 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Discard
                </button>
              </div>
            </form>
          )}
        </section>

        <section
          aria-labelledby="session-security-heading"
          className="glass-panel rounded-2xl p-6 sm:p-8 lg:col-span-5"
        >
          <div className="flex items-center gap-2 border-b border-white/10 pb-4">
            <KeyRound aria-hidden="true" className="h-4 w-4 text-[var(--accent-amber)]" />
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                Security
              </p>
              <h2
                id="session-security-heading"
                className="font-display mt-0.5 text-xl font-medium text-white"
              >
                Session &amp; password actions
              </h2>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <div className="glass-card-inset rounded-xl p-4">
              <p className="text-sm font-medium text-white">Active session</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Your session uses a short-lived in-memory bearer token and an
                HttpOnly rotating refresh cookie. Token values are never shown.
              </p>

              {sessionStatus ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-3"
                >
                  <StatusBadge
                    tone={sessionStatus.tone}
                    label={sessionStatus.message}
                  />
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleRotateSession()}
                  disabled={refreshingSession}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/18 disabled:opacity-55"
                >
                  <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>
                    {refreshingSession ? 'Refreshing…' : 'Refresh session'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  disabled={signingOut}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#f0836d]/40 bg-[#3a1613]/70 px-3.5 py-2 text-xs font-semibold text-[#ffd7ce] hover:bg-[#4b1d19] disabled:opacity-55"
                >
                  <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
                </button>
              </div>
            </div>

            <div className="glass-card-inset rounded-xl p-4">
              <p className="text-sm font-medium text-white">Password recovery</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                To change your password, use the email OTP recovery flow (which
                also revokes active refresh sessions).
              </p>
              <Link
                to={ROUTES.forgotPassword}
                className="mt-3 inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--accent-mist)] hover:text-white hover:underline"
              >
                <span>Reset password via email</span>
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
