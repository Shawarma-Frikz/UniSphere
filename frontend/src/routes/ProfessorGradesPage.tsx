import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { StatusBadge } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchProfessorTimetable,
  fetchPublicOfferingsBatch,
  fetchSessionRoster,
  professorQueryKeys,
} from '../lib/professorApi';

const PROFESSOR_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.professor, icon: LayoutDashboard },
  { label: 'Assigned Courses', href: ROUTES.professorCourses, icon: BookOpen },
  { label: 'Course Roster', href: ROUTES.professorRoster, icon: Users },
  { label: 'Attendance', href: ROUTES.professorAttendance, icon: ClipboardCheck },
  {
    label: 'Grade Entry',
    href: ROUTES.professorGrades,
    icon: GraduationCap,
    active: true,
  },
  {
    label: 'Announcements',
    href: ROUTES.professorCommunications,
    icon: Megaphone,
  },
  { label: 'Notifications', href: ROUTES.notifications, icon: Bell },
];

export function ProfessorGradesPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const isProfessor = Boolean(isAuthenticated && user?.roles.includes('PROFESSOR'));
  const [selectedOfferingId, setSelectedOfferingId] = useState('');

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

  const activeOfferingId =
    selectedOfferingId || assignedOfferings[0]?.id || '';

  const matchingSession = useMemo(
    () =>
      (timetableQuery.data?.content ?? []).find(
        (s) => s.offeringId === activeOfferingId,
      ),
    [timetableQuery.data, activeOfferingId],
  );

  const rosterQuery = useQuery({
    queryKey: professorQueryKeys.roster(matchingSession?.id ?? 'none'),
    queryFn: ({ signal }) => fetchSessionRoster(matchingSession!.id, signal),
    enabled: isProfessor && Boolean(matchingSession?.id),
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

  return (
    <AppShell
      roleLabel="PROFESSOR"
      eyebrow="ASSESSMENT & GRADING"
      title="Grade entry"
      navItems={PROFESSOR_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                ASSIGNED COURSE GRADE ENTRY
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Course grade entry
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Scoped to offerings actively assigned to {user.displayName}.
              </p>
            </div>
            <StatusBadge tone="brass" label="Grade endpoints missing" />
          </div>

          <div
            role="status"
            className="mt-4 rounded-xl border border-[#e3b56c]/35 bg-[#2a2112]/70 p-4 text-xs text-[#fae2b4]"
          >
            <p className="font-medium text-white">
              Grade-entry API &amp; grading rules not implemented
            </p>
            <p className="mt-1 leading-relaxed">
              The UniSphere backend does not currently expose grade-entry
              submission endpoints, grade-read endpoints, or grading-scale rules
              (no grade tables or controllers exist in the backend). Assigned
              rosters can be previewed below, and no simulated save is performed.
            </p>
          </div>

          {assignedOfferings.length > 0 ? (
            <div className="mt-4">
              <label className="block max-w-xl">
                <span className="font-technical mb-1.5 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Assigned course section
                </span>
                <select
                  aria-label="Select assigned course"
                  value={activeOfferingId}
                  onChange={(event) => setSelectedOfferingId(event.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2.5 text-xs text-white focus:border-white/35 focus:outline-none"
                >
                  {assignedOfferings.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.courseCode} · Sec {o.sectionCode} — {o.courseTitle} (
                      {o.semesterName})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
        </section>

        {offeringsQuery.isLoading ? (
          <div className="glass-panel space-y-3 rounded-2xl p-6" aria-busy="true">
            <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-white/5" />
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
              No courses are assigned to your account.
            </p>
          </section>
        ) : !matchingSession ? (
          <section className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            <p className="font-medium text-white">
              No scheduled session is available to load the roster for this section.
            </p>
          </section>
        ) : rosterError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#f0836d]/40 bg-[#361613]/75 p-5 text-xs text-[#ffd7ce]"
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{rosterError.message}</span>
            </div>
          </div>
        ) : (
          <section
            aria-label="Permitted roster preview"
            className="glass-panel rounded-2xl p-5 sm:p-6"
          >
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
              <h2 className="font-display text-lg font-medium text-white">
                Permitted roster
              </h2>
              <StatusBadge
                tone="neutral"
                label={`${rosterQuery.data?.length ?? 0} enrolled`}
              />
            </div>

            {rosterQuery.isLoading ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Loading roster…
              </p>
            ) : rosterQuery.data && rosterQuery.data.length > 0 ? (
              <ul className="space-y-2">
                {rosterQuery.data.map((student) => (
                  <li
                    key={student.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        {student.displayName}
                      </p>
                      <p className="font-technical text-[11px] text-[var(--text-secondary)]">
                        {student.id}
                      </p>
                    </div>
                    <StatusBadge
                      tone="brass"
                      label="Submission disabled (API missing)"
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                No students are currently enrolled in this section.
              </p>
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
