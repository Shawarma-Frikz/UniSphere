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
  RefreshCw,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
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
  fetchMyAttendance,
  fetchMyEnrollments,
  studentQueryKeys,
} from '../lib/studentApi';

type AttendanceViewMode = 'table' | 'cards';

const PAGE_SIZE = 20;

const STUDENT_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.student, icon: LayoutDashboard },
  { label: 'Course catalogue', href: ROUTES.catalogue, icon: Compass },
  { label: 'Enroll', href: ROUTES.enroll, icon: BookOpen },
  { label: 'My courses', href: ROUTES.enrollments, icon: CalendarClock },
  { label: 'Timetable', href: ROUTES.studentTimetable, icon: CalendarClock },
  { label: 'Attendance', href: ROUTES.studentAttendance, icon: ClipboardList, active: true },
  { label: 'Notifications', href: ROUTES.notifications, icon: Bell },
];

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

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function StudentAttendancePage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const isStudent = Boolean(isAuthenticated && user?.roles.includes('STUDENT'));

  const [courseFilter, setCourseFilter] = useState('ALL');
  const [termFilter, setTermFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState<AttendanceViewMode>('table');
  const [page, setPage] = useState(0);

  const attendanceQuery = useQuery({
    queryKey: studentQueryKeys.attendance(page, PAGE_SIZE),
    queryFn: ({ signal }) => fetchMyAttendance(page, PAGE_SIZE, signal),
    enabled: isStudent,
  });

  const enrollmentsQuery = useQuery({
    queryKey: studentQueryKeys.enrollments(0, 100),
    queryFn: ({ signal }) => fetchMyEnrollments(0, 100, signal),
    enabled: isStudent,
  });

  const termByCourseSection = useMemo(() => {
    const map = new Map<string, string>();
    for (const enrollment of enrollmentsQuery.data?.content ?? []) {
      map.set(
        `${enrollment.courseCode}::${enrollment.sectionCode}`,
        enrollment.semesterName,
      );
    }
    return map;
  }, [enrollmentsQuery.data]);

  const records = useMemo(() => {
    const raw = attendanceQuery.data?.content ?? [];
    return raw.map((item) => ({
      ...item,
      termName:
        termByCourseSection.get(`${item.courseCode}::${item.sectionCode}`) ??
        'Term unavailable',
    }));
  }, [attendanceQuery.data, termByCourseSection]);

  const availableCourses = useMemo(
    () =>
      Array.from(
        new Set(records.map((r) => `${r.courseCode} — ${r.courseTitle}`)),
      ).sort(),
    [records],
  );

  const availableTerms = useMemo(
    () => Array.from(new Set(records.map((r) => r.termName))).sort(),
    [records],
  );

  const filteredRecords = useMemo(
    () =>
      records.filter((r) => {
        const courseLabel = `${r.courseCode} — ${r.courseTitle}`;
        if (courseFilter !== 'ALL' && courseLabel !== courseFilter) return false;
        if (termFilter !== 'ALL' && r.termName !== termFilter) return false;
        return true;
      }),
    [records, courseFilter, termFilter],
  );

  const summary = useMemo(() => {
    let present = 0;
    let late = 0;
    let excused = 0;
    let absent = 0;
    for (const item of filteredRecords) {
      if (item.status === 'PRESENT') present += 1;
      else if (item.status === 'LATE') late += 1;
      else if (item.status === 'EXCUSED') excused += 1;
      else if (item.status === 'ABSENT') absent += 1;
    }
    return {
      total: filteredRecords.length,
      present,
      late,
      excused,
      absent,
    };
  }, [filteredRecords]);

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="STUDENT WORKSPACE"
        title="Restoring your session"
        description="Verifying your student attendance access."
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

  const totalPages = attendanceQuery.data?.totalPages ?? 0;
  const totalElements = attendanceQuery.data?.totalElements ?? 0;

  return (
    <AppShell
      roleLabel="STUDENT"
      eyebrow="PERSONAL ATTENDANCE RECORD"
      title="My attendance"
      navItems={STUDENT_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                SESSION ATTENDANCE HISTORY
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Attendance by course and term
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Showing only your own recorded attendance sessions across enrolled
                courses.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="neutral" label={`${totalElements} total records`} />
              <div
                role="tablist"
                aria-label="Attendance display mode"
                className="inline-flex rounded-xl border border-white/15 bg-black/25 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'table'}
                  onClick={() => setViewMode('table')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    viewMode === 'table'
                      ? 'bg-white text-[#0b141a]'
                      : 'text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  Table view
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'cards'}
                  onClick={() => setViewMode('cards')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    viewMode === 'cards'
                      ? 'bg-white text-[#0b141a]'
                      : 'text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  Card list
                </button>
              </div>
            </div>
          </div>

          {records.length > 0 ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label>
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Course (loaded records)
                </span>
                <select
                  aria-label="Filter attendance by course"
                  value={courseFilter}
                  onChange={(event) => setCourseFilter(event.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white focus:border-white/35 focus:outline-none"
                >
                  <option value="ALL">All courses</option>
                  {availableCourses.map((course) => (
                    <option key={course} value={course}>
                      {course}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Term (loaded records)
                </span>
                <select
                  aria-label="Filter attendance by term"
                  value={termFilter}
                  onChange={(event) => setTermFilter(event.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white focus:border-white/35 focus:outline-none"
                >
                  <option value="ALL">All terms</option>
                  {availableTerms.map((term) => (
                    <option key={term} value={term}>
                      {term}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
        </section>

        {records.length > 0 ? (
          <section
            aria-label="Attendance textual summary"
            className="glass-panel rounded-2xl p-5"
          >
            <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
              TEXTUAL SUMMARY
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-white">
              Across {summary.total} matching session record
              {summary.total === 1 ? '' : 's'}: {summary.present} Present,{' '}
              {summary.late} Late, {summary.excused} Excused, and {summary.absent}{' '}
              Absent.
            </p>
          </section>
        ) : null}

        {attendanceQuery.isLoading ? (
          <div className="glass-panel space-y-3 rounded-2xl p-6" aria-busy="true">
            <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-white/5" />
            <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-white/5" />
          </div>
        ) : attendanceQuery.isError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#f0836d]/35 bg-[#361613]/70 p-5 text-xs text-[#ffd7ce]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge tone="clay" label="Unable to load attendance" />
              {normalizeApiError(attendanceQuery.error).requestId ? (
                <span className="font-technical text-[10px] text-white/65">
                  REQ / {normalizeApiError(attendanceQuery.error).requestId}
                </span>
              ) : null}
            </div>
            <p className="mt-2">{normalizeApiError(attendanceQuery.error).message}</p>
            <button
              type="button"
              onClick={() => attendanceQuery.refetch()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : records.length === 0 ? (
          <section className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            <p className="font-medium text-white">
              No attendance records have been recorded for you yet.
            </p>
            <p className="mt-1.5 text-xs">
              Once instructors record attendance for your scheduled sessions, your
              history will appear here.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <ActionLink to={ROUTES.studentTimetable} variant="secondary">
                View timetable
              </ActionLink>
              <ActionLink to={ROUTES.enrollments} variant="ghost">
                My courses
              </ActionLink>
            </div>
          </section>
        ) : filteredRecords.length === 0 ? (
          <section className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            <p className="font-medium text-white">
              No attendance records match the selected course or term filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setCourseFilter('ALL');
                setTermFilter('ALL');
              }}
              className="mt-3 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-white"
            >
              Reset filters
            </button>
          </section>
        ) : viewMode === 'table' ? (
          <section
            aria-label="Attendance records table"
            className="glass-panel overflow-x-auto rounded-2xl p-5"
          >
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/15 font-technical text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  <th scope="col" className="py-2.5 pr-3">
                    Course &amp; Section
                  </th>
                  <th scope="col" className="py-2.5 pr-3">
                    Term
                  </th>
                  <th scope="col" className="py-2.5 pr-3">
                    Session time
                  </th>
                  <th scope="col" className="py-2.5 pr-3">
                    Status
                  </th>
                  <th scope="col" className="py-2.5 pr-3">
                    Note
                  </th>
                  <th scope="col" className="py-2.5">
                    Recorded
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-white/90">
                {filteredRecords.map((record) => (
                  <tr key={record.id}>
                    <td className="py-3 pr-3">
                      <span className="font-medium text-white">
                        {record.courseCode}
                      </span>{' '}
                      · Sec {record.sectionCode} ({record.courseTitle})
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">{record.termName}</td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      {formatDateTime(record.startsAt)}
                    </td>
                    <td className="py-3 pr-3">
                      <StatusBadge
                        tone={attendanceTone(record.status)}
                        label={record.status}
                      />
                    </td>
                    <td className="py-3 pr-3 text-[var(--text-secondary)]">
                      {record.note ?? '—'}
                    </td>
                    <td className="py-3 whitespace-nowrap text-[var(--text-secondary)]">
                      {formatDateTime(record.recordedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : (
          <ul className="space-y-2.5">
            {filteredRecords.map((record) => (
              <li
                key={record.id}
                className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
              >
                <div>
                  <p className="font-technical text-[11px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                    {record.courseCode} · Section {record.sectionCode} ·{' '}
                    {record.termName}
                  </p>
                  <h2 className="mt-1 text-sm font-semibold text-white">
                    {record.courseTitle}
                  </h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Session: {formatDateTime(record.startsAt)} · Recorded:{' '}
                    {formatDateTime(record.recordedAt)}
                  </p>
                  {record.note ? (
                    <p className="mt-1 text-xs text-white/80">Note: {record.note}</p>
                  ) : null}
                </div>
                <StatusBadge
                  tone={attendanceTone(record.status)}
                  label={record.status}
                />
              </li>
            ))}
          </ul>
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
