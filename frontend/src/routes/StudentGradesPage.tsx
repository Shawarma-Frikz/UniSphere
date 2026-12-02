import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  CalendarClock,
  ClipboardList,
  Compass,
  GraduationCap,
  LayoutDashboard,
  RefreshCw,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { StatusBadge } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { normalizeApiError } from '../lib/apiClient';
import { fetchMyEnrollments, studentQueryKeys } from '../lib/studentApi';
import type { EnrollmentResponse } from '../types/api';

const STUDENT_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.student, icon: LayoutDashboard },
  { label: 'Course catalogue', href: ROUTES.catalogue, icon: Compass },
  { label: 'Enroll', href: ROUTES.enroll, icon: BookOpen },
  { label: 'My courses', href: ROUTES.enrollments, icon: CalendarClock },
  { label: 'Timetable', href: ROUTES.studentTimetable, icon: CalendarClock },
  { label: 'Attendance', href: ROUTES.studentAttendance, icon: ClipboardList },
  { label: 'Grades', href: ROUTES.studentGrades, icon: GraduationCap, active: true },
  { label: 'Notifications', href: ROUTES.notifications, icon: Bell },
];

export function StudentGradesPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const isStudent = Boolean(isAuthenticated && user?.roles.includes('STUDENT'));

  const enrollmentsQuery = useQuery({
    queryKey: studentQueryKeys.enrollments(0, 100),
    queryFn: ({ signal }) => fetchMyEnrollments(0, 100, signal),
    enabled: isStudent,
  });

  const groupedByTerm = useMemo(() => {
    const map = new Map<string, EnrollmentResponse[]>();
    for (const item of enrollmentsQuery.data?.content ?? []) {
      const list = map.get(item.semesterName) ?? [];
      list.push(item);
      map.set(item.semesterName, list);
    }
    return Array.from(map.entries());
  }, [enrollmentsQuery.data]);

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="STUDENT WORKSPACE"
        title="Restoring your session"
        description="Verifying your student account."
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

  return (
    <AppShell
      roleLabel="STUDENT"
      eyebrow="PRIVATE ACADEMIC RESULTS"
      title="My grades"
      navItems={STUDENT_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                OWN-RECORD GRADES VIEW
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Grades by term and course
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
                Restricted to your signed-in student account ({user.displayName}).
              </p>
            </div>
            <StatusBadge tone="brass" label="Grade API unavailable" />
          </div>

          <div
            role="status"
            className="mt-4 rounded-xl border border-[#e3b56c]/35 bg-[#2a2112]/70 p-4 text-xs text-[#fae2b4]"
          >
            <p className="font-medium text-white">
              Grade-read API dependency missing
            </p>
            <p className="mt-1 leading-relaxed">
              The UniSphere backend does not yet expose a student grade-read or
              transcript endpoint (only enrollment, timetable, and attendance APIs are
              implemented). Course enrollments below are loaded from{' '}
              <code>/api/v1/enrollments/me</code>; numeric or letter grades are not
              fabricated.
            </p>
          </div>
        </section>

        {enrollmentsQuery.isLoading ? (
          <div className="glass-panel space-y-3 rounded-2xl p-6" aria-busy="true">
            <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-white/5" />
            <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-white/5" />
          </div>
        ) : enrollmentsQuery.isError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#f0836d]/35 bg-[#361613]/70 p-5 text-xs text-[#ffd7ce]"
          >
            <p>{normalizeApiError(enrollmentsQuery.error).message}</p>
            <button
              type="button"
              onClick={() => enrollmentsQuery.refetch()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : groupedByTerm.length === 0 ? (
          <section className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            <p className="font-medium text-white">No enrolled courses found.</p>
            <p className="mt-1.5 text-xs">
              Once you enroll in courses and the backend grade-read API is added,
              your results will appear here grouped by term.
            </p>
          </section>
        ) : (
          <div className="space-y-4">
            {groupedByTerm.map(([termName, courses]) => (
              <section
                key={termName}
                aria-label={termName}
                className="glass-panel rounded-2xl p-5 sm:p-6"
              >
                <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
                  <h2 className="font-display text-lg font-medium text-white">
                    {termName}
                  </h2>
                  <StatusBadge
                    tone="neutral"
                    label={`${courses.length} course${courses.length === 1 ? '' : 's'}`}
                  />
                </div>
                <ul className="space-y-2.5">
                  {courses.map((course) => (
                    <li
                      key={course.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3"
                    >
                      <div>
                        <p className="font-technical text-[11px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                          {course.courseCode} · Section {course.sectionCode}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-white">
                          {course.courseTitle}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {course.credits} credits · Enrollment status: {course.status}
                        </p>
                      </div>
                      <StatusBadge tone="brass" label="Grade unavailable (API missing)" />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
