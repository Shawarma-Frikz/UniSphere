import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  Building2,
  CalendarClock,
  ClipboardCheck,
  KeyRound,
  LayoutDashboard,
  Lock,
  MessageSquareWarning,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { StatusBadge } from '../components/StatusBadge';
import type { StatusTone } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import {
  fetchAdminComplaints,
  fetchAdminEnrollmentWindows,
  fetchAdminPendingReservations,
  fetchAdminSessions,
  fetchAdminUsers,
  fetchCampusResources,
  adminQueryKeys,
} from '../lib/adminApi';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchPublicCourses,
  fetchPublicFaculties,
  fetchPublicOfferings,
  publicQueryKeys,
} from '../lib/publicApi';

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function formatTimeRange(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startsAt} – ${endsAt}`;
  }
  const day = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(start);
  const timeFmt = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${day} · ${timeFmt.format(start)}–${timeFmt.format(end)}`;
}

function statusTone(status: string): StatusTone {
  switch (status) {
    case 'AVAILABLE':
    case 'APPROVED':
    case 'RESOLVED':
    case 'ACTIVE':
      return 'teal';
    case 'PENDING':
    case 'IN_PROGRESS':
    case 'WAITING_FOR_STUDENT':
    case 'MAINTENANCE':
      return 'brass';
    case 'OPEN':
    case 'REJECTED':
    case 'RETIRED':
    case 'LOCKED':
    case 'DISABLED':
      return 'clay';
    default:
      return 'neutral';
  }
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
          permission required for this operational queue.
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

export function AdminOverviewPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const isAdmin = Boolean(
    isAuthenticated &&
      user &&
      (user.roles.includes('ADMIN') || user.roles.includes('SUPER_ADMIN')),
  );
  const permissions = new Set(user?.permissions ?? []);

  const canManageWindows = isAdmin && permissions.has('ENROLLMENT_WINDOW_MANAGE');
  const canManageSchedules = isAdmin && permissions.has('SCHEDULE_MANAGE');
  const canReviewReservations = isAdmin && permissions.has('RESERVATION_REVIEW');
  const canProcessComplaints = isAdmin && permissions.has('COMPLAINT_PROCESS');
  const canReadUsers = isAdmin && permissions.has('USER_READ');
  const canWriteCatalogue = isAdmin && permissions.has('CATALOGUE_WRITE');
  const canManageResources = isAdmin && permissions.has('RESOURCE_MANAGE');

  const facultiesQuery = useQuery({
    queryKey: publicQueryKeys.faculties(0, 5),
    queryFn: ({ signal }) => fetchPublicFaculties(0, 5, signal),
    enabled: isAdmin,
  });

  const coursesQuery = useQuery({
    queryKey: publicQueryKeys.courses(0, 5, ''),
    queryFn: ({ signal }) => fetchPublicCourses(0, 5, '', signal),
    enabled: isAdmin,
  });

  const offeringsQuery = useQuery({
    queryKey: publicQueryKeys.offerings(0, 5),
    queryFn: ({ signal }) => fetchPublicOfferings(0, 5, signal),
    enabled: isAdmin,
  });

  const windowsQuery = useQuery({
    queryKey: adminQueryKeys.enrollmentWindows(0, 5),
    queryFn: ({ signal }) => fetchAdminEnrollmentWindows(0, 5, signal),
    enabled: canManageWindows,
  });

  const sessionsQuery = useQuery({
    queryKey: adminQueryKeys.sessions(0, 5),
    queryFn: ({ signal }) => fetchAdminSessions(0, 5, signal),
    enabled: canManageSchedules,
  });

  const resourcesQuery = useQuery({
    queryKey: adminQueryKeys.resources(0, 5),
    queryFn: ({ signal }) => fetchCampusResources(0, 5, signal),
    enabled: isAdmin,
  });

  const reservationsQuery = useQuery({
    queryKey: adminQueryKeys.pendingReservations(0, 5),
    queryFn: ({ signal }) => fetchAdminPendingReservations(0, 5, signal),
    enabled: canReviewReservations,
  });

  const complaintsQuery = useQuery({
    queryKey: adminQueryKeys.complaints(0, 5),
    queryFn: ({ signal }) => fetchAdminComplaints(0, 5, signal),
    enabled: canProcessComplaints,
  });

  const usersQuery = useQuery({
    queryKey: adminQueryKeys.users(0, 5),
    queryFn: ({ signal }) => fetchAdminUsers(0, 5, signal),
    enabled: canReadUsers,
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="Administration Workspace"
        title="Restoring your session."
        description="Verifying your session cookie before loading administrative controls."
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
        title="Sign in to view the admin overview."
        description="Administrative summaries and operational queues require an authenticated ADMIN or SUPER_ADMIN account."
      >
        <div className="space-y-5">
          <StatusBadge
            tone="brass"
            label="Sign in required"
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
          />
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            You are not currently signed in. Sign in with your administrator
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

  if (!isAdmin) {
    return (
      <AuthLayout
        eyebrow="403 / Forbidden"
        title="Administrator role required."
        description="This workspace is restricted to accounts holding ADMIN or SUPER_ADMIN roles."
      >
        <div className="space-y-5">
          <StatusBadge
            tone="clay"
            label="Access denied"
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
          />
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            You are signed in as <strong className="text-white">{user.displayName}</strong>{' '}
            ({user.roles.join(', ')}), which does not include administrative access.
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
      label: 'Catalogue',
      href: '#catalogue-maintenance',
      icon: BookOpen,
      badge: coursesQuery.data?.totalElements,
    },
    {
      label: 'Enrollment Windows',
      href: '#enrollment-controls',
      icon: ClipboardCheck,
      badge: canManageWindows ? windowsQuery.data?.totalElements : undefined,
    },
    {
      label: 'Schedules',
      href: '#schedules',
      icon: CalendarClock,
      badge: canManageSchedules ? sessionsQuery.data?.totalElements : undefined,
    },
    {
      label: 'Rooms & Resources',
      href: '#resources',
      icon: Building2,
      badge: resourcesQuery.data?.totalElements,
    },
    {
      label: 'Reservations',
      href: '#reservations',
      icon: KeyRound,
      badge: canReviewReservations ? reservationsQuery.data?.totalElements : undefined,
    },
    {
      label: 'Complaints',
      href: '#complaints',
      icon: MessageSquareWarning,
      badge: canProcessComplaints ? complaintsQuery.data?.totalElements : undefined,
    },
    {
      label: 'Users',
      href: '#users',
      icon: Users,
      badge: canReadUsers ? usersQuery.data?.totalElements : undefined,
    },
    {
      label: 'Organization',
      href: ROUTES.adminOrganization,
      icon: Building2,
    },
    {
      label: 'Catalogue Workspace',
      href: ROUTES.adminCatalogue,
      icon: BookOpen,
    },
    {
      label: 'Window Controls',
      href: ROUTES.adminEnrollmentControls,
      icon: ClipboardCheck,
    },
    {
      label: 'Session Scheduler',
      href: ROUTES.adminSchedules,
      icon: CalendarClock,
    },
    {
      label: 'Resource Inventory',
      href: ROUTES.adminResources,
      icon: Building2,
    },
    {
      label: 'Reservation Triage',
      href: ROUTES.adminReservations,
      icon: KeyRound,
    },
    {
      label: 'Complaint Queue',
      href: ROUTES.adminComplaints,
      icon: MessageSquareWarning,
    },
    {
      label: 'User Directory',
      href: ROUTES.adminUsers,
      icon: Users,
    },
  ];

  function refreshAll() {
    void facultiesQuery.refetch();
    void coursesQuery.refetch();
    void offeringsQuery.refetch();
    void resourcesQuery.refetch();
    if (canManageWindows) void windowsQuery.refetch();
    if (canManageSchedules) void sessionsQuery.refetch();
    if (canReviewReservations) void reservationsQuery.refetch();
    if (canProcessComplaints) void complaintsQuery.refetch();
    if (canReadUsers) void usersQuery.refetch();
  }

  return (
    <AppShell
      roleLabel="Admin Portal"
      eyebrow="Administration / Overview"
      title={`Welcome, ${user.displayName}`}
      subtitle="Operational summaries scoped strictly to your assigned administrative permissions."
      navItems={navItems}
      headerActions={
        <button
          type="button"
          onClick={refreshAll}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white bg-white px-3.5 py-2 text-xs font-semibold text-[#081217] hover:bg-[#e5eff2]"
        >
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      }
    >
      <div className="space-y-6">
        <section
          aria-label="Assigned administrative permissions"
          className="glass-panel rounded-2xl p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-technical text-[10px] tracking-[0.12em] text-white/60 uppercase">
              Assigned Permissions ({user.permissions.length})
            </span>
            <div className="flex flex-wrap gap-1.5">
              {user.permissions.length > 0 ? (
                user.permissions.map((perm) => (
                  <span
                    key={perm}
                    className="font-technical rounded-full border border-white/15 bg-white/8 px-2.5 py-0.5 text-[10px] text-[var(--accent-mist)]"
                  >
                    {perm}
                  </span>
                ))
              ) : (
                <span className="text-xs text-[var(--text-secondary)]">
                  No granular permissions assigned
                </span>
              )}
            </div>
          </div>
        </section>

        <section id="overview-summary" aria-label="Live administrative summary counts">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="glass-panel rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Published courses
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {coursesQuery.isPending
                  ? '…'
                  : coursesQuery.isError
                    ? '—'
                    : coursesQuery.data.totalElements}
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Registration windows
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {!canManageWindows
                  ? 'Locked'
                  : windowsQuery.isPending
                    ? '…'
                    : windowsQuery.isError
                      ? '—'
                      : windowsQuery.data.totalElements}
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Pending reservations
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {!canReviewReservations
                  ? 'Locked'
                  : reservationsQuery.isPending
                    ? '…'
                    : reservationsQuery.isError
                      ? '—'
                      : reservationsQuery.data.totalElements}
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Complaint queue
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {!canProcessComplaints
                  ? 'Locked'
                  : complaintsQuery.isPending
                    ? '…'
                    : complaintsQuery.isError
                      ? '—'
                      : complaintsQuery.data.totalElements}
              </p>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-6">
            <SectionCard
              id="catalogue-maintenance"
              eyebrow="Academics"
              title="Catalogue maintenance"
              badge={
                <StatusBadge
                  tone={canWriteCatalogue ? 'teal' : 'neutral'}
                  label={canWriteCatalogue ? 'Write enabled' : 'Read only'}
                />
              }
            >
              {facultiesQuery.isPending ||
              coursesQuery.isPending ||
              offeringsQuery.isPending ? (
                <PanelLoading label="Loading academic catalogue counts…" />
              ) : facultiesQuery.isError ||
                coursesQuery.isError ||
                offeringsQuery.isError ? (
                <PanelError
                  error={
                    facultiesQuery.error ||
                    coursesQuery.error ||
                    offeringsQuery.error
                  }
                  onRetry={() => {
                    void facultiesQuery.refetch();
                    void coursesQuery.refetch();
                    void offeringsQuery.refetch();
                  }}
                  label="Catalogue unavailable"
                />
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="glass-card-inset rounded-xl p-3.5">
                      <span className="font-technical text-[10px] text-white/55 uppercase">
                        Faculties
                      </span>
                      <p className="font-display mt-1 text-2xl font-light text-white">
                        {facultiesQuery.data.totalElements}
                      </p>
                    </div>
                    <div className="glass-card-inset rounded-xl p-3.5">
                      <span className="font-technical text-[10px] text-white/55 uppercase">
                        Courses
                      </span>
                      <p className="font-display mt-1 text-2xl font-light text-white">
                        {coursesQuery.data.totalElements}
                      </p>
                    </div>
                    <div className="glass-card-inset rounded-xl p-3.5">
                      <span className="font-technical text-[10px] text-white/55 uppercase">
                        Offerings
                      </span>
                      <p className="font-display mt-1 text-2xl font-light text-white">
                        {offeringsQuery.data.totalElements}
                      </p>
                    </div>
                  </div>
                  {offeringsQuery.data.content.length === 0 ? (
                    <PanelEmpty
                      title="No course offerings published"
                      description="Create faculties, departments, courses, and semester offerings to enable enrollment."
                    />
                  ) : (
                    <ul className="space-y-2">
                      {offeringsQuery.data.content.map((offering) => (
                        <li
                          key={offering.id}
                          className="glass-card-inset flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-xs"
                        >
                          <span className="text-white">
                            <span className="font-technical mr-2 font-semibold text-[var(--accent-amber)]">
                              {offering.courseCode}
                            </span>
                            {offering.courseTitle} ({offering.sectionCode})
                          </span>
                          <span className="font-technical text-white/60">
                            {offering.semesterName}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </SectionCard>

            <SectionCard
              id="enrollment-controls"
              eyebrow="Registration"
              title="Enrollment windows"
            >
              {!canManageWindows ? (
                <PanelScopeNotice permission="ENROLLMENT_WINDOW_MANAGE" />
              ) : windowsQuery.isPending ? (
                <PanelLoading label="Loading registration windows…" />
              ) : windowsQuery.isError ? (
                <PanelError
                  error={windowsQuery.error}
                  onRetry={() => void windowsQuery.refetch()}
                  label="Enrollment windows unavailable"
                />
              ) : windowsQuery.data.content.length === 0 ? (
                <PanelEmpty
                  title="No registration windows configured"
                  description="Create a semester registration window to allow eligible students to enroll."
                />
              ) : (
                <ul className="space-y-2.5">
                  {windowsQuery.data.content.map((windowItem) => (
                    <li
                      key={windowItem.id}
                      className="glass-card-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3"
                    >
                      <div>
                        <p className="font-technical text-xs text-white">
                          {formatTimeRange(windowItem.opensAt, windowItem.closesAt)}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          Max {windowItem.maxCreditsPerStudent} credits / student
                        </p>
                      </div>
                      <StatusBadge
                        tone={windowItem.cancelledAt ? 'clay' : 'teal'}
                        label={windowItem.cancelledAt ? 'Cancelled' : 'Configured'}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard
              id="schedules"
              eyebrow="Timetable"
              title="Scheduled class sessions"
            >
              {!canManageSchedules ? (
                <PanelScopeNotice permission="SCHEDULE_MANAGE" />
              ) : sessionsQuery.isPending ? (
                <PanelLoading label="Loading scheduled sessions…" />
              ) : sessionsQuery.isError ? (
                <PanelError
                  error={sessionsQuery.error}
                  onRetry={() => void sessionsQuery.refetch()}
                  label="Schedules unavailable"
                />
              ) : sessionsQuery.data.content.length === 0 ? (
                <PanelEmpty
                  title="No class sessions scheduled"
                  description="Active class sessions across campus rooms and labs will appear here."
                />
              ) : (
                <ul className="space-y-2.5">
                  {sessionsQuery.data.content.map((session) => (
                    <li
                      key={session.id}
                      className="glass-card-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-white">
                          <span className="font-technical mr-2 text-xs text-[var(--accent-amber)]">
                            {session.courseCode}
                          </span>
                          {session.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {formatTimeRange(session.startsAt, session.endsAt)}
                        </p>
                      </div>
                      <span className="font-technical text-xs text-[var(--accent-mist)]">
                        {session.resourceCode}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>

          <div className="space-y-6 xl:col-span-6">
            <SectionCard
              id="resources"
              eyebrow="Facilities"
              title="Rooms, labs &amp; equipment"
              badge={
                <StatusBadge
                  tone={canManageResources ? 'teal' : 'neutral'}
                  label={canManageResources ? 'Manage enabled' : 'Read only'}
                />
              }
            >
              {resourcesQuery.isPending ? (
                <PanelLoading label="Loading campus resources…" />
              ) : resourcesQuery.isError ? (
                <PanelError
                  error={resourcesQuery.error}
                  onRetry={() => void resourcesQuery.refetch()}
                  label="Resources unavailable"
                />
              ) : resourcesQuery.data.content.length === 0 ? (
                <PanelEmpty
                  title="No campus resources registered"
                  description="Add rooms, laboratories, and equipment so sessions and reservations can be booked."
                />
              ) : (
                <ul className="space-y-2.5">
                  {resourcesQuery.data.content.map((resource) => (
                    <li
                      key={resource.id}
                      className="glass-card-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-white">
                          <span className="font-technical mr-2 text-xs text-[var(--accent-amber)]">
                            {resource.code}
                          </span>
                          {resource.name}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {resource.kind} · Capacity {resource.capacity}
                          {resource.location ? ` · ${resource.location}` : ''}
                        </p>
                      </div>
                      <StatusBadge
                        tone={statusTone(resource.status)}
                        label={resource.status}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard
              id="reservations"
              eyebrow="Approvals"
              title="Pending reservation requests"
            >
              {!canReviewReservations ? (
                <PanelScopeNotice permission="RESERVATION_REVIEW" />
              ) : reservationsQuery.isPending ? (
                <PanelLoading label="Loading pending reservations…" />
              ) : reservationsQuery.isError ? (
                <PanelError
                  error={reservationsQuery.error}
                  onRetry={() => void reservationsQuery.refetch()}
                  label="Reservations unavailable"
                />
              ) : reservationsQuery.data.content.length === 0 ? (
                <PanelEmpty
                  title="No pending reservation requests"
                  description="All resource reservation requests have been reviewed."
                />
              ) : (
                <ul className="space-y-2.5">
                  {reservationsQuery.data.content.map((reservation) => (
                    <li
                      key={reservation.id}
                      className="glass-card-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-white">
                          {reservation.resourceName} ({reservation.resourceCode})
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {reservation.purpose} ·{' '}
                          {formatTimeRange(
                            reservation.startsAt,
                            reservation.endsAt,
                          )}
                        </p>
                      </div>
                      <StatusBadge
                        tone={statusTone(reservation.status)}
                        label={reservation.status}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard
              id="complaints"
              eyebrow="Triage"
              title="Complaint queue"
            >
              {!canProcessComplaints ? (
                <PanelScopeNotice permission="COMPLAINT_PROCESS" />
              ) : complaintsQuery.isPending ? (
                <PanelLoading label="Loading complaint queue…" />
              ) : complaintsQuery.isError ? (
                <PanelError
                  error={complaintsQuery.error}
                  onRetry={() => void complaintsQuery.refetch()}
                  label="Complaints unavailable"
                />
              ) : complaintsQuery.data.content.length === 0 ? (
                <PanelEmpty
                  title="Complaint queue is empty"
                  description="New student tickets across academic, facilities, technical, and safety categories will appear here."
                />
              ) : (
                <ul className="space-y-2.5">
                  {complaintsQuery.data.content.map((complaint) => (
                    <li
                      key={complaint.id}
                      className="glass-card-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-white">
                          <span className="font-technical mr-2 text-xs text-[var(--accent-amber)]">
                            {complaint.ticketCode}
                          </span>
                          {complaint.title}
                        </p>
                        <p className="font-technical mt-0.5 text-[10px] text-white/55 uppercase">
                          {complaint.category} · Updated{' '}
                          {formatDateTime(complaint.updatedAt)}
                        </p>
                      </div>
                      <StatusBadge
                        tone={statusTone(complaint.status)}
                        label={complaint.status.replace(/_/g, ' ')}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard
              id="users"
              eyebrow="Directory"
              title="User accounts"
            >
              {!canReadUsers ? (
                <PanelScopeNotice permission="USER_READ" />
              ) : usersQuery.isPending ? (
                <PanelLoading label="Loading user accounts…" />
              ) : usersQuery.isError ? (
                <PanelError
                  error={usersQuery.error}
                  onRetry={() => void usersQuery.refetch()}
                  label="Users unavailable"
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
                        tone={statusTone(account.status)}
                        label={account.status}
                      />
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
