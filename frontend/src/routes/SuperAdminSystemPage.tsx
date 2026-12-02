import { useQuery } from '@tanstack/react-query';
import {
  Activity,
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
  fetchActuatorMetricNames,
  superAdminQueryKeys,
} from '../lib/superAdminApi';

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
  const isSuperAdmin = Boolean(
    isAuthenticated && user?.roles.includes('SUPER_ADMIN'),
  );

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
                SAFE RUNTIME INSPECTION
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                System configuration &amp; runtime health
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Grouped runtime status and actuator metric names without
                exposing credentials, tokens, signing keys, or secret values.
              </p>
            </div>
            <StatusBadge tone="brass" label="Config write API missing" />
          </div>

          <div
            role="status"
            className="mt-4 rounded-xl border border-[#e3b56c]/35 bg-[#2a2112]/70 p-4 text-xs text-[#fae2b4]"
          >
            <p className="font-medium text-white">
              Global system-configuration write API not implemented
            </p>
            <p className="mt-1 leading-relaxed">
              The backend currently exposes read-only foundation status (
              <code>GET /</code>) and metric names (
              <code>GET /actuator/metrics</code>), but no writable system
              configuration or feature-flag endpoints. No fake global toggles or
              unconfirmed saves are displayed.
            </p>
          </div>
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
