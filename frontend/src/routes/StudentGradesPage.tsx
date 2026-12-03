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
import { fetchMyGrades, studentQueryKeys } from '../lib/studentApi';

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

function formatScore(score: number | null): string {
  if (score === null || Number.isNaN(score)) return '—';
  return `${score.toFixed(2)} / 20`;
}

export function StudentGradesPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const isStudent = Boolean(isAuthenticated && user?.roles.includes('STUDENT'));

  const gradesQuery = useQuery({
    queryKey: studentQueryKeys.grades,
    queryFn: ({ signal }) => fetchMyGrades(signal),
    enabled: isStudent,
  });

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

  const transcript = gradesQuery.data;

  return (
    <AppShell
      roleLabel="STUDENT"
      eyebrow="PRIVATE ACADEMIC RESULTS"
      title="My grades & transcript"
      navItems={STUDENT_NAV}
      headerActions={
        <button
          type="button"
          onClick={() => void gradesQuery.refetch()}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/14"
        >
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
          Refresh
        </button>
      }
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                OFFICIAL TRANSCRIPT SUMMARY (0–20 SCALE)
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Grades by term and course
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
                Restricted to your signed-in student account ({user.displayName}).
                Only published course grades appear here; passing threshold is 10.00 / 20.
              </p>
            </div>
            <StatusBadge
              tone={
                transcript && transcript.cumulativeAverage !== null
                  ? transcript.cumulativeAverage >= 10
                    ? 'teal'
                    : 'brass'
                  : 'neutral'
              }
              label={
                transcript && transcript.cumulativeAverage !== null
                  ? `Average: ${transcript.cumulativeAverage.toFixed(2)} / 20`
                  : 'No published grades yet'
              }
            />
          </div>

          {transcript ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-white/12 bg-white/4 p-3.5">
                <p className="font-technical text-[10px] tracking-[0.1em] text-[var(--text-muted)] uppercase">
                  Cumulative average
                </p>
                <p className="font-display mt-1 text-xl font-medium text-white">
                  {formatScore(transcript.cumulativeAverage)}
                </p>
              </div>
              <div className="rounded-xl border border-white/12 bg-white/4 p-3.5">
                <p className="font-technical text-[10px] tracking-[0.1em] text-[var(--text-muted)] uppercase">
                  Earned credits
                </p>
                <p className="font-display mt-1 text-xl font-medium text-white">
                  {transcript.totalEarnedCredits}
                </p>
              </div>
              <div className="rounded-xl border border-white/12 bg-white/4 p-3.5">
                <p className="font-technical text-[10px] tracking-[0.1em] text-[var(--text-muted)] uppercase">
                  Graded credits
                </p>
                <p className="font-display mt-1 text-xl font-medium text-white">
                  {transcript.totalGradedCredits}
                </p>
              </div>
              <div className="rounded-xl border border-white/12 bg-white/4 p-3.5">
                <p className="font-technical text-[10px] tracking-[0.1em] text-[var(--text-muted)] uppercase">
                  Enrolled credits
                </p>
                <p className="font-display mt-1 text-xl font-medium text-white">
                  {transcript.totalEnrolledCredits}
                </p>
              </div>
            </div>
          ) : null}
        </section>

        {gradesQuery.isLoading ? (
          <div className="glass-panel space-y-3 rounded-2xl p-6" aria-busy="true">
            <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-white/5" />
            <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-white/5" />
          </div>
        ) : gradesQuery.isError ? (
          <div className="rounded-2xl border border-[#f87171]/35 bg-[#36151a]/65 p-5 text-sm text-[#fecaca]">
            <p className="font-medium text-white">Unable to load grades right now</p>
            <p className="mt-1 text-xs">{normalizeApiError(gradesQuery.error).message}</p>
            <button
              type="button"
              onClick={() => void gradesQuery.refetch()}
              className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15"
            >
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : !transcript || transcript.terms.length === 0 ? (
          <div className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            No enrolled courses found yet. Once you enroll in courses and your
            professors publish grades, they will appear here by term.
          </div>
        ) : (
          <div className="space-y-4">
            {transcript.terms.map((term) => (
              <section key={term.semesterId} className="glass-panel rounded-2xl p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-medium text-white">
                      {term.semesterName}
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      Earned {term.earnedCredits} / {term.totalCredits} credits
                    </p>
                  </div>
                  <StatusBadge
                    tone={
                      term.termAverage !== null
                        ? term.termAverage >= 10
                          ? 'teal'
                          : 'brass'
                        : 'neutral'
                    }
                    label={
                      term.termAverage !== null
                        ? `Term average: ${term.termAverage.toFixed(2)} / 20`
                        : 'Results pending'
                    }
                  />
                </div>

                <div className="mt-4 space-y-3">
                  {term.courses.map((course) => (
                    <article
                      key={course.enrollmentId}
                      className="rounded-xl border border-white/12 bg-white/4 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-white">
                            {course.courseCode} · {course.courseTitle}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                            Section {course.sectionCode} · {course.credits} credits
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {course.gradeStatus === 'PUBLISHED' && course.finalScore !== null ? (
                            <>
                              <span className="font-technical text-sm font-semibold text-white">
                                {formatScore(course.finalScore)}
                              </span>
                              <StatusBadge
                                tone={course.passed ? 'teal' : 'brass'}
                                label={course.passed ? 'Passed' : 'Below 10'}
                              />
                            </>
                          ) : (
                            <StatusBadge tone="neutral" label="Pending publication" />
                          )}
                        </div>
                      </div>

                      {course.gradeStatus === 'PUBLISHED' && course.assessments.length > 0 ? (
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-3">
                          {course.assessments.map((item) => (
                            <span
                              key={item.assessmentId}
                              className="rounded-lg border border-white/12 bg-white/6 px-2.5 py-1 text-xs text-[var(--text-secondary)]"
                            >
                              {item.title} ({item.weightPercent}%):{' '}
                              <strong className="text-white">
                                {formatScore(item.score)}
                              </strong>
                            </span>
                          ))}
                        </div>
                      ) : null}

                      {course.gradeStatus === 'PUBLISHED' && course.note ? (
                        <p className="mt-2 text-xs text-[var(--text-secondary)]">
                          Instructor note: {course.note}
                        </p>
                      ) : null}
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
