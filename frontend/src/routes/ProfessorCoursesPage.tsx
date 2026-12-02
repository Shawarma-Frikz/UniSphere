import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  LayoutDashboard,
  RefreshCw,
  Users,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { StatusBadge } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchProfessorTimetable,
  fetchPublicOfferingsBatch,
  professorQueryKeys,
} from '../lib/professorApi';
import type { SessionResponse } from '../types/api';

const PROFESSOR_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.professor, icon: LayoutDashboard },
  {
    label: 'Assigned Courses',
    href: ROUTES.professorCourses,
    icon: BookOpen,
    active: true,
  },
  { label: 'Course Roster', href: ROUTES.professorRoster, icon: Users },
  { label: 'Attendance', href: ROUTES.professorAttendance, icon: ClipboardCheck },
  { label: 'Notifications', href: ROUTES.notifications, icon: Bell },
];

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

export function ProfessorCoursesPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const isProfessor = Boolean(isAuthenticated && user?.roles.includes('PROFESSOR'));

  const offeringsQuery = useQuery({
    queryKey: professorQueryKeys.offerings(0, 100),
    queryFn: ({ signal }) => fetchPublicOfferingsBatch(0, 100, signal),
    enabled: isProfessor,
  });

  const timetableQuery = useQuery({
    queryKey: professorQueryKeys.timetable(0, 100),
    queryFn: ({ signal }) => fetchProfessorTimetable(0, 100, signal),
    enabled: isProfessor,
  });

  const assignedOfferings = useMemo(() => {
    if (!offeringsQuery.data || !user) return [];
    return offeringsQuery.data.content.filter(
      (offering) => !offering.archivedAt && offering.professorIds.includes(user.id),
    );
  }, [offeringsQuery.data, user]);

  const sessionsByOffering = useMemo(() => {
    const map = new Map<string, SessionResponse[]>();
    for (const session of timetableQuery.data?.content ?? []) {
      const list = map.get(session.offeringId) ?? [];
      list.push(session);
      map.set(session.offeringId, list);
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
      );
    }
    return map;
  }, [timetableQuery.data]);

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="PROFESSOR WORKSPACE"
        title="Restoring your session"
        description="Verifying your teaching assignment permissions."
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

  if (!user.roles.includes('PROFESSOR')) {
    return <Navigate to={ROUTES.unauthorized} replace />;
  }

  return (
    <AppShell
      roleLabel="PROFESSOR"
      eyebrow="TEACHING ASSIGNMENTS"
      title="Assigned courses"
      navItems={PROFESSOR_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                ASSIGNED TEACHING LOAD
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Courses assigned to {user.displayName}
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Showing only course sections where your account is actively assigned,
                paired with scheduled teaching tasks.
              </p>
            </div>
            <StatusBadge
              tone="neutral"
              label={`${assignedOfferings.length} assigned`}
            />
          </div>
        </section>

        {offeringsQuery.isLoading ? (
          <div className="glass-panel space-y-3 rounded-2xl p-6" aria-busy="true">
            <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-white/5" />
            <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-white/5" />
          </div>
        ) : offeringsQuery.isError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#f0836d]/35 bg-[#361613]/70 p-5 text-xs text-[#ffd7ce]"
          >
            <p>{normalizeApiError(offeringsQuery.error).message}</p>
            <button
              type="button"
              onClick={() => offeringsQuery.refetch()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : assignedOfferings.length === 0 ? (
          <section className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            <p className="font-medium text-white">
              No courses are currently assigned to your account.
            </p>
            <p className="mt-1.5 text-xs">
              Academic administrators assign professors to semester offerings before
              rosters and class sessions become available.
            </p>
          </section>
        ) : (
          <ul className="space-y-4">
            {assignedOfferings.map((offering) => {
              const sessions = sessionsByOffering.get(offering.id) ?? [];
              const nextSession = sessions[0];
              return (
                <li
                  key={offering.id}
                  className="glass-panel rounded-2xl p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="font-technical text-[11px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                        {offering.courseCode} · Section {offering.sectionCode} ·{' '}
                        {offering.semesterName}
                      </p>
                      <h2 className="font-display mt-1 text-xl font-medium text-white">
                        {offering.courseTitle}
                      </h2>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        Section capacity: {offering.capacity} seats ·{' '}
                        {sessions.length} scheduled session
                        {sessions.length === 1 ? '' : 's'}
                      </p>
                    </div>

                    {nextSession ? (
                      <ActionLink
                        to={`${ROUTES.professorRoster}?sessionId=${nextSession.id}`}
                        variant="secondary"
                      >
                        <Users className="h-4 w-4" aria-hidden="true" />
                        View roster
                      </ActionLink>
                    ) : null}
                  </div>

                  <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3.5 text-xs">
                    <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Next teaching task
                    </p>
                    {timetableQuery.isLoading ? (
                      <p className="mt-1 text-[var(--text-secondary)]">
                        Loading teaching schedule…
                      </p>
                    ) : nextSession ? (
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                        <p className="flex items-center gap-2 text-white">
                          <CalendarClock
                            className="h-3.5 w-3.5 text-[var(--accent-mist)]"
                            aria-hidden="true"
                          />
                          <span>
                            {nextSession.title} ·{' '}
                            {formatTimeRange(
                              nextSession.startsAt,
                              nextSession.endsAt,
                            )}{' '}
                            · {nextSession.resourceCode} ({nextSession.resourceName})
                          </span>
                        </p>
                        <StatusBadge tone="teal" label="Roster & attendance ready" />
                      </div>
                    ) : (
                      <p className="mt-1 text-[var(--text-secondary)]">
                        No class session scheduled for this section yet.
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
