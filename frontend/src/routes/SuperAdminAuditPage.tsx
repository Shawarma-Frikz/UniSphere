import { useState } from 'react';
import type { FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  FileSearch,
  KeyRound,
  LayoutDashboard,
  RefreshCw,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { StatusBadge } from '../components/StatusBadge';
import type { StatusTone } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchAuditEvents,
  fetchSecurityEvents,
  superAdminQueryKeys,
} from '../lib/superAdminApi';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  },
  {
    label: 'Audit & Security',
    href: ROUTES.superAdminAudit,
    icon: FileSearch,
    active: true,
  },
];

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

function securityTone(eventType: string): StatusTone {
  if (
    eventType.includes('FAILED') ||
    eventType.includes('REUSE') ||
    eventType.includes('REVOKED')
  ) {
    return 'clay';
  }
  if (
    eventType.includes('CREATED') ||
    eventType.includes('VERIFIED') ||
    eventType.includes('SUCCEEDED')
  ) {
    return 'teal';
  }
  return 'neutral';
}

export function SuperAdminAuditPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const isSuperAdmin = Boolean(
    isAuthenticated && user?.roles.includes('SUPER_ADMIN'),
  );
  const canReadAuditEvents = Boolean(
    isSuperAdmin &&
      (user?.permissions.includes('AUDIT_EVENT_READ') ||
        user?.roles.includes('SUPER_ADMIN')),
  );
  const canReadSecurityEvents = Boolean(
    isSuperAdmin &&
      (user?.permissions.includes('SECURITY_EVENT_READ') ||
        user?.roles.includes('SUPER_ADMIN')),
  );

  const [entityTypeInput, setEntityTypeInput] = useState('');
  const [entityIdInput, setEntityIdInput] = useState('');
  const [appliedEntityType, setAppliedEntityType] = useState('');
  const [appliedEntityId, setAppliedEntityId] = useState('');
  const [limit, setLimit] = useState(50);
  const [filterError, setFilterError] = useState<string | null>(null);

  const auditQuery = useQuery({
    queryKey: superAdminQueryKeys.auditEvents(
      limit,
      appliedEntityType,
      appliedEntityId,
    ),
    queryFn: ({ signal }) =>
      fetchAuditEvents(limit, signal, {
        entityType: appliedEntityType,
        entityId: appliedEntityId,
      }),
    enabled: canReadAuditEvents,
  });

  const securityQuery = useQuery({
    queryKey: superAdminQueryKeys.securityEvents(limit),
    queryFn: ({ signal }) => fetchSecurityEvents(limit, signal),
    enabled: canReadSecurityEvents,
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="SUPER ADMIN WORKSPACE"
        title="Restoring your session"
        description="Verifying your audit-trail permissions."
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

  function handleApplyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilterError(null);
    const trimmedId = entityIdInput.trim();
    if (trimmedId && !UUID_PATTERN.test(trimmedId)) {
      setFilterError('Entity ID filter must be a valid UUID.');
      return;
    }
    setAppliedEntityType(entityTypeInput.trim());
    setAppliedEntityId(trimmedId);
  }

  function handleResetFilters() {
    setEntityTypeInput('');
    setEntityIdInput('');
    setAppliedEntityType('');
    setAppliedEntityId('');
    setFilterError(null);
  }

  const auditEvents = auditQuery.data ?? [];
  const securityEvents = securityQuery.data ?? [];

  return (
    <AppShell
      roleLabel="SUPER_ADMIN"
      eyebrow="GOVERNANCE & TELEMETRY"
      title="Audit & security events"
      navItems={SUPER_ADMIN_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                SAFE METADATA ONLY · SERVER-BOUNDED
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Audit trail &amp; security events
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Filter audit events by entity type, entity UUID, and bounded
                result limit (up to 100 events). Sensitive payloads and secrets
                are never recorded or displayed.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusBadge
                tone={canReadAuditEvents ? 'teal' : 'brass'}
                label="AUDIT_EVENT_READ"
              />
              <StatusBadge
                tone={canReadSecurityEvents ? 'teal' : 'brass'}
                label="SECURITY_EVENT_READ"
              />
            </div>
          </div>

          <form
            onSubmit={handleApplyFilters}
            className="mt-4 grid gap-3 sm:grid-cols-12"
          >
            <label className="sm:col-span-4">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                Entity type
              </span>
              <input
                type="text"
                aria-label="Filter by entity type"
                value={entityTypeInput}
                onChange={(e) => setEntityTypeInput(e.target.value)}
                placeholder="e.g. COMPLAINT, USER, ROLE, ANNOUNCEMENT"
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40"
              />
            </label>

            <label className="sm:col-span-4">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                Entity UUID
              </span>
              <input
                type="text"
                aria-label="Filter by entity UUID"
                value={entityIdInput}
                onChange={(e) => setEntityIdInput(e.target.value)}
                placeholder="Optional exact entity UUID"
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40"
              />
            </label>

            <label className="sm:col-span-2">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                Result limit
              </span>
              <select
                aria-label="Event result limit"
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </label>

            <div className="flex items-end gap-2 sm:col-span-2">
              <button
                type="submit"
                className="flex-1 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#0b141a]"
              >
                Apply
              </button>
              <button
                type="button"
                onClick={handleResetFilters}
                className="rounded-xl border border-white/15 px-3 py-2 text-xs text-white"
              >
                Reset
              </button>
            </div>
          </form>

          {filterError ? (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-3 text-xs text-[#ffd7ce]"
            >
              {filterError}
            </div>
          ) : null}
        </section>

        <section
          aria-label="Audit events"
          className="glass-panel rounded-2xl p-5 sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <FileSearch
                className="h-4 w-4 text-[var(--accent-mist)]"
                aria-hidden="true"
              />
              <h2 className="font-display text-lg font-medium text-white">
                Audit events
              </h2>
            </div>
            <StatusBadge
              tone="neutral"
              label={`${auditEvents.length} loaded`}
            />
          </div>

          {auditQuery.isLoading ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Loading audit events…
            </p>
          ) : auditQuery.isError ? (
            <div role="alert" className="text-xs text-[#ffd7ce]">
              <p>{normalizeApiError(auditQuery.error).message}</p>
              <button
                type="button"
                onClick={() => auditQuery.refetch()}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-white"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : auditEvents.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              No audit events match the selected filters.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {auditEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-technical text-[11px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                        {ev.action} · {ev.entityType}
                      </p>
                      <p className="mt-1 text-[var(--text-secondary)]">
                        Actor: {ev.actorUserId ?? 'SYSTEM'}
                        {ev.entityId ? ` · Target: ${ev.entityId}` : ''}
                        {ev.requestId ? ` · REQ ${ev.requestId}` : ''}
                      </p>
                      {ev.safeMetadata ? (
                        <p className="mt-1 font-technical text-[11px] text-white/80">
                          {ev.safeMetadata}
                        </p>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      {formatDateTime(ev.createdAt)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-label="Security events"
          className="glass-panel rounded-2xl p-5 sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className="h-4 w-4 text-[var(--accent-mist)]"
                aria-hidden="true"
              />
              <h2 className="font-display text-lg font-medium text-white">
                Security events
              </h2>
            </div>
            <StatusBadge
              tone="neutral"
              label={`${securityEvents.length} loaded`}
            />
          </div>

          {securityQuery.isLoading ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Loading security events…
            </p>
          ) : securityQuery.isError ? (
            <div role="alert" className="text-xs text-[#ffd7ce]">
              {normalizeApiError(securityQuery.error).message}
            </div>
          ) : securityEvents.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              No security events recorded.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {securityEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        tone={securityTone(ev.eventType)}
                        label={ev.eventType}
                      />
                    </div>
                    <p className="mt-1.5 text-[var(--text-secondary)]">
                      Actor: {ev.actorUserId ?? 'SYSTEM'}
                      {ev.targetUserId ? ` · Target: ${ev.targetUserId}` : ''}
                    </p>
                    {ev.safeMetadata ? (
                      <p className="mt-1 font-technical text-[11px] text-white/80">
                        {ev.safeMetadata}
                      </p>
                    ) : null}
                  </div>
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    {formatDateTime(ev.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
