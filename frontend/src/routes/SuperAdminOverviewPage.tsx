import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  FileSearch,
  KeyRound,
  LayoutDashboard,
  Lock,
  RefreshCw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { StatusBadge } from '../components/StatusBadge';
import type { StatusTone } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { adminQueryKeys, fetchAdminUsers } from '../lib/adminApi';
import { normalizeApiError } from '../lib/apiClient';
import { fetchFoundationStatus, publicQueryKeys } from '../lib/publicApi';
import {
  fetchActuatorMetricNames,
  fetchAdminPermissions,
  fetchAdminRoles,
  fetchAuditEvents,
  fetchSecurityEvents,
  superAdminQueryKeys,
} from '../lib/superAdminApi';

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function accountTone(status: string): StatusTone {
  switch (status) {
    case 'ACTIVE':
      return 'teal';
    case 'PENDING_VERIFICATION':
      return 'brass';
    case 'LOCKED':
    case 'DISABLED':
      return 'clay';
    default:
      return 'neutral';
  }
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

function PanelError({
  error,
  onRetry,
  label,
}: {
  error: unknown;
  onRetry: () => void;
  label: string;
}) {
  const normalized = normalizeApiError(error);
  return (
    <div
      role="alert"
      className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/65 p-4 text-xs text-[#ffd7ce]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge tone="clay" label={label} />
        {normalized.requestId ? (
          <span className="font-technical text-[10px] text-white/60">
            REQ / {normalized.requestId}
          </span>
        ) : null}
      </div>
      <p className="mt-2.5 leading-relaxed">{normalized.message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/18"
      >
        <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
        <span>Retry</span>
      </button>
    </div>
  );
}

function PanelEmpty({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="glass-card-inset rounded-xl p-5">
      <p className="font-display text-lg font-medium text-white">{title}</p>
      <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
        {description}
      </p>
    </div>
  );
}

function PanelLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" className="glass-card-inset rounded-xl p-5">
      <p className="font-technical text-[11px] tracking-[0.08em] text-white/65 uppercase">
        {label}
      </p>
      <div className="mt-3 space-y-2">
        <div className="h-10 rounded-lg border border-white/10 bg-white/5" />
        <div className="h-10 rounded-lg border border-white/10 bg-white/5" />
      </div>
    </div>
  );
}

function PanelScopeNotice({ permission }: { permission: string }) {
  return (
    <div className="glass-card-inset flex items-start gap-3 rounded-xl p-5 text-xs text-[var(--text-secondary)]">
      <Lock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-amber)]" />
      <div>
        <p className="font-medium text-white">Outside assigned scope</p>
        <p className="mt-1 leading-relaxed">
          Your account does not hold the{' '}
          <span className="font-technical text-[var(--accent-mist)]">
            {permission}
          </span>{' '}
          permission required for this view.
        </p>
      </div>
    </div>
  );
}

function SectionCard({
  id,
  eyebrow,
  title,
  badge,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="glass-panel rounded-2xl p-5 sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3.5">
        <div>
          <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
            {eyebrow}
          </p>
          <h2
            id={`${id}-heading`}
            className="font-display mt-1 text-xl font-medium tracking-[-0.02em] text-white"
          >
            {title}
          </h2>
        </div>
        {badge}
      </div>
      {children}
    </section>
  );
}

export function SuperAdminOverviewPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const isSuperAdmin = Boolean(
    isAuthenticated && user?.roles.includes('SUPER_ADMIN'),
  );
  const permissions = new Set(user?.permissions ?? []);

  const canReadUsers = isSuperAdmin && permissions.has('USER_READ');
  const canCreateStaff = isSuperAdmin && permissions.has('USER_CREATE');
  const canAssignRolePerms =
    isSuperAdmin && permissions.has('ROLE_PERMISSION_ASSIGN');
  const canReadSecurityEvents =
    isSuperAdmin && permissions.has('SECURITY_EVENT_READ');
  const canReadAuditEvents =
    isSuperAdmin && permissions.has('AUDIT_EVENT_READ');

  const foundationQuery = useQuery({
    queryKey: publicQueryKeys.foundation,
    queryFn: ({ signal }) => fetchFoundationStatus(signal),
    enabled: isSuperAdmin,
  });

  const usersQuery = useQuery({
    queryKey: adminQueryKeys.users(0, 5),
    queryFn: ({ signal }) => fetchAdminUsers(0, 5, signal),
    enabled: canReadUsers,
  });

  const rolesQuery = useQuery({
    queryKey: superAdminQueryKeys.roles,
    queryFn: ({ signal }) => fetchAdminRoles(signal),
    enabled: canAssignRolePerms,
  });

  const permissionsQuery = useQuery({
    queryKey: superAdminQueryKeys.permissions,
    queryFn: ({ signal }) => fetchAdminPermissions(signal),
    enabled: canAssignRolePerms,
  });

  const securityEventsQuery = useQuery({
    queryKey: superAdminQueryKeys.securityEvents(12),
    queryFn: ({ signal }) => fetchSecurityEvents(12, signal),
    enabled: canReadSecurityEvents,
  });

  const auditEventsQuery = useQuery({
    queryKey: superAdminQueryKeys.auditEvents(12),
    queryFn: ({ signal }) => fetchAuditEvents(12, signal),
    enabled: canReadAuditEvents,
  });

  const metricsQuery = useQuery({
    queryKey: superAdminQueryKeys.actuatorMetrics,
    queryFn: ({ signal }) => fetchActuatorMetricNames(signal),
    enabled: isSuperAdmin,
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="Super Admin Workspace"
        title="Restoring your session."
        description="Verifying your session cookie before loading system governance."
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
        title="Sign in to view the super-admin overview."
        description="System governance, role permissions, security events, and audit logs require an authenticated SUPER_ADMIN account."
      >
        <div className="space-y-5">
          <StatusBadge
            tone="brass"
            label="Sign in required"
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
          />
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            You are not currently signed in. Sign in with your super-administrator
            account to continue.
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

  if (!isSuperAdmin) {
    return (
      <AuthLayout
        eyebrow="403 / Forbidden"
        title="Super-admin role required."
        description="This workspace is restricted to accounts holding the SUPER_ADMIN role."
      >
        <div className="space-y-5">
          <StatusBadge
            tone="clay"
            label="Access denied"
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
          />
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            You are signed in as <strong className="text-white">{user.displayName}</strong>{' '}
            ({user.roles.join(', ')}), which does not include super-administrator
            privileges.
          </p>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <ActionLink to={ROUTES.home} variant="primary" className="flex-1">
              Return to UniSphere
            </ActionLink>
            <ActionLink to={ROUTES.login} variant="secondary">
              Account status
            </ActionLink>
          </div>
        </div>
      </AuthLayout>
    );
  }

  const navItems: WorkspaceNavItem[] = [
    {
      label: 'Overview',
      href: '#overview-summary',
      icon: LayoutDashboard,
      active: true,
    },
    {
      label: 'User Directory',
      href: '#users-roles',
      icon: Users,
      badge: canReadUsers ? usersQuery.data?.totalElements : undefined,
    },
    {
      label: 'Roles & Permissions',
      href: '#roles-permissions',
      icon: KeyRound,
      badge: canAssignRolePerms ? rolesQuery.data?.length : undefined,
    },
    {
      label: 'Security Events',
      href: '#security-events',
      icon: ShieldCheck,
      badge: canReadSecurityEvents ? securityEventsQuery.data?.length : undefined,
    },
    {
      label: 'Audit Trail',
      href: '#audit-events',
      icon: FileSearch,
      badge: canReadAuditEvents ? auditEventsQuery.data?.length : undefined,
    },
    {
      label: 'System & Metrics',
      href: '#system-settings',
      icon: Settings2,
      badge: metricsQuery.data?.names.length,
    },
    {
      label: 'Admin Operations',
      href: ROUTES.admin,
      icon: Activity,
    },
    {
      label: 'Manage Roles',
      href: ROUTES.superAdminRoles,
      icon: KeyRound,
    },
    {
      label: 'System Config',
      href: ROUTES.superAdminSystem,
      icon: Settings2,
    },
    {
      label: 'Audit & Security',
      href: ROUTES.superAdminAudit,
      icon: FileSearch,
    },
  ];

  const unisphereMetrics = (metricsQuery.data?.names ?? []).filter(
    (name) => name.startsWith('unisphere.') || name === 'http.server.requests',
  );

  function refreshAll() {
    void foundationQuery.refetch();
    void metricsQuery.refetch();
    if (canReadUsers) void usersQuery.refetch();
    if (canAssignRolePerms) {
      void rolesQuery.refetch();
      void permissionsQuery.refetch();
    }
    if (canReadSecurityEvents) void securityEventsQuery.refetch();
    if (canReadAuditEvents) void auditEventsQuery.refetch();
  }

  return (
    <AppShell
      roleLabel="Super Admin"
      eyebrow="System Governance / Overview"
      title={`Welcome, ${user.displayName}`}
      subtitle="Identity governance, role permissions, security events, audit trail, and live system observability."
      navItems={navItems}
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          {canCreateStaff ? (
            <ActionLink to={ROUTES.adminUsers} variant="primary">
              <UserPlus aria-hidden="true" className="h-4 w-4" />
              <span>Invite instructors &amp; admins</span>
            </ActionLink>
          ) : null}
          <button
            type="button"
            onClick={refreshAll}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white bg-white px-3.5 py-2 text-xs font-semibold text-[#081217] hover:bg-[#e5eff2]"
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        <section id="overview-summary" aria-label="Live system summary counts">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="glass-panel rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Registered users
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {!canReadUsers
                  ? 'Locked'
                  : usersQuery.isPending
                    ? '…'
                    : usersQuery.isError
                      ? '—'
                      : usersQuery.data.totalElements}
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                System roles
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {!canAssignRolePerms
                  ? 'Locked'
                  : rolesQuery.isPending
                    ? '…'
                    : rolesQuery.isError
                      ? '—'
                      : rolesQuery.data.length}
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Permission codes
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {!canAssignRolePerms
                  ? 'Locked'
                  : permissionsQuery.isPending
                    ? '…'
                    : permissionsQuery.isError
                      ? '—'
                      : permissionsQuery.data.length}
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Actuator metrics
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {metricsQuery.isPending
                  ? '…'
                  : metricsQuery.isError
                    ? '—'
                    : metricsQuery.data.names.length}
              </p>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-6">
            <SectionCard
              id="users-roles"
              eyebrow="Identity"
              title="User &amp; role administration"
              badge={
                <Link
                  to={ROUTES.admin}
                  className="font-technical rounded-xl border border-white/20 bg-white/8 px-3 py-1 text-[10px] tracking-[0.08em] text-white uppercase hover:bg-white/16"
                >
                  Admin Workspace
                </Link>
              }
            >
              {!canReadUsers ? (
                <PanelScopeNotice permission="USER_READ" />
              ) : usersQuery.isPending ? (
                <PanelLoading label="Loading user directory…" />
              ) : usersQuery.isError ? (
                <PanelError
                  error={usersQuery.error}
                  onRetry={() => void usersQuery.refetch()}
                  label="User directory unavailable"
                />
              ) : usersQuery.data.content.length === 0 ? (
                <PanelEmpty
                  title="No user accounts found"
                  description="Registered and bootstrapped accounts appear here."
                />
              ) : (
                <ul className="space-y-2.5">
                  {usersQuery.data.content.map((account) => (
                    <li
                      key={account.id}
                      className="glass-card-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-white">
                          {account.displayName}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {account.email} · {account.roles.join(', ')}
                        </p>
                      </div>
                      <StatusBadge
                        tone={accountTone(account.status)}
                        label={account.status}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard
              id="roles-permissions"
              eyebrow="Access Control"
              title="Roles &amp; permission catalog"
            >
              {!canAssignRolePerms ? (
                <PanelScopeNotice permission="ROLE_PERMISSION_ASSIGN" />
              ) : rolesQuery.isPending || permissionsQuery.isPending ? (
                <PanelLoading label="Loading roles and permissions…" />
              ) : rolesQuery.isError || permissionsQuery.isError ? (
                <PanelError
                  error={rolesQuery.error || permissionsQuery.error}
                  onRetry={() => {
                    void rolesQuery.refetch();
                    void permissionsQuery.refetch();
                  }}
                  label="Role matrix unavailable"
                />
              ) : (
                <div className="space-y-4">
                  <div>
                    <p className="font-technical mb-2 text-[10px] tracking-[0.1em] text-white/60 uppercase">
                      Active Roles
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {rolesQuery.data.map((role) => (
                        <span
                          key={role}
                          className="font-technical rounded-full border border-[var(--accent-mist)]/30 bg-[#123842]/70 px-3 py-1 text-[11px] font-medium text-[#b6e8f2]"
                        >
                          {role}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="font-technical mb-2 text-[10px] tracking-[0.1em] text-white/60 uppercase">
                      Available Permissions
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {permissionsQuery.data.map((permission) => (
                        <span
                          key={permission}
                          className="font-technical rounded-full border border-white/15 bg-white/6 px-2.5 py-1 text-[10px] text-white/85"
                        >
                          {permission}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </SectionCard>

            <SectionCard
              id="system-settings"
              eyebrow="Observability"
              title="System status &amp; supported metrics"
              badge={
                foundationQuery.data ? (
                  <StatusBadge
                    tone="teal"
                    label={`API ${foundationQuery.data.status}`}
                  />
                ) : null
              }
            >
              <div className="space-y-4">
                {metricsQuery.isPending ? (
                  <PanelLoading label="Querying /actuator/metrics…" />
                ) : metricsQuery.isError ? (
                  <PanelError
                    error={metricsQuery.error}
                    onRetry={() => void metricsQuery.refetch()}
                    label="Actuator metrics unavailable"
                  />
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-[var(--text-secondary)]">
                      Registered Micrometer metrics ({metricsQuery.data.names.length}{' '}
                      total). Application highlights:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {unisphereMetrics.length > 0 ? (
                        unisphereMetrics.map((metric) => (
                          <span
                            key={metric}
                            className="font-technical rounded-lg border border-white/15 bg-white/6 px-2.5 py-1 text-[10px] text-[var(--accent-amber)]"
                          >
                            {metric}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-[var(--text-secondary)]">
                          No application metric names reported yet.
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="glass-card-inset rounded-xl p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <span className="font-semibold text-white">
                    System configuration posture:
                  </span>{' '}
                  Runtime secrets (JWT keys, SMTP credentials, database URLs) are
                  intentionally excluded from API responses. Mutable runtime
                  system-settings endpoints are not yet exposed by the backend.
                </div>
              </div>
            </SectionCard>
          </div>

          <div className="space-y-6 xl:col-span-6">
            <SectionCard
              id="security-events"
              eyebrow="Security"
              title="Recent security events"
            >
              {!canReadSecurityEvents ? (
                <PanelScopeNotice permission="SECURITY_EVENT_READ" />
              ) : securityEventsQuery.isPending ? (
                <PanelLoading label="Loading security events…" />
              ) : securityEventsQuery.isError ? (
                <PanelError
                  error={securityEventsQuery.error}
                  onRetry={() => void securityEventsQuery.refetch()}
                  label="Security events unavailable"
                />
              ) : securityEventsQuery.data.length === 0 ? (
                <PanelEmpty
                  title="No security events recorded"
                  description="Authentication, OTP, and role-change security events appear here without secrets."
                />
              ) : (
                <ul className="space-y-2.5">
                  {securityEventsQuery.data.map((event) => (
                    <li
                      key={event.id}
                      className="glass-card-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3"
                    >
                      <div>
                        <StatusBadge
                          tone={securityTone(event.eventType)}
                          label={event.eventType}
                        />
                        {event.safeMetadata ? (
                          <p className="font-technical mt-1.5 text-[11px] text-[var(--text-secondary)]">
                            {event.safeMetadata}
                          </p>
                        ) : null}
                      </div>
                      <span className="font-technical text-[10px] text-white/55">
                        {formatDateTime(event.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard
              id="audit-events"
              eyebrow="Traceability"
              title="Audit events"
            >
              {!canReadAuditEvents ? (
                <PanelScopeNotice permission="AUDIT_EVENT_READ" />
              ) : auditEventsQuery.isPending ? (
                <PanelLoading label="Loading audit trail…" />
              ) : auditEventsQuery.isError ? (
                <PanelError
                  error={auditEventsQuery.error}
                  onRetry={() => void auditEventsQuery.refetch()}
                  label="Audit events unavailable"
                />
              ) : auditEventsQuery.data.length === 0 ? (
                <PanelEmpty
                  title="No audit events recorded yet"
                  description="Sensitive actions across complaints, announcements, and administration are logged here with safe metadata."
                />
              ) : (
                <ul className="space-y-2.5">
                  {auditEventsQuery.data.map((audit) => (
                    <li
                      key={audit.id}
                      className="glass-card-inset rounded-xl px-4 py-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-technical text-xs font-semibold text-[var(--accent-amber)]">
                          {audit.action}
                        </span>
                        <span className="font-technical text-[10px] text-white/55">
                          {audit.entityType} · {formatDateTime(audit.createdAt)}
                        </span>
                      </div>
                      {audit.safeMetadata || audit.requestId ? (
                        <p className="font-technical mt-1.5 text-[11px] text-[var(--text-secondary)]">
                          {[
                            audit.safeMetadata,
                            audit.requestId ? `REQ/${audit.requestId}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
