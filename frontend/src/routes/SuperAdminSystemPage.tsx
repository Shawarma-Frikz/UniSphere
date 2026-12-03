import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CheckCircle2,
  FileSearch,
  KeyRound,
  LayoutDashboard,
  RefreshCw,
  Settings2,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { StatusBadge } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { normalizeApiError } from '../lib/apiClient';
import { fetchFoundationStatus, publicQueryKeys } from '../lib/publicApi';
import {
  fetchAdminSystemSettings,
  systemSettingsQueryKeys,
  updateAdminSystemSettings,
} from '../lib/systemSettingsApi';
import {
  fetchActuatorMetricNames,
  superAdminQueryKeys,
} from '../lib/superAdminApi';
import type {
  SystemSettingsResponse,
  UpdateSystemSettingsRequest,
} from '../types/api';

const SUPER_ADMIN_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.superAdmin, icon: LayoutDashboard },
  {
    label: 'Roles & Permissions',
    href: ROUTES.superAdminRoles,
    icon: KeyRound,
  },
  {
    label: 'System Configuration',
    href: ROUTES.superAdminSystem,
    icon: Settings2,
    active: true,
  },
  {
    label: 'Audit & Security',
    href: ROUTES.superAdminAudit,
    icon: FileSearch,
  },
];

export function SuperAdminSystemPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();
  const isSuperAdmin = Boolean(
    isAuthenticated && user?.roles.includes('SUPER_ADMIN'),
  );
  const canManageSettings = Boolean(
    isSuperAdmin && user?.permissions.includes('SYSTEM_CONFIGURATION_MANAGE'),
  );
  const [settingsDraft, setSettingsDraft] =
    useState<UpdateSystemSettingsRequest | null>(null);

  const foundationQuery = useQuery({
    queryKey: publicQueryKeys.foundation,
    queryFn: ({ signal }) => fetchFoundationStatus(signal),
    enabled: isSuperAdmin,
  });

  const metricsQuery = useQuery({
    queryKey: superAdminQueryKeys.actuatorMetrics,
    queryFn: ({ signal }) => fetchActuatorMetricNames(signal),
    enabled: isSuperAdmin,
  });

  const settingsQuery = useQuery({
    queryKey: systemSettingsQueryKeys.admin,
    queryFn: ({ signal }) => fetchAdminSystemSettings(signal),
    enabled: canManageSettings,
  });

  useEffect(() => {
    if (settingsQuery.data) {
      setSettingsDraft({
        studentRegistrationEnabled:
          settingsQuery.data.studentRegistrationEnabled,
        maintenanceMode: settingsQuery.data.maintenanceMode,
        maintenanceMessage: settingsQuery.data.maintenanceMessage,
      });
    }
  }, [settingsQuery.data]);

  const saveSettingsMutation = useMutation({
    mutationFn: updateAdminSystemSettings,
    onSuccess: async (settings: SystemSettingsResponse) => {
      const updatedDraft: UpdateSystemSettingsRequest = {
        studentRegistrationEnabled: settings.studentRegistrationEnabled,
        maintenanceMode: settings.maintenanceMode,
        maintenanceMessage: settings.maintenanceMessage,
      };
      setSettingsDraft(updatedDraft);
      queryClient.setQueryData(systemSettingsQueryKeys.admin, settings);
      queryClient.setQueryData(systemSettingsQueryKeys.public, settings);
      await queryClient.invalidateQueries({
        queryKey: systemSettingsQueryKeys.public,
      });
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="SUPER ADMIN WORKSPACE"
        title="Restoring your session"
        description="Verifying your super-administrator permissions."
      >
        <div className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
          Loading session…
        </div>
      </AuthLayout>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to={ROUTES.login} replace />;
  }

  if (!user.roles.includes('SUPER_ADMIN')) {
    return <Navigate to={ROUTES.unauthorized} replace />;
  }

  return (
    <AppShell
      roleLabel="SUPER_ADMIN"
      eyebrow="SYSTEM GOVERNANCE"
      title="System configuration"
      navItems={SUPER_ADMIN_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                RUNTIME POLICY &amp; HEALTH
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                System configuration &amp; runtime health
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Manage public registration and maintenance behavior. Changes
                are audited and take effect across the application.
              </p>
            </div>
            <StatusBadge
              tone={canManageSettings ? 'teal' : 'brass'}
              label={
                canManageSettings
                  ? 'SYSTEM_CONFIGURATION_MANAGE'
                  : 'Permission required'
              }
            />
          </div>

          {!canManageSettings ? (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-[#e3b56c]/35 bg-[#2a2112]/70 p-4 text-xs text-[#fae2b4]"
            >
              Your account needs the{' '}
              <code>SYSTEM_CONFIGURATION_MANAGE</code> permission to change
              system-wide settings.
            </div>
          ) : settingsQuery.isLoading ? (
            <p className="mt-4 text-xs text-[var(--text-secondary)]">
              Loading persisted settings…
            </p>
          ) : settingsQuery.isError ? (
            <div role="alert" className="mt-4 text-xs text-[#ffd7ce]">
              <p>{normalizeApiError(settingsQuery.error).message}</p>
              <button
                type="button"
                onClick={() => settingsQuery.refetch()}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-white"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : settingsDraft ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                saveSettingsMutation.reset();
                saveSettingsMutation.mutate(settingsDraft);
              }}
              className="mt-5 space-y-4 border-t border-white/10 pt-5"
            >
              <label className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <input
                  type="checkbox"
                  checked={settingsDraft.studentRegistrationEnabled}
                  onChange={(event) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      studentRegistrationEnabled: event.target.checked,
                    })
                  }
                  className="mt-0.5 h-4 w-4 accent-[#58b9aa]"
                />
                <span>
                  <span className="block text-sm font-medium text-white">
                    Allow student registration
                  </span>
                  <span className="mt-1 block text-xs text-[var(--text-secondary)]">
                    When disabled, new student accounts cannot be registered.
                    Existing users can still sign in.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <input
                  type="checkbox"
                  checked={settingsDraft.maintenanceMode}
                  onChange={(event) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      maintenanceMode: event.target.checked,
                    })
                  }
                  className="mt-0.5 h-4 w-4 accent-[#58b9aa]"
                />
                <span>
                  <span className="block text-sm font-medium text-white">
                    Enable maintenance mode
                  </span>
                  <span className="mt-1 block text-xs text-[var(--text-secondary)]">
                    Restricts normal application access while preserving
                    Super-Admin controls, sign-in, and account recovery.
                  </span>
                </span>
              </label>

              <label className="block space-y-1.5 text-xs text-[var(--text-secondary)]">
                <span>Maintenance notice shown to users</span>
                <textarea
                  required
                  maxLength={500}
                  rows={3}
                  value={settingsDraft.maintenanceMessage}
                  onChange={(event) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      maintenanceMessage: event.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white"
                />
                <span className="block text-right">
                  {settingsDraft.maintenanceMessage.length}/500
                </span>
              </label>

              {saveSettingsMutation.isError ? (
                <p role="alert" className="text-xs text-[#ffd7ce]">
                  {normalizeApiError(saveSettingsMutation.error).message}
                </p>
              ) : null}
              {saveSettingsMutation.isSuccess ? (
                <p
                  role="status"
                  className="flex items-center gap-2 text-xs text-[#d4f7ef]"
                >
                  <CheckCircle2
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  System settings saved and applied.
                </p>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-3">
                {settingsQuery.data ? (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Last updated{' '}
                    {new Date(settingsQuery.data.updatedAt).toLocaleString()}
                  </p>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={
                    saveSettingsMutation.isPending ||
                    !settingsDraft.maintenanceMessage.trim()
                  }
                  className="rounded-lg bg-[#176b68] px-4 py-2 text-sm font-semibold text-white hover:bg-[#125956] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saveSettingsMutation.isPending
                    ? 'Saving…'
                    : 'Save system settings'}
                </button>
              </div>
            </form>
          ) : null}
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          <section
            aria-label="Service foundation status"
            className="glass-panel rounded-2xl p-5 sm:p-6"
          >
            <div className="mb-3 flex items-center gap-2 border-b border-white/10 pb-2.5">
              <Activity className="h-4 w-4 text-[var(--accent-mist)]" aria-hidden="true" />
              <h2 className="font-display text-lg font-medium text-white">
                Service identity &amp; health
              </h2>
            </div>
            {foundationQuery.isLoading ? (
              <p className="text-xs text-[var(--text-secondary)]">Loading…</p>
            ) : foundationQuery.isError ? (
              <div role="alert" className="text-xs text-[#ffd7ce]">
                <p>{normalizeApiError(foundationQuery.error).message}</p>
                <button
                  type="button"
                  onClick={() => foundationQuery.refetch()}
                  className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-white"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Retry
                </button>
              </div>
            ) : foundationQuery.data ? (
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                  <dt className="text-[var(--text-secondary)]">Application</dt>
                  <dd className="font-medium text-white">
                    {foundationQuery.data.application}
                  </dd>
                </div>
                <div className="flex justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                  <dt className="text-[var(--text-secondary)]">Status</dt>
                  <dd>
                    <StatusBadge
                      tone="teal"
                      label={foundationQuery.data.status}
                    />
                  </dd>
                </div>
                <div className="flex justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                  <dt className="text-[var(--text-secondary)]">Probe latency</dt>
                  <dd className="font-technical text-white">
                    {foundationQuery.data.latencyMs} ms
                  </dd>
                </div>
              </dl>
            ) : null}
          </section>

          <section
            aria-label="Actuator metric catalogue"
            className="glass-panel rounded-2xl p-5 sm:p-6"
          >
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
              <h2 className="font-display text-lg font-medium text-white">
                Registered telemetry metrics
              </h2>
              <StatusBadge
                tone="neutral"
                label={`${metricsQuery.data?.names.length ?? 0} metrics`}
              />
            </div>
            {metricsQuery.isLoading ? (
              <p className="text-xs text-[var(--text-secondary)]">Loading…</p>
            ) : metricsQuery.isError ? (
              <div role="alert" className="text-xs text-[#ffd7ce]">
                {normalizeApiError(metricsQuery.error).message}
              </div>
            ) : metricsQuery.data && metricsQuery.data.names.length > 0 ? (
              <ul className="flex max-h-60 flex-wrap gap-1.5 overflow-y-auto">
                {metricsQuery.data.names.map((name) => (
                  <li
                    key={name}
                    className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 font-technical text-[10px] text-white/85"
                  >
                    {name}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                No actuator metric names returned.
              </p>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
