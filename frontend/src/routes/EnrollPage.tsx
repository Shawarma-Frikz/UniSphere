import { useEffect, useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Compass,
  LayoutDashboard,
  RefreshCw,
  Search,
  ShieldAlert,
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
  fetchPublicCourseById,
  fetchPublicOfferingById,
  publicQueryKeys,
} from '../lib/publicApi';
import {
  enrollInOffering,
  fetchEligibleOfferings,
  fetchMyEnrollments,
  studentQueryKeys,
} from '../lib/studentApi';
import type { EligibleOffering, EnrollmentResponse } from '../types/api';

const PAGE_SIZE = 6;

const STUDENT_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.student, icon: LayoutDashboard },
  { label: 'Course catalogue', href: ROUTES.catalogue, icon: Compass },
  { label: 'Enroll', href: ROUTES.enroll, icon: BookOpen, active: true },
  { label: 'My courses', href: ROUTES.enrollments, icon: CalendarClock },
  { label: 'Timetable', href: ROUTES.studentTimetable, icon: CalendarClock },
  { label: 'Attendance', href: ROUTES.studentAttendance, icon: ClipboardList },
  { label: 'Notifications', href: ROUTES.notifications, icon: Bell },
];

function describeRejectionCode(code?: string): string {
  switch (code) {
    case 'REGISTRATION_CLOSED':
      return 'Registration window closed';
    case 'PREREQUISITES_NOT_MET':
      return 'Prerequisites not met';
    case 'OFFERING_FULL':
      return 'Section at full capacity';
    case 'DUPLICATE_ENROLLMENT':
      return 'Already enrolled in course';
    case 'CREDIT_LIMIT_EXCEEDED':
      return 'Semester credit limit exceeded';
    case 'OFFERING_NOT_FOUND':
      return 'Offering unavailable';
    case 'OFFERING_CHANGED':
    case 'ENROLLMENT_CONFLICT':
      return 'Enrollment conflict';
    default:
      return 'Enrollment rejected';
  }
}

export function EnrollPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const requestedOfferingId = searchParams.get('offeringId')?.trim() ?? '';

  const isStudent = Boolean(isAuthenticated && user?.roles.includes('STUDENT'));

  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [page, setPage] = useState(0);
  const [selectedOfferingId, setSelectedOfferingId] = useState<string>(
    requestedOfferingId,
  );
  const [confirmedEnrollment, setConfirmedEnrollment] =
    useState<EnrollmentResponse | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = searchInput.trim();
      setAppliedQuery((prev) => {
        if (prev !== next) setPage(0);
        return next;
      });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (requestedOfferingId) {
      setSelectedOfferingId(requestedOfferingId);
    }
  }, [requestedOfferingId]);

  const eligibleQuery = useQuery({
    queryKey: studentQueryKeys.eligibleOfferings(page, PAGE_SIZE, appliedQuery),
    queryFn: ({ signal }) =>
      fetchEligibleOfferings(page, PAGE_SIZE, signal, appliedQuery),
    enabled: isStudent,
  });

  const enrollmentsQuery = useQuery({
    queryKey: studentQueryKeys.enrollments(0, 50),
    queryFn: ({ signal }) => fetchMyEnrollments(0, 50, signal),
    enabled: isStudent,
  });

  const requestedOfferingQuery = useQuery({
    queryKey: publicQueryKeys.offeringDetail(requestedOfferingId || 'none'),
    queryFn: ({ signal }) => fetchPublicOfferingById(requestedOfferingId, signal),
    enabled: isStudent && Boolean(requestedOfferingId),
  });

  const activeEligible: EligibleOffering | undefined =
    eligibleQuery.data?.content.find((item) => item.id === selectedOfferingId) ??
    eligibleQuery.data?.content[0];

  const selectedCourseId =
    activeEligible?.courseId ??
    (requestedOfferingId &&
    selectedOfferingId === requestedOfferingId &&
    requestedOfferingQuery.data
      ? requestedOfferingQuery.data.courseId
      : null);

  const courseDetailQuery = useQuery({
    queryKey: publicQueryKeys.courseDetail(selectedCourseId ?? 'none'),
    queryFn: ({ signal }) => fetchPublicCourseById(selectedCourseId!, signal),
    enabled: isStudent && Boolean(selectedCourseId),
  });

  const prerequisiteIds = courseDetailQuery.data?.prerequisiteIds ?? [];
  const prerequisiteQueries = useQueries({
    queries: prerequisiteIds.map((id) => ({
      queryKey: publicQueryKeys.courseDetail(id),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        fetchPublicCourseById(id, signal),
      enabled: isStudent && Boolean(selectedCourseId),
    })),
  });

  const enrollMutation = useMutation({
    mutationFn: (offeringId: string) => enrollInOffering(offeringId),
    onSuccess: (created) => {
      setConfirmedEnrollment(created);
      void queryClient.invalidateQueries({ queryKey: ['student', 'eligible-offerings'] });
      void queryClient.invalidateQueries({ queryKey: ['student', 'enrollments'] });
      void queryClient.invalidateQueries({ queryKey: ['student', 'timetable'] });
      void queryClient.invalidateQueries({ queryKey: ['student', 'notifications'] });
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="STUDENT WORKSPACE"
        title="Restoring your session"
        description="Verifying your student enrollment permissions."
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

  const eligibleOfferings = eligibleQuery.data?.content ?? [];
  const openSemesters = Array.from(
    new Set(eligibleOfferings.map((o) => o.semesterName)),
  );
  const currentEnrolledCredits = (enrollmentsQuery.data?.content ?? [])
    .filter((e) => e.status === 'ENROLLED')
    .reduce((sum, e) => sum + e.credits, 0);

  const totalPages = eligibleQuery.data?.totalPages ?? 0;
  const rejectionError = enrollMutation.isError
    ? normalizeApiError(enrollMutation.error)
    : null;

  const targetOfferingId =
    activeEligible?.id ??
    (requestedOfferingId && requestedOfferingQuery.data
      ? requestedOfferingQuery.data.id
      : '');

  return (
    <AppShell
      roleLabel="STUDENT"
      eyebrow="ELIGIBILITY & REGISTRATION"
      title="Student enrollment"
      navItems={STUDENT_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                REGISTRATION WORKFLOW
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Enroll in eligible offerings
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
                Only offerings within an open registration window with available seats,
                satisfied prerequisites, and remaining credit allowance appear as
                eligible.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {eligibleQuery.isLoading ? (
                <StatusBadge tone="neutral" label="Checking windows…" />
              ) : openSemesters.length > 0 ? (
                <StatusBadge
                  tone="teal"
                  label={`Open window · ${openSemesters.join(', ')}`}
                />
              ) : (
                <StatusBadge
                  tone="brass"
                  label="No open eligible offerings"
                />
              )}
              <StatusBadge
                tone="neutral"
                label={`${currentEnrolledCredits} active credits`}
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="min-w-[240px] flex-1">
              <span className="font-technical mb-1.5 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                Search eligible offerings
              </span>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/45"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Filter by course code, title, or section"
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] py-2.5 pr-3 pl-9 text-sm text-white placeholder:text-white/40 focus:border-white/35 focus:outline-none"
                />
              </div>
            </label>
            <ActionLink to={ROUTES.catalogue} variant="secondary">
              Browse full catalogue
            </ActionLink>
            <ActionLink to={ROUTES.enrollments} variant="ghost">
              My courses
            </ActionLink>
          </div>
        </section>

        {confirmedEnrollment ? (
          <div
            role="status"
            className="rounded-2xl border border-[#72c6b4]/40 bg-[#0f2b27]/75 p-4 text-sm text-[#d4f7ef]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-medium text-white">
                    Enrolled in {confirmedEnrollment.courseCode} — Section{' '}
                    {confirmedEnrollment.sectionCode}
                  </p>
                  <p className="text-xs text-[#b8ebe0]">
                    {confirmedEnrollment.courseTitle} · {confirmedEnrollment.semesterName}{' '}
                    ({confirmedEnrollment.credits} credits)
                  </p>
                </div>
              </div>
              <ActionLink to={ROUTES.enrollments} variant="secondary">
                View my enrollments
              </ActionLink>
            </div>
          </div>
        ) : null}

        {rejectionError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#f0836d]/40 bg-[#361613]/75 p-4 text-sm text-[#ffd7ce]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <StatusBadge
                  tone="clay"
                  label={describeRejectionCode(rejectionError.code)}
                />
              </div>
              {rejectionError.requestId ? (
                <span className="font-technical text-[10px] text-white/65">
                  REQ / {rejectionError.requestId}
                </span>
              ) : null}
            </div>
            <p className="mt-2 text-xs leading-relaxed">{rejectionError.message}</p>
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-12">
          <section
            aria-label="Eligible offerings"
            className="glass-panel rounded-2xl p-5 lg:col-span-7"
          >
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="font-display text-lg font-medium text-white">
                Eligible offerings
              </h2>
              <StatusBadge
                tone="neutral"
                label={`${eligibleQuery.data?.totalElements ?? 0} available`}
              />
            </div>

            {eligibleQuery.isLoading ? (
              <div className="space-y-3" aria-busy="true">
                <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-white/5" />
                <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-white/5" />
              </div>
            ) : eligibleQuery.isError ? (
              <div
                role="alert"
                className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/65 p-4 text-xs text-[#ffd7ce]"
              >
                <p>{normalizeApiError(eligibleQuery.error).message}</p>
                <button
                  type="button"
                  onClick={() => eligibleQuery.refetch()}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </button>
              </div>
            ) : eligibleOfferings.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-sm text-[var(--text-secondary)]">
                <p className="font-medium text-white">
                  No eligible offerings found right now.
                </p>
                <p className="mt-1.5 text-xs leading-relaxed">
                  {appliedQuery
                    ? 'Try clearing your search query, or check the public catalogue for other courses.'
                    : 'No registration window is currently open with remaining eligible courses for your account.'}
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {eligibleOfferings.map((offering) => {
                  const remainingSeats = Math.max(
                    0,
                    offering.capacity - offering.seatsTaken,
                  );
                  const isSelected = activeEligible?.id === offering.id;
                  return (
                    <li
                      key={offering.id}
                      className={`rounded-xl border p-4 transition ${
                        isSelected
                          ? 'border-[var(--accent-mist)]/60 bg-white/[0.09]'
                          : 'border-white/10 bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedOfferingId(offering.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="font-technical text-[11px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                            {offering.courseCode} · Section {offering.sectionCode}
                          </p>
                          <h3 className="mt-1 text-sm font-semibold text-white">
                            {offering.courseTitle}
                          </h3>
                          <p className="mt-1 text-xs text-[var(--text-secondary)]">
                            {offering.semesterName} · {offering.credits} credits ·{' '}
                            {remainingSeats} of {offering.capacity} seats left
                          </p>
                        </button>
                        <button
                          type="button"
                          disabled={
                            enrollMutation.isPending &&
                            enrollMutation.variables === offering.id
                          }
                          onClick={() => {
                            setSelectedOfferingId(offering.id);
                            enrollMutation.mutate(offering.id);
                          }}
                          className="rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#0b141a] transition hover:bg-white/90 disabled:opacity-50"
                        >
                          {enrollMutation.isPending &&
                          enrollMutation.variables === offering.id
                            ? 'Enrolling…'
                            : 'Enroll'}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {totalPages > 1 ? (
              <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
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
          </section>

          <aside
            aria-label="Offering prerequisites and details"
            className="glass-panel rounded-2xl p-5 lg:col-span-5"
          >
            <h2 className="font-display border-b border-white/10 pb-3 text-lg font-medium text-white">
              Offering &amp; prerequisite check
            </h2>

            {!targetOfferingId ? (
              <p className="mt-4 text-sm text-[var(--text-secondary)]">
                Select an offering to review its credits, section capacity, and
                prerequisites before confirming enrollment.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {activeEligible ? (
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                    <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                      {activeEligible.courseCode} · Section{' '}
                      {activeEligible.sectionCode}
                    </p>
                    <p className="mt-1 text-base font-semibold text-white">
                      {activeEligible.courseTitle}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {activeEligible.semesterName} · {activeEligible.credits} credits
                      · {Math.max(0, activeEligible.capacity - activeEligible.seatsTaken)}{' '}
                      remaining seats
                    </p>
                  </div>
                ) : requestedOfferingQuery.data ? (
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                    <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                      {requestedOfferingQuery.data.courseCode} · Section{' '}
                      {requestedOfferingQuery.data.sectionCode}
                    </p>
                    <p className="mt-1 text-base font-semibold text-white">
                      {requestedOfferingQuery.data.courseTitle}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {requestedOfferingQuery.data.semesterName} · Capacity{' '}
                      {requestedOfferingQuery.data.capacity}
                    </p>
                    <button
                      type="button"
                      disabled={enrollMutation.isPending}
                      onClick={() =>
                        enrollMutation.mutate(requestedOfferingQuery.data.id)
                      }
                      className="mt-3 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#0b141a] transition hover:bg-white/90 disabled:opacity-50"
                    >
                      {enrollMutation.isPending
                        ? 'Submitting…'
                        : 'Attempt enrollment'}
                    </button>
                  </div>
                ) : null}

                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                    Course prerequisites
                  </p>
                  {courseDetailQuery.isLoading ? (
                    <p className="mt-2 text-xs text-[var(--text-secondary)]">
                      Loading prerequisites…
                    </p>
                  ) : courseDetailQuery.data ? (
                    courseDetailQuery.data.prerequisiteIds.length === 0 ? (
                      <p className="mt-1.5 text-xs text-white/85">
                        No prerequisites required for this course.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-1.5 text-xs text-white/90">
                        {courseDetailQuery.data.prerequisiteIds.map((id, idx) => {
                          const qRes = prerequisiteQueries[idx];
                          return (
                            <li key={id}>
                              {qRes?.data
                                ? `${qRes.data.code} — ${qRes.data.title}`
                                : id}
                            </li>
                          );
                        })}
                      </ul>
                    )
                  ) : (
                    <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                      Course metadata unavailable.
                    </p>
                  )}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
