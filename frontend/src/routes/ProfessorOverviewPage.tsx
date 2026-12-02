import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  LayoutDashboard,
  MapPin,
  Megaphone,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { StatusBadge } from '../components/StatusBadge';
import type { StatusTone } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchProfessorAnnouncements,
  fetchProfessorNotifications,
  fetchProfessorReservations,
  fetchProfessorTimetable,
  fetchProfessorUnreadCount,
  fetchPublicOfferingsBatch,
  professorQueryKeys,
} from '../lib/professorApi';
import { markNotificationRead } from '../lib/studentApi';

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

function reservationTone(status: string): StatusTone {
  switch (status) {
    case 'APPROVED':
      return 'teal';
    case 'PENDING':
      return 'brass';
    case 'REJECTED':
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

export function ProfessorOverviewPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();
  const isProfessor = Boolean(isAuthenticated && user?.roles.includes('PROFESSOR'));

  const offeringsQuery = useQuery({
    queryKey: professorQueryKeys.offerings(0, 100),
    queryFn: ({ signal }) => fetchPublicOfferingsBatch(0, 100, signal),
    enabled: isProfessor,
  });

  const timetableQuery = useQuery({
    queryKey: professorQueryKeys.timetable(0, 10),
    queryFn: ({ signal }) => fetchProfessorTimetable(0, 10, signal),
    enabled: isProfessor,
  });

  const reservationsQuery = useQuery({
    queryKey: professorQueryKeys.reservations(0, 5),
    queryFn: ({ signal }) => fetchProfessorReservations(0, 5, signal),
    enabled: isProfessor,
  });

  const notificationsQuery = useQuery({
    queryKey: professorQueryKeys.notifications(0, 5),
    queryFn: ({ signal }) => fetchProfessorNotifications(0, 5, signal),
    enabled: isProfessor,
  });

  const unreadCountQuery = useQuery({
    queryKey: professorQueryKeys.unreadCount,
    queryFn: ({ signal }) => fetchProfessorUnreadCount(signal),
    enabled: isProfessor,
  });

  const announcementsQuery = useQuery({
    queryKey: professorQueryKeys.announcements(0, 4),
    queryFn: ({ signal }) => fetchProfessorAnnouncements(0, 4, signal),
    enabled: isProfessor,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: professorQueryKeys.notifications(0, 5),
      });
      void queryClient.invalidateQueries({
        queryKey: professorQueryKeys.unreadCount,
      });
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="Professor Workspace"
        title="Restoring your session."
        description="Verifying your session cookie before loading your teaching overview."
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
        title="Sign in to view your professor overview."
        description="Your teaching dashboard displays assigned course offerings, scheduled sessions, attendance tasks, reservations, and notices."
      >
        <div className="space-y-5">
          <StatusBadge
            tone="brass"
            label="Sign in required"
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
          />
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            You are not currently signed in. Sign in with your verified professor
            account to load your teaching workspace.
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

  if (!isProfessor) {
    return (
      <AuthLayout
        eyebrow="403 / Forbidden"
        title="Professor role required."
        description="This workspace is restricted to accounts holding the PROFESSOR role."
      >
        <div className="space-y-5">
          <StatusBadge
            tone="clay"
            label="Access denied"
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
          />
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            You are signed in as <strong className="text-white">{user.displayName}</strong>{' '}
            ({user.roles.join(', ')}), which does not include professor teaching access.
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

  const assignedOfferings = offeringsQuery.data
    ? offeringsQuery.data.content.filter((offering) =>
        offering.professorIds.includes(user.id),
      )
    : [];

  const sessions = timetableQuery.data?.content ?? [];
  const unreadCount = unreadCountQuery.data?.count;

  const navItems: WorkspaceNavItem[] = [
    {
      label: 'Overview',
      href: '#overview-summary',
      icon: LayoutDashboard,
      active: true,
    },
    {
      label: 'Assigned Courses',
      href: '#assigned-courses',
      icon: BookOpen,
      badge: offeringsQuery.data ? assignedOfferings.length : undefined,
    },
    {
      label: 'Teaching Schedule',
      href: '#teaching-schedule',
      icon: CalendarClock,
      badge: timetableQuery.data?.totalElements,
    },
    {
      label: 'Attendance Tasks',
      href: '#attendance-tasks',
      icon: ClipboardCheck,
      badge: timetableQuery.data ? sessions.length : undefined,
    },
    {
      label: 'Reservations',
      href: '#reservations',
      icon: KeyRound,
      badge: reservationsQuery.data?.totalElements,
    },
    {
      label: 'Notifications',
      href: '#notifications',
      icon: Bell,
      badge: unreadCount,
    },
    {
      label: 'Courses Directory',
      href: ROUTES.professorCourses,
      icon: BookOpen,
    },
    {
      label: 'Course Roster',
      href: ROUTES.professorRoster,
      icon: ClipboardCheck,
    },
    {
      label: 'Record Attendance',
      href: ROUTES.professorAttendance,
      icon: ClipboardCheck,
    },
    {
      label: 'Grade Entry',
      href: ROUTES.professorGrades,
      icon: BookOpen,
    },
    {
      label: 'Announcements',
      href: ROUTES.professorCommunications,
      icon: Megaphone,
    },
  ];

  function refreshAll() {
    void offeringsQuery.refetch();
    void timetableQuery.refetch();
    void reservationsQuery.refetch();
    void notificationsQuery.refetch();
    void unreadCountQuery.refetch();
    void announcementsQuery.refetch();
  }

  return (
    <AppShell
      roleLabel="Professor Portal"
      eyebrow="Professor / Overview"
      title={`Welcome, ${user.displayName}`}
      subtitle="Assignment-scoped teaching overview across your courses, sessions, attendance tasks, and reservations."
      navItems={navItems}
      headerActions={
        <>
          <a
            href="#notifications"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/8 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/16"
          >
            <Bell aria-hidden="true" className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
            <span>
              {unreadCountQuery.isPending
                ? 'Notifications'
                : unreadCountQuery.isError
                  ? 'Notifications —'
                  : `${unreadCount ?? 0} unread`}
            </span>
          </a>
          <button
            type="button"
            onClick={refreshAll}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white bg-white px-3.5 py-2 text-xs font-semibold text-[#081217] hover:bg-[#e5eff2]"
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </>
      }
    >
      <div className="space-y-6">
        <section id="overview-summary" aria-label="Teaching summary counts">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="glass-panel rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Assigned offerings
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {offeringsQuery.isPending
                  ? '…'
                  : offeringsQuery.isError
                    ? '—'
                    : assignedOfferings.length}
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Scheduled sessions
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {timetableQuery.isPending
                  ? '…'
                  : timetableQuery.isError
                    ? '—'
                    : timetableQuery.data.totalElements}
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Resource requests
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {reservationsQuery.isPending
                  ? '…'
                  : reservationsQuery.isError
                    ? '—'
                    : reservationsQuery.data.totalElements}
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Unread notifications
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {unreadCountQuery.isPending
                  ? '…'
                  : unreadCountQuery.isError
                    ? '—'
                    : unreadCountQuery.data.count}
              </p>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-7">
            <SectionCard
              id="assigned-courses"
              eyebrow="Teaching Scope"
              title="Assigned course offerings"
              badge={
                offeringsQuery.data ? (
                  <StatusBadge
                    tone="teal"
                    label={`${assignedOfferings.length} assigned`}
                  />
                ) : null
              }
            >
              {offeringsQuery.isPending ? (
                <PanelLoading label="Loading assigned course offerings…" />
              ) : offeringsQuery.isError ? (
                <PanelError
                  error={offeringsQuery.error}
                  onRetry={() => void offeringsQuery.refetch()}
                  label="Assigned offerings unavailable"
                />
              ) : assignedOfferings.length === 0 ? (
                <PanelEmpty
                  title="No courses assigned to you yet"
                  description="Assigned course offerings appear here once an administrator assigns your account to a semester offering."
                />
              ) : (
                <ul className="space-y-3">
                  {assignedOfferings.map((offering) => (
                    <li
                      key={offering.id}
                      className="glass-card-inset flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3.5"
                    >
                      <div>
                        <p className="text-sm font-medium text-white">
                          <span className="font-technical mr-2 text-xs font-semibold text-[var(--accent-amber)]">
                            {offering.courseCode}
                          </span>
                          {offering.courseTitle}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {offering.semesterName} · Section {offering.sectionCode}
                        </p>
                      </div>
                      <StatusBadge
                        tone="neutral"
                        label={`Cap ${offering.capacity}`}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard
              id="teaching-schedule"
              eyebrow="Timetable"
              title="Upcoming teaching sessions"
              badge={
                timetableQuery.data ? (
                  <StatusBadge
                    tone="neutral"
                    label={`${timetableQuery.data.totalElements} sessions`}
                  />
                ) : null
              }
            >
              {timetableQuery.isPending ? (
                <PanelLoading label="Loading teaching schedule…" />
              ) : timetableQuery.isError ? (
                <PanelError
                  error={timetableQuery.error}
                  onRetry={() => void timetableQuery.refetch()}
                  label="Teaching schedule unavailable"
                />
              ) : sessions.length === 0 ? (
                <PanelEmpty
                  title="Your teaching schedule is empty"
                  description="No class sessions are currently scheduled for your assigned courses. Once you or an administrator schedule sessions, they will appear here."
                />
              ) : (
                <ul className="space-y-3">
                  {sessions.map((session) => (
                    <li
                      key={session.id}
                      className="glass-card-inset flex flex-col justify-between gap-2 rounded-xl p-4 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-technical text-xs font-semibold text-[var(--accent-amber)]">
                            {session.courseCode} · {session.sectionCode}
                          </span>
                          <span className="text-sm font-medium text-white">
                            {session.title}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          {session.courseTitle}
                        </p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="font-technical text-xs text-white">
                          {formatTimeRange(session.startsAt, session.endsAt)}
                        </p>
                        <p className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--accent-mist)]">
                          <MapPin aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>
                            {session.resourceName} ({session.resourceCode})
                          </span>
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard
              id="attendance-tasks"
              eyebrow="Session Tasks"
              title="Attendance tasks"
            >
              {timetableQuery.isPending ? (
                <PanelLoading label="Checking session attendance tasks…" />
              ) : timetableQuery.isError ? (
                <PanelError
                  error={timetableQuery.error}
                  onRetry={() => void timetableQuery.refetch()}
                  label="Attendance tasks unavailable"
                />
              ) : sessions.length === 0 ? (
                <PanelEmpty
                  title="No attendance tasks pending"
                  description="Attendance tasks are derived from your scheduled teaching sessions. When sessions exist, you can inspect rosters and record attendance."
                />
              ) : (
                <ul className="space-y-2.5">
                  {sessions.map((session) => (
                    <li
                      key={session.id}
                      className="glass-card-inset flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-white">
                          <span className="font-technical mr-2 text-xs font-semibold text-[var(--accent-amber)]">
                            {session.courseCode}
                          </span>
                          {session.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {formatTimeRange(session.startsAt, session.endsAt)} ·{' '}
                          {session.resourceName}
                        </p>
                      </div>
                      <StatusBadge tone="brass" label="Roster & attendance" />
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>

          <div className="space-y-6 xl:col-span-5">
            <SectionCard
              id="notifications"
              eyebrow="Communication"
              title="Notifications &amp; campus announcements"
              badge={
                unreadCount !== undefined ? (
                  <StatusBadge
                    tone={unreadCount > 0 ? 'brass' : 'teal'}
                    label={`${unreadCount} unread`}
                  />
                ) : null
              }
            >
              <div className="space-y-5">
                <div>
                  <h3 className="font-technical mb-2.5 text-[11px] font-semibold tracking-[0.1em] text-white/70 uppercase">
                    Recent notifications
                  </h3>
                  {notificationsQuery.isPending ? (
                    <PanelLoading label="Loading notifications…" />
                  ) : notificationsQuery.isError ? (
                    <PanelError
                      error={notificationsQuery.error}
                      onRetry={() => void notificationsQuery.refetch()}
                      label="Notifications unavailable"
                    />
                  ) : notificationsQuery.data.content.length === 0 ? (
                    <PanelEmpty
                      title="No notifications yet"
                      description="Schedule alerts and university notices addressed to your account will appear here."
                    />
                  ) : (
                    <ul className="space-y-2.5">
                      {notificationsQuery.data.content.map((notification) => {
                        const isUnread = notification.readAt === null;
                        return (
                          <li
                            key={notification.id}
                            className={`glass-card-inset rounded-xl p-3.5 ${
                              isUnread ? 'border-white/25' : 'opacity-80'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <StatusBadge
                                    tone={isUnread ? 'brass' : 'neutral'}
                                    label={isUnread ? 'Unread' : 'Read'}
                                  />
                                  <span className="font-technical text-[10px] text-white/55 uppercase">
                                    {notification.category}
                                  </span>
                                </div>
                                <p className="text-sm font-medium text-white">
                                  {notification.title}
                                </p>
                              </div>
                              {isUnread ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    markReadMutation.mutate(notification.id)
                                  }
                                  disabled={markReadMutation.isPending}
                                  className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20 disabled:opacity-55"
                                >
                                  <Check aria-hidden="true" className="h-3 w-3" />
                                  <span>Mark read</span>
                                </button>
                              ) : (
                                <CheckCircle2
                                  aria-hidden="true"
                                  className="h-4 w-4 shrink-0 text-[var(--accent-mist)]"
                                />
                              )}
                            </div>
                            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                              {notification.message}
                            </p>
                            <p className="font-technical mt-2 text-[10px] text-white/45">
                              {formatDateTime(notification.createdAt)}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div>
                  <h3 className="font-technical mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.1em] text-white/70 uppercase">
                    <Megaphone aria-hidden="true" className="h-3.5 w-3.5 text-[var(--accent-mist)]" />
                    <span>Campus announcements</span>
                  </h3>
                  {announcementsQuery.isPending ? (
                    <PanelLoading label="Loading announcements…" />
                  ) : announcementsQuery.isError ? (
                    <PanelError
                      error={announcementsQuery.error}
                      onRetry={() => void announcementsQuery.refetch()}
                      label="Announcements unavailable"
                    />
                  ) : announcementsQuery.data.content.length === 0 ? (
                    <PanelEmpty
                      title="No announcements published"
                      description="Official campus notices addressed to professors will appear here."
                    />
                  ) : (
                    <ul className="space-y-2.5">
                      {announcementsQuery.data.content.map((announcement) => (
                        <li
                          key={announcement.id}
                          className="glass-card-inset rounded-xl p-3.5"
                        >
                          <p className="text-sm font-medium text-white">
                            {announcement.title}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                            {announcement.body}
                          </p>
                          <p className="font-technical mt-2 text-[10px] text-white/45">
                            Published {formatDateTime(announcement.publishedAt)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </SectionCard>

            <SectionCard
              id="reservations"
              eyebrow="Facilities"
              title="Your resource reservations"
            >
              {reservationsQuery.isPending ? (
                <PanelLoading label="Loading reservations…" />
              ) : reservationsQuery.isError ? (
                <PanelError
                  error={reservationsQuery.error}
                  onRetry={() => void reservationsQuery.refetch()}
                  label="Reservations unavailable"
                />
              ) : reservationsQuery.data.content.length === 0 ? (
                <PanelEmpty
                  title="No resource reservations"
                  description="Your room, lab, and equipment reservation requests appear here with their approval status."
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
                          {reservation.resourceName}{' '}
                          <span className="font-technical text-xs text-white/60">
                            ({reservation.resourceCode})
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {formatTimeRange(
                            reservation.startsAt,
                            reservation.endsAt,
                          )}
                        </p>
                      </div>
                      <StatusBadge
                        tone={reservationTone(reservation.status)}
                        label={reservation.status}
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
