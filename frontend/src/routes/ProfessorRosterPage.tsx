import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  ClipboardCheck,
  LayoutDashboard,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { Navigate, useSearchParams } from 'react-router-dom';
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
  fetchSessionRoster,
  professorQueryKeys,
} from '../lib/professorApi';

const PROFESSOR_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.professor, icon: LayoutDashboard },
  { label: 'Assigned Courses', href: ROUTES.professorCourses, icon: BookOpen },
  {
    label: 'Course Roster',
    href: ROUTES.professorRoster,
    icon: Users,
    active: true,
  },
  { label: 'Attendance', href: ROUTES.professorAttendance, icon: ClipboardCheck },
  { label: 'Notifications', href: ROUTES.notifications, icon: Bell },
];

export function ProfessorRosterPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const [searchParams] = useSearchParams();
  const initialSessionId = searchParams.get('sessionId')?.trim() ?? '';
  const isProfessor = Boolean(isAuthenticated && user?.roles.includes('PROFESSOR'));

  const [selectedSessionId, setSelectedSessionId] = useState(initialSessionId);

  useEffect(() => {
    if (initialSessionId) {
      setSelectedSessionId(initialSessionId);
    }
  }, [initialSessionId]);

  const timetableQuery = useQuery({
    queryKey: professorQueryKeys.timetable(0, 100),
    queryFn: ({ signal }) => fetchProfessorTimetable(0, 100, signal),
    enabled: isProfessor,
  });

  const sessions = timetableQuery.data?.content ?? [];
  const activeSessionId = selectedSessionId || sessions[0]?.id || '';

  const rosterQuery = useQuery({
    queryKey: professorQueryKeys.roster(activeSessionId || 'none'),
    queryFn: ({ signal }) => fetchSessionRoster(activeSessionId, signal),
    enabled: isProfessor && Boolean(activeSessionId),
  });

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

  const rosterError = rosterQuery.isError
    ? normalizeApiError(rosterQuery.error)
    : null;
  const isForbidden =
    rosterError?.status === 403 || rosterError?.code === 'PROFESSOR_NOT_ASSIGNED';

  const activeSession = sessions.find((s) => s.id === activeSessionId);

  return (
    <AppShell
      roleLabel="PROFESSOR"
      eyebrow="TEACHING ROSTER"
      title="Course roster"
      navItems={PROFESSOR_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                ASSIGNMENT-SCOPED ROSTER
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Enrolled student roster
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Shows only student identifiers and display names needed for
                attendance and instruction. Server checks enforce assignment scope.
              </p>
            </div>
            {rosterQuery.data ? (
              <StatusBadge
                tone="teal"
                label={`${rosterQuery.data.length} enrolled`}
              />
            ) : null}
          </div>

          {sessions.length > 0 ? (
            <div className="mt-4">
              <label className="block max-w-xl">
                <span className="font-technical mb-1.5 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Assigned session
                </span>
                <select
                  aria-label="Select assigned session"
                  value={activeSessionId}
                  onChange={(event) => setSelectedSessionId(event.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2.5 text-xs text-white focus:border-white/35 focus:outline-none"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.courseCode} · Sec {s.sectionCode} — {s.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
        </section>

        {!activeSessionId && !timetableQuery.isLoading ? (
          <section className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            <p className="font-medium text-white">
              No scheduled sessions available for roster lookup.
            </p>
            <p className="mt-1.5 text-xs">
              Rosters are loaded per scheduled class session. Check your assigned
              courses or schedule a session first.
            </p>
            <div className="mt-4">
              <ActionLink to={ROUTES.professorCourses} variant="secondary">
                Back to assigned courses
              </ActionLink>
            </div>
          </section>
        ) : rosterQuery.isLoading ? (
          <div className="glass-panel space-y-3 rounded-2xl p-6" aria-busy="true">
            <div className="h-14 animate-pulse rounded-xl border border-white/10 bg-white/5" />
            <div className="h-14 animate-pulse rounded-xl border border-white/10 bg-white/5" />
          </div>
        ) : rosterError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#f0836d]/40 bg-[#361613]/75 p-5 text-xs text-[#ffd7ce]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <StatusBadge
                  tone="clay"
                  label={
                    isForbidden
                      ? '403 Assignment scope required'
                      : 'Unable to load roster'
                  }
                />
              </div>
              {rosterError.requestId ? (
                <span className="font-technical text-[10px] text-white/65">
                  REQ / {rosterError.requestId}
                </span>
              ) : null}
            </div>
            <p className="mt-2.5 leading-relaxed">{rosterError.message}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {!isForbidden ? (
                <button
                  type="button"
                  onClick={() => rosterQuery.refetch()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </button>
              ) : null}
              <ActionLink to={ROUTES.professorCourses} variant="secondary">
                Assigned courses
              </ActionLink>
            </div>
          </div>
        ) : rosterQuery.data && rosterQuery.data.length === 0 ? (
          <section className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            <p className="font-medium text-white">
              No students are currently enrolled in this section.
            </p>
          </section>
        ) : rosterQuery.data ? (
          <section
            aria-label="Student roster table"
            className="glass-panel overflow-x-auto rounded-2xl p-5 sm:p-6"
          >
            {activeSession ? (
              <p className="mb-3 font-technical text-[11px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                {activeSession.courseCode} · Section {activeSession.sectionCode} —{' '}
                {activeSession.title}
              </p>
            ) : null}
            <table className="w-full min-w-[480px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/15 font-technical text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  <th scope="col" className="py-2.5 pr-4">
                    Student name
                  </th>
                  <th scope="col" className="py-2.5">
                    Student ID
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-white/90">
                {rosterQuery.data.map((student) => (
                  <tr key={student.id}>
                    <td className="py-3 pr-4 font-medium text-white">
                      {student.displayName}
                    </td>
                    <td className="py-3 font-technical text-[11px] text-[var(--text-secondary)]">
                      {student.id}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
