import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Compass,
  LayoutDashboard,
  MapPin,
  Megaphone,
  MessageSquareWarning,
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
  fetchAnnouncements,
  fetchEligibleOfferings,
  fetchMyAttendance,
  fetchMyComplaints,
  fetchMyEnrollments,
  fetchMyNotifications,
  fetchMyReservations,
  fetchMyTimetable,
  fetchUnreadNotificationCount,
  markNotificationRead,
  studentQueryKeys,
} from '../lib/studentApi';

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

function attendanceTone(status: string): StatusTone {
  switch (status) {
    case 'PRESENT':
      return 'teal';
    case 'LATE':
    case 'EXCUSED':
      return 'brass';
    case 'ABSENT':
      return 'clay';
    default:
      return 'neutral';
  }
}

function workflowTone(status: string): StatusTone {
  switch (status) {
    case 'APPROVED':
    case 'RESOLVED':
    case 'COMPLETED':
    case 'ENROLLED':
      return 'teal';
    case 'PENDING':
    case 'IN_PROGRESS':
    case 'WAITING_FOR_STUDENT':
      return 'brass';
    case 'REJECTED':
    case 'OPEN':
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

export function StudentOverviewPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();
  const isStudent = Boolean(isAuthenticated && user?.roles.includes('STUDENT'));

  const eligibleQuery = useQuery({
    queryKey: studentQueryKeys.eligibleOfferings(0, 5),
    queryFn: ({ signal }) => fetchEligibleOfferings(0, 5, signal),
    enabled: isStudent,
  });

  const enrollmentsQuery = useQuery({
    queryKey: studentQueryKeys.enrollments(0, 5),
    queryFn: ({ signal }) => fetchMyEnrollments(0, 5, signal),
    enabled: isStudent,
  });

  const timetableQuery = useQuery({
    queryKey: studentQueryKeys.timetable(0, 5),
    queryFn: ({ signal }) => fetchMyTimetable(0, 5, signal),
    enabled: isStudent,
  });

  const attendanceQuery = useQuery({
    queryKey: studentQueryKeys.attendance(0, 5),
    queryFn: ({ signal }) => fetchMyAttendance(0, 5, signal),
    enabled: isStudent,
  });

  const reservationsQuery = useQuery({
    queryKey: studentQueryKeys.reservations(0, 5),
    queryFn: ({ signal }) => fetchMyReservations(0, 5, signal),
    enabled: isStudent,
  });

  const complaintsQuery = useQuery({
    queryKey: studentQueryKeys.complaints(0, 5),
    queryFn: ({ signal }) => fetchMyComplaints(0, 5, signal),
    enabled: isStudent,
  });

  const notificationsQuery = useQuery({
    queryKey: studentQueryKeys.notifications(0, 5),
    queryFn: ({ signal }) => fetchMyNotifications(0, 5, signal),
    enabled: isStudent,
  });

  const unreadCountQuery = useQuery({
    queryKey: studentQueryKeys.unreadCount,
    queryFn: ({ signal }) => fetchUnreadNotificationCount(signal),
    enabled: isStudent,
  });

  const announcementsQuery = useQuery({
    queryKey: studentQueryKeys.announcements(0, 4),
    queryFn: ({ signal }) => fetchAnnouncements(0, 4, signal),
    enabled: isStudent,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: studentQueryKeys.notifications(0, 5),
      });
      void queryClient.invalidateQueries({
        queryKey: studentQueryKeys.unreadCount,
      });
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="Student Workspace"
        title="Restoring your session."
        description="Verifying your session cookie before loading your academic overview."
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
        title="Sign in to view your student overview."
        description="Your student dashboard displays personal enrollments, timetable sessions, attendance, reservations, complaints, and notifications."
      >
        <div className="space-y-5">
          <StatusBadge
            tone="brass"
            label="Sign in required"
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
          />
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            You are not currently signed in. Sign in with your verified student
            account to load your personal workspace.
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

  if (!isStudent) {
    return (
      <AuthLayout
        eyebrow="403 / Forbidden"
        title="Student role required."
        description="This workspace is restricted to accounts holding the STUDENT role."
      >
        <div className="space-y-5">
          <StatusBadge
            tone="clay"
            label="Access denied"
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
          />
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            You are signed in as <strong className="text-white">{user.displayName}</strong>{' '}
            ({user.roles.join(', ')}), which does not include student access.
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

  const unreadCount = unreadCountQuery.data?.count;
  const openComplaintsCount =
    complaintsQuery.data?.content.filter((c) => c.status !== 'CLOSED').length;
  const activeReservationsCount =
    reservationsQuery.data?.content.filter(
      (r) => r.status === 'PENDING' || r.status === 'APPROVED',
    ).length;

  const navItems: WorkspaceNavItem[] = [
    {
      label: 'Overview',
      href: '#overview-summary',
      icon: LayoutDashboard,
      active: true,
    },
    {
      label: 'Enrollment',
      href: '#enrollment',
      icon: BookOpen,
      badge: eligibleQuery.data?.totalElements,
    },
    {
      label: 'Timetable',
      href: '#timetable',
      icon: CalendarClock,
      badge: timetableQuery.data?.totalElements,
    },
    {
      label: 'Attendance',
      href: '#attendance',
      icon: ClipboardList,
    },
    {
      label: 'Requests & Rooms',
      href: '#requests',
      icon: MessageSquareWarning,
    },
    {
      label: 'Notifications',
      href: '#notifications',
      icon: Bell,
      badge: unreadCount,
    },
    {
      label: 'Course catalogue',
      href: ROUTES.catalogue,
      icon: Compass,
    },
    {
      label: 'Enroll workflow',
      href: ROUTES.enroll,
      icon: BookOpen,
    },
    {
      label: 'My enrollments',
      href: ROUTES.enrollments,
      icon: CalendarClock,
    },
    {
      label: 'Full timetable',
      href: ROUTES.studentTimetable,
      icon: CalendarClock,
    },
    {
      label: 'Attendance history',
      href: ROUTES.studentAttendance,
      icon: ClipboardList,
    },
    {
      label: 'Grades',
      href: ROUTES.studentGrades,
      icon: BookOpen,
    },
    {
      label: 'Reservations',
      href: ROUTES.studentReservations,
      icon: MapPin,
    },
    {
      label: 'Complaints',
      href: ROUTES.studentComplaints,
      icon: MessageSquareWarning,
    },
  ];

  const nextActions: Array<{
    id: string;
    label: string;
    detail: string;
    href: string;
    tone: StatusTone;
  }> = [];

  if ((eligibleQuery.data?.totalElements ?? 0) > 0) {
    nextActions.push({
      id: 'eligible',
      label: `${eligibleQuery.data!.totalElements} eligible course offering(s) open`,
      detail: 'Registration window is active for courses matching your prerequisites.',
      href: '#enrollment',
      tone: 'teal',
    });
  }
  if ((unreadCount ?? 0) > 0) {
    nextActions.push({
      id: 'unread',
      label: `${unreadCount} unread notification(s)`,
      detail: 'Review enrollment confirmations, complaint updates, or notices.',
      href: '#notifications',
      tone: 'brass',
    });
  }
  if ((timetableQuery.data?.content.length ?? 0) > 0) {
    const first = timetableQuery.data!.content[0];
    nextActions.push({
      id: 'next-session',
      label: `Next session: ${first.courseCode} (${first.sectionCode})`,
      detail: `${formatTimeRange(first.startsAt, first.endsAt)} · ${first.resourceName}`,
      href: '#timetable',
      tone: 'neutral',
    });
  }
  if ((openComplaintsCount ?? 0) > 0 || (activeReservationsCount ?? 0) > 0) {
    nextActions.push({
      id: 'requests',
      label: 'Active campus requests',
      detail: `${openComplaintsCount ?? 0} open complaint(s) · ${activeReservationsCount ?? 0} active reservation(s)`,
      href: '#requests',
      tone: 'neutral',
    });
  }

  function refreshAll() {
    void eligibleQuery.refetch();
    void enrollmentsQuery.refetch();
    void timetableQuery.refetch();
    void attendanceQuery.refetch();
    void reservationsQuery.refetch();
    void complaintsQuery.refetch();
    void notificationsQuery.refetch();
    void unreadCountQuery.refetch();
    void announcementsQuery.refetch();
  }

  return (
    <AppShell
      roleLabel="Student Portal"
      eyebrow="Student / Overview"
      title={`Welcome, ${user.displayName}`}
      subtitle="Live academic status across enrollment, timetable, attendance, requests, and notices."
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
        <section id="overview-summary" aria-label="Live summary counts">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="glass-panel rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Enrolled courses
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {enrollmentsQuery.isPending
                  ? '…'
                  : enrollmentsQuery.isError
                    ? '—'
                    : enrollmentsQuery.data.totalElements}
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Eligible offerings
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {eligibleQuery.isPending
                  ? '…'
                  : eligibleQuery.isError
                    ? '—'
                    : eligibleQuery.data.totalElements}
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

        <section
          aria-labelledby="next-actions-heading"
          className="glass-panel rounded-2xl p-5 sm:p-6"
        >
          <div className="mb-4 flex items-center gap-2">
            <Compass aria-hidden="true" className="h-4 w-4 text-[var(--accent-amber)]" />
            <h2
              id="next-actions-heading"
              className="font-technical text-[11px] font-semibold tracking-[0.12em] text-white/80 uppercase"
            >
              Recommended Next Actions
            </h2>
          </div>

          {nextActions.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {nextActions.map((action) => (
                <a
                  key={action.id}
                  href={action.href}
                  className="glass-card-inset flex flex-col justify-between gap-2 rounded-xl p-4 transition-colors hover:border-white/30"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">
                      {action.label}
                    </span>
                    <StatusBadge tone={action.tone} label="Open" />
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {action.detail}
                  </p>
                </a>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">
              No urgent actions right now. Once registration windows open or class
              sessions and notifications arrive, your next steps will appear here.
            </p>
          )}
        </section>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-7">
            <SectionCard
              id="timetable"
              eyebrow="Schedule"
              title="Upcoming timetable sessions"
              badge={
                timetableQuery.data ? (
                  <StatusBadge
                    tone="neutral"
                    label={`${timetableQuery.data.totalElements} total`}
                  />
                ) : null
              }
            >
              {timetableQuery.isPending ? (
                <PanelLoading label="Loading timetable sessions…" />
              ) : timetableQuery.isError ? (
                <PanelError
                  error={timetableQuery.error}
                  onRetry={() => void timetableQuery.refetch()}
                  label="Timetable unavailable"
                />
              ) : timetableQuery.data.content.length === 0 ? (
                <PanelEmpty
                  title="No class sessions scheduled yet"
                  description="Your timetable populates automatically from your enrolled course offerings once sessions are scheduled."
                />
              ) : (
                <ul className="space-y-3">
                  {timetableQuery.data.content.map((session) => (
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
              id="enrollment"
              eyebrow="Academics"
              title="Eligible offerings &amp; current enrollments"
              badge={
                enrollmentsQuery.data ? (
                  <StatusBadge
                    tone="teal"
                    label={`${enrollmentsQuery.data.totalElements} enrolled`}
                  />
                ) : null
              }
            >
              <div className="space-y-5">
                <div>
                  <h3 className="font-technical mb-2.5 text-[11px] font-semibold tracking-[0.1em] text-white/70 uppercase">
                    Eligible for enrollment
                  </h3>
                  {eligibleQuery.isPending ? (
                    <PanelLoading label="Checking eligible offerings…" />
                  ) : eligibleQuery.isError ? (
                    <PanelError
                      error={eligibleQuery.error}
                      onRetry={() => void eligibleQuery.refetch()}
                      label="Eligible offerings unavailable"
                    />
                  ) : eligibleQuery.data.content.length === 0 ? (
                    <PanelEmpty
                      title="No eligible offerings available right now"
                      description="Eligible offerings appear when a semester registration window is open and you have remaining credits and completed prerequisites."
                    />
                  ) : (
                    <div className="glass-card-inset overflow-x-auto rounded-xl">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/10 bg-white/5 text-white/60">
                            <th className="font-technical px-3.5 py-2.5 uppercase">
                              Course
                            </th>
                            <th className="font-technical px-3.5 py-2.5 uppercase">
                              Semester
                            </th>
                            <th className="font-technical px-3.5 py-2.5 text-right uppercase">
                              Credits
                            </th>
                            <th className="font-technical px-3.5 py-2.5 text-right uppercase">
                              Seats
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {eligibleQuery.data.content.map((item) => (
                            <tr
                              key={item.id}
                              className="border-b border-white/8 last:border-b-0"
                            >
                              <td className="px-3.5 py-2.5">
                                <span className="font-technical font-semibold text-[var(--accent-amber)]">
                                  {item.courseCode}
                                </span>{' '}
                                <span className="text-white">{item.courseTitle}</span>
                                <span className="ml-1.5 text-white/55">
                                  ({item.sectionCode})
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 text-[var(--text-secondary)]">
                                {item.semesterName}
                              </td>
                              <td className="font-technical px-3.5 py-2.5 text-right text-white">
                                {item.credits}
                              </td>
                              <td className="font-technical px-3.5 py-2.5 text-right text-[var(--accent-mist)]">
                                {item.seatsTaken}/{item.capacity}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="font-technical mb-2.5 text-[11px] font-semibold tracking-[0.1em] text-white/70 uppercase">
                    Your enrollments
                  </h3>
                  {enrollmentsQuery.isPending ? (
                    <PanelLoading label="Loading your enrollments…" />
                  ) : enrollmentsQuery.isError ? (
                    <PanelError
                      error={enrollmentsQuery.error}
                      onRetry={() => void enrollmentsQuery.refetch()}
                      label="Enrollments unavailable"
                    />
                  ) : enrollmentsQuery.data.content.length === 0 ? (
                    <PanelEmpty
                      title="No course enrollments yet"
                      description="Once you enroll in an eligible course offering, your confirmed courses and credit totals will appear here."
                    />
                  ) : (
                    <ul className="space-y-2.5">
                      {enrollmentsQuery.data.content.map((enrollment) => (
                        <li
                          key={enrollment.id}
                          className="glass-card-inset flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
                        >
                          <div>
                            <p className="text-sm font-medium text-white">
                              <span className="font-technical mr-2 text-xs font-semibold text-[var(--accent-amber)]">
                                {enrollment.courseCode}
                              </span>
                              {enrollment.courseTitle}
                            </p>
                            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                              {enrollment.semesterName} · Section{' '}
                              {enrollment.sectionCode} · {enrollment.credits} credits
                            </p>
                          </div>
                          <StatusBadge
                            tone={workflowTone(enrollment.status)}
                            label={enrollment.status}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </SectionCard>

            <SectionCard
              id="attendance"
              eyebrow="Presence"
              title="Recent attendance"
            >
              {attendanceQuery.isPending ? (
                <PanelLoading label="Loading attendance history…" />
              ) : attendanceQuery.isError ? (
                <PanelError
                  error={attendanceQuery.error}
                  onRetry={() => void attendanceQuery.refetch()}
                  label="Attendance unavailable"
                />
              ) : attendanceQuery.data.content.length === 0 ? (
                <PanelEmpty
                  title="No attendance records yet"
                  description="Attendance entries recorded by your professors for scheduled sessions will appear here."
                />
              ) : (
                <ul className="space-y-2.5">
                  {attendanceQuery.data.content.map((record) => (
                    <li
                      key={record.id}
                      className="glass-card-inset flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-white">
                          <span className="font-technical mr-2 text-xs font-semibold text-[var(--accent-amber)]">
                            {record.courseCode}
                          </span>
                          {record.courseTitle}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {formatTimeRange(record.startsAt, record.endsAt)}
                          {record.note ? ` · ${record.note}` : ''}
                        </p>
                      </div>
                      <StatusBadge
                        tone={attendanceTone(record.status)}
                        label={record.status}
                      />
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
              title="Notifications &amp; announcements"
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
                      description="Enrollment receipts, complaint updates, and campus notices addressed to you will show up here."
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
                      description="Official notices addressed to students will appear here."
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
              id="requests"
              eyebrow="Campus Services"
              title="Complaints &amp; room reservations"
            >
              <div className="space-y-5">
                <div>
                  <h3 className="font-technical mb-2.5 text-[11px] font-semibold tracking-[0.1em] text-white/70 uppercase">
                    Your complaints
                  </h3>
                  {complaintsQuery.isPending ? (
                    <PanelLoading label="Loading complaints…" />
                  ) : complaintsQuery.isError ? (
                    <PanelError
                      error={complaintsQuery.error}
                      onRetry={() => void complaintsQuery.refetch()}
                      label="Complaints unavailable"
                    />
                  ) : complaintsQuery.data.content.length === 0 ? (
                    <PanelEmpty
                      title="No complaints submitted"
                      description="If you report an academic, facility, or technical issue, its ticket status and updates will appear here."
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
                            tone={workflowTone(complaint.status)}
                            label={complaint.status.replace(/_/g, ' ')}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h3 className="font-technical mb-2.5 text-[11px] font-semibold tracking-[0.1em] text-white/70 uppercase">
                    Your resource reservations
                  </h3>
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
                      description="Pending, approved, or past room, lab, and equipment reservation requests appear here."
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
                            tone={workflowTone(reservation.status)}
                            label={reservation.status}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </SectionCard>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
