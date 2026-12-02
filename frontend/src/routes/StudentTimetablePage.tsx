import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Compass,
  LayoutDashboard,
  MapPin,
  RefreshCw,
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
import { fetchMyTimetable, studentQueryKeys } from '../lib/studentApi';
import type { SessionResponse } from '../types/api';

type TimetableViewMode = 'schedule' | 'list';

const PAGE_SIZE = 20;

const STUDENT_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.student, icon: LayoutDashboard },
  { label: 'Course catalogue', href: ROUTES.catalogue, icon: Compass },
  { label: 'Enroll', href: ROUTES.enroll, icon: BookOpen },
  { label: 'My courses', href: ROUTES.enrollments, icon: CalendarClock },
  { label: 'Timetable', href: ROUTES.studentTimetable, icon: CalendarClock, active: true },
  { label: 'Attendance', href: ROUTES.studentAttendance, icon: ClipboardList },
  { label: 'Notifications', href: ROUTES.notifications, icon: Bell },
];

function formatDateHeading(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

function formatTimeRange(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startsAt} – ${endsAt}`;
  }
  const timeFmt = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${timeFmt.format(start)} – ${timeFmt.format(end)}`;
}

function toDayKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function StudentTimetablePage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const isStudent = Boolean(isAuthenticated && user?.roles.includes('STUDENT'));

  const [viewMode, setViewMode] = useState<TimetableViewMode>('schedule');
  const [selectedDay, setSelectedDay] = useState<string>('ALL');
  const [page, setPage] = useState(0);

  const timetableQuery = useQuery({
    queryKey: studentQueryKeys.timetable(page, PAGE_SIZE),
    queryFn: ({ signal }) => fetchMyTimetable(page, PAGE_SIZE, signal),
    enabled: isStudent,
  });

  const sessions = timetableQuery.data?.content ?? [];
  const sortedSessions = useMemo(
    () =>
      [...sessions].sort(
        (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
      ),
    [sessions],
  );

  const dayGroups = useMemo(() => {
    const map = new Map<string, { label: string; items: SessionResponse[] }>();
    for (const session of sortedSessions) {
      const key = toDayKey(session.startsAt);
      const existing = map.get(key);
      if (existing) {
        existing.items.push(session);
      } else {
        map.set(key, {
          label: formatDateHeading(session.startsAt),
          items: [session],
        });
      }
    }
    return Array.from(map.entries()).map(([key, value]) => ({
      key,
      ...value,
    }));
  }, [sortedSessions]);

  const visibleGroups =
    selectedDay === 'ALL'
      ? dayGroups
      : dayGroups.filter((group) => group.key === selectedDay);

  const visibleSessions =
    selectedDay === 'ALL'
      ? sortedSessions
      : sortedSessions.filter((s) => toDayKey(s.startsAt) === selectedDay);

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="STUDENT WORKSPACE"
        title="Restoring your session"
        description="Verifying your student timetable access."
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

  if (!user.roles.includes('STUDENT')) {
    return <Navigate to={ROUTES.unauthorized} replace />;
  }

  const totalPages = timetableQuery.data?.totalPages ?? 0;
  const totalElements = timetableQuery.data?.totalElements ?? 0;

  return (
    <AppShell
      roleLabel="STUDENT"
      eyebrow="PERSONAL CLASS SCHEDULE"
      title="My timetable"
      navItems={STUDENT_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                WEEK &amp; DAY SCHEDULE
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Scheduled class sessions
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Review your upcoming classes by day or switch to the accessible table
                view.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="neutral" label={`${totalElements} sessions`} />
              <div
                role="tablist"
                aria-label="Timetable view mode"
                className="inline-flex rounded-xl border border-white/15 bg-black/25 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'schedule'}
                  onClick={() => setViewMode('schedule')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    viewMode === 'schedule'
                      ? 'bg-white text-[#0b141a]'
                      : 'text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  Week / Day view
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'list'}
                  onClick={() => setViewMode('list')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    viewMode === 'list'
                      ? 'bg-white text-[#0b141a]'
                      : 'text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  Accessible list
                </button>
              </div>
            </div>
          </div>

          {dayGroups.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <span className="font-technical text-[10px] tracking-[0.12em] uppercase">
                  Focus day
                </span>
                <select
                  aria-label="Filter timetable by day"
                  value={selectedDay}
                  onChange={(event) => setSelectedDay(event.target.value)}
                  className="rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white focus:border-white/35 focus:outline-none"
                >
                  <option value="ALL">All scheduled days ({dayGroups.length})</option>
                  {dayGroups.map((group) => (
                    <option key={group.key} value={group.key}>
                      {group.label} ({group.items.length})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
        </section>

        {timetableQuery.isLoading ? (
          <div className="glass-panel space-y-3 rounded-2xl p-6" aria-busy="true">
            <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-white/5" />
            <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-white/5" />
          </div>
        ) : timetableQuery.isError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#f0836d]/35 bg-[#361613]/70 p-5 text-xs text-[#ffd7ce]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge tone="clay" label="Unable to load timetable" />
              {normalizeApiError(timetableQuery.error).requestId ? (
                <span className="font-technical text-[10px] text-white/65">
                  REQ / {normalizeApiError(timetableQuery.error).requestId}
                </span>
              ) : null}
            </div>
            <p className="mt-2">{normalizeApiError(timetableQuery.error).message}</p>
            <button
              type="button"
              onClick={() => timetableQuery.refetch()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : sortedSessions.length === 0 ? (
          <section className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            <p className="font-medium text-white">
              No class sessions are scheduled on your timetable yet.
            </p>
            <p className="mt-1.5 text-xs">
              Once you enroll in offerings and instructors schedule sessions, they
              will appear here with room and time details.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <ActionLink to={ROUTES.enroll} variant="primary">
                Enroll in courses
              </ActionLink>
              <ActionLink to={ROUTES.enrollments} variant="secondary">
                My courses
              </ActionLink>
            </div>
          </section>
        ) : viewMode === 'schedule' ? (
          <div className="grid gap-4 md:grid-cols-2">
            {visibleGroups.map((group) => (
              <section
                key={group.key}
                aria-label={group.label}
                className="glass-panel rounded-2xl p-5"
              >
                <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
                  <h2 className="font-display text-base font-medium text-white">
                    {group.label}
                  </h2>
                  <StatusBadge
                    tone="teal"
                    label={`${group.items.length} session${group.items.length === 1 ? '' : 's'}`}
                  />
                </div>
                <ul className="space-y-2.5">
                  {group.items.map((session) => (
                    <li
                      key={session.id}
                      className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-technical text-[11px] tracking-[0.08em] text-[var(--accent-mist)] uppercase">
                          {formatTimeRange(session.startsAt, session.endsAt)}
                        </span>
                        <StatusBadge
                          tone="neutral"
                          label={`${session.courseCode} · Sec ${session.sectionCode}`}
                        />
                      </div>
                      <h3 className="mt-1.5 text-sm font-semibold text-white">
                        {session.courseTitle} — {session.title}
                      </h3>
                      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {session.resourceCode} · {session.resourceName}
                          {session.resourceLocation
                            ? ` (${session.resourceLocation})`
                            : ''}
                        </span>
                      </p>
                      {session.professorId ? (
                        <p className="mt-1 font-technical text-[11px] text-white/55">
                          Instructor ID: {session.professorId}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <section
            aria-label="Accessible timetable list"
            className="glass-panel overflow-x-auto rounded-2xl p-5"
          >
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/15 font-technical text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  <th scope="col" className="py-2.5 pr-3">
                    Date
                  </th>
                  <th scope="col" className="py-2.5 pr-3">
                    Time
                  </th>
                  <th scope="col" className="py-2.5 pr-3">
                    Course &amp; Section
                  </th>
                  <th scope="col" className="py-2.5 pr-3">
                    Session
                  </th>
                  <th scope="col" className="py-2.5 pr-3">
                    Room
                  </th>
                  <th scope="col" className="py-2.5">
                    Instructor
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-white/90">
                {visibleSessions.map((session) => (
                  <tr key={session.id}>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      {formatDateHeading(session.startsAt)}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      {formatTimeRange(session.startsAt, session.endsAt)}
                    </td>
                    <td className="py-3 pr-3">
                      <span className="font-medium text-white">
                        {session.courseCode}
                      </span>{' '}
                      · Sec {session.sectionCode} ({session.courseTitle})
                    </td>
                    <td className="py-3 pr-3">{session.title}</td>
                    <td className="py-3 pr-3">
                      {session.resourceCode} · {session.resourceName}
                      {session.resourceLocation
                        ? ` (${session.resourceLocation})`
                        : ''}
                    </td>
                    <td className="py-3 font-technical text-[11px] text-white/70">
                      {session.professorId || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {totalPages > 1 ? (
          <div className="glass-panel flex items-center justify-between rounded-2xl px-5 py-3">
            <span className="font-technical text-[11px] text-[var(--text-secondary)]">
              Page {page + 1} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs text-white disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs text-white disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
