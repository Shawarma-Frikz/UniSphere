import { useState } from 'react';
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
import { fetchMyEnrollments, studentQueryKeys } from '../lib/studentApi';
import type { EnrollmentResponse } from '../types/api';

const PAGE_SIZE = 10;

const STUDENT_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.student, icon: LayoutDashboard },
  { label: 'Course catalogue', href: ROUTES.catalogue, icon: Compass },
  { label: 'Enroll', href: ROUTES.enroll, icon: BookOpen },
  { label: 'My courses', href: ROUTES.enrollments, icon: CalendarClock, active: true },
  { label: 'Timetable', href: ROUTES.studentTimetable, icon: CalendarClock },
  { label: 'Attendance', href: ROUTES.studentAttendance, icon: ClipboardList },
  { label: 'Notifications', href: ROUTES.notifications, icon: Bell },
];

function enrollmentStatusTone(status: string): StatusTone {
  switch (status) {
    case 'ENROLLED':
    case 'COMPLETED':
      return 'teal';
    case 'PENDING':
      return 'brass';
    case 'DROPPED':
    case 'CANCELLED':
    case 'WITHDRAWN':
      return 'clay';
    default:
      return 'neutral';
  }
}

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

function EnrollmentRecordList({
  records,
}: {
  records: EnrollmentResponse[];
}) {
  return (
    <ul className="space-y-2.5">
      {records.map((record) => (
        <li
          key={record.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3.5"
        >
          <div className="min-w-0">
            <p className="font-technical text-[11px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
              {record.courseCode} · Section {record.sectionCode} · {record.semesterName}
            </p>
            <h3 className="mt-1 text-sm font-semibold text-white">
              {record.courseTitle}
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {record.credits} credits · Recorded {formatDateTime(record.enrolledAt)}
            </p>
          </div>
          <StatusBadge
            tone={enrollmentStatusTone(record.status)}
            label={record.status}
          />
        </li>
      ))}
    </ul>
  );
}

export function MyEnrollmentsPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const isStudent = Boolean(isAuthenticated && user?.roles.includes('STUDENT'));
  const [page, setPage] = useState(0);

  const enrollmentsQuery = useQuery({
    queryKey: studentQueryKeys.enrollments(page, PAGE_SIZE),
    queryFn: ({ signal }) => fetchMyEnrollments(page, PAGE_SIZE, signal),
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

  const records = enrollmentsQuery.data?.content ?? [];
  const currentRecords = records.filter((item) => item.status === 'ENROLLED');
  const historicalRecords = records.filter((item) => item.status !== 'ENROLLED');
  const totalPages = enrollmentsQuery.data?.totalPages ?? 0;
  const totalElements = enrollmentsQuery.data?.totalElements ?? 0;

  return (
    <AppShell
      roleLabel="STUDENT"
      eyebrow="PERSONAL ENROLLMENT RECORD"
      title="My courses & history"
      navItems={STUDENT_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                STUDENT ACADEMIC RECORD
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Current courses and enrollment history
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Showing only your personal enrollments, terms, sections, and statuses.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="neutral" label={`${totalElements} total records`} />
              <ActionLink to={ROUTES.enroll} variant="primary">
                Enroll in courses
              </ActionLink>
            </div>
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge tone="clay" label="Unable to load enrollments" />
              {normalizeApiError(enrollmentsQuery.error).requestId ? (
                <span className="font-technical text-[10px] text-white/65">
                  REQ / {normalizeApiError(enrollmentsQuery.error).requestId}
                </span>
              ) : null}
            </div>
            <p className="mt-2">{normalizeApiError(enrollmentsQuery.error).message}</p>
            <button
              type="button"
              onClick={() => enrollmentsQuery.refetch()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : records.length === 0 ? (
          <section className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            <p className="font-medium text-white">
              You have no enrollment records yet.
            </p>
            <p className="mt-1.5 text-xs">
              Browse the course catalogue or open the enrollment workflow to register
              for an available offering.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <ActionLink to={ROUTES.enroll} variant="primary">
                Go to enrollment
              </ActionLink>
              <ActionLink to={ROUTES.catalogue} variant="secondary">
                Browse catalogue
              </ActionLink>
            </div>
          </section>
        ) : (
          <div className="space-y-6">
            <section
              aria-labelledby="current-enrollments-heading"
              className="glass-panel rounded-2xl p-5 sm:p-6"
            >
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                <h2
                  id="current-enrollments-heading"
                  className="font-display text-lg font-medium text-white"
                >
                  Current enrollments
                </h2>
                <StatusBadge
                  tone="teal"
                  label={`${currentRecords.length} active on page`}
                />
              </div>
              {currentRecords.length > 0 ? (
                <EnrollmentRecordList records={currentRecords} />
              ) : (
                <p className="text-xs text-[var(--text-secondary)]">
                  No active enrollments on this page.
                </p>
              )}
            </section>

            <section
              aria-labelledby="historical-enrollments-heading"
              className="glass-panel rounded-2xl p-5 sm:p-6"
            >
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                <h2
                  id="historical-enrollments-heading"
                  className="font-display text-lg font-medium text-white"
                >
                  Enrollment history
                </h2>
                <StatusBadge
                  tone="neutral"
                  label={`${historicalRecords.length} historical on page`}
                />
              </div>
              {historicalRecords.length > 0 ? (
                <EnrollmentRecordList records={historicalRecords} />
              ) : (
                <p className="text-xs text-[var(--text-secondary)]">
                  No completed or past enrollment records on this page.
                </p>
              )}
            </section>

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
        )}
      </div>
    </AppShell>
  );
}
