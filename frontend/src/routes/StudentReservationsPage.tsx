import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Compass,
  GraduationCap,
  LayoutDashboard,
  MapPin,
  MessageSquareWarning,
  RefreshCw,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { StatusBadge } from '../components/StatusBadge';
import type { StatusTone } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { normalizeApiError } from '../lib/apiClient';
import {
  cancelReservation,
  createReservation,
  fetchCampusResources,
  fetchMyReservations,
  studentQueryKeys,
} from '../lib/studentApi';
import type { ResourceResponse } from '../types/api';

const PAGE_SIZE = 6;

const STUDENT_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.student, icon: LayoutDashboard },
  { label: 'Course catalogue', href: ROUTES.catalogue, icon: Compass },
  { label: 'Enroll', href: ROUTES.enroll, icon: BookOpen },
  { label: 'My courses', href: ROUTES.enrollments, icon: CalendarClock },
  { label: 'Timetable', href: ROUTES.studentTimetable, icon: CalendarClock },
  { label: 'Attendance', href: ROUTES.studentAttendance, icon: ClipboardList },
  { label: 'Grades', href: ROUTES.studentGrades, icon: GraduationCap },
  {
    label: 'Reservations',
    href: ROUTES.studentReservations,
    icon: MapPin,
    active: true,
  },
  {
    label: 'Complaints',
    href: ROUTES.studentComplaints,
    icon: MessageSquareWarning,
  },
  { label: 'Notifications', href: ROUTES.notifications, icon: Bell },
];

function reservationTone(status: string): StatusTone {
  switch (status) {
    case 'APPROVED':
      return 'teal';
    case 'PENDING':
      return 'brass';
    case 'REJECTED':
    case 'CANCELLED':
      return 'clay';
    default:
      return 'neutral';
  }
}

function resourceTone(status: string): StatusTone {
  switch (status) {
    case 'AVAILABLE':
      return 'teal';
    case 'MAINTENANCE':
      return 'brass';
    case 'RETIRED':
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

export function StudentReservationsPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();
  const isStudent = Boolean(isAuthenticated && user?.roles.includes('STUDENT'));

  const [kindFilter, setKindFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('AVAILABLE');
  const [resourcePage, setResourcePage] = useState(0);
  const [myPage, setMyPage] = useState(0);

  const [selectedResource, setSelectedResource] =
    useState<ResourceResponse | null>(null);
  const [purpose, setPurpose] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const resourcesQuery = useQuery({
    queryKey: studentQueryKeys.resources(
      resourcePage,
      PAGE_SIZE,
      kindFilter,
      statusFilter,
    ),
    queryFn: ({ signal }) =>
      fetchCampusResources(resourcePage, PAGE_SIZE, kindFilter, statusFilter, signal),
    enabled: isStudent,
  });

  const reservationsQuery = useQuery({
    queryKey: studentQueryKeys.reservations(myPage, PAGE_SIZE),
    queryFn: ({ signal }) => fetchMyReservations(myPage, PAGE_SIZE, signal),
    enabled: isStudent,
  });

  const createMutation = useMutation({
    mutationFn: createReservation,
    onSuccess: (created) => {
      setFeedbackMessage(
        `Reservation requested for ${created.resourceCode} · ${created.resourceName} (${created.status}).`,
      );
      setFormError(null);
      setPurpose('');
      setStartsAt('');
      setEndsAt('');
      void queryClient.invalidateQueries({ queryKey: ['student', 'reservations'] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancelReservation(id),
    onSuccess: () => {
      setFeedbackMessage('Reservation cancelled.');
      void queryClient.invalidateQueries({ queryKey: ['student', 'reservations'] });
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="STUDENT WORKSPACE"
        title="Restoring your session"
        description="Verifying your student reservation access."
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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFeedbackMessage(null);

    if (!selectedResource) {
      setFormError('Select an available room, lab, or equipment item first.');
      return;
    }
    if (!startsAt || !endsAt) {
      setFormError('Choose both a start time and an end time.');
      return;
    }
    const startDate = new Date(startsAt);
    const endDate = new Date(endsAt);
    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      endDate <= startDate
    ) {
      setFormError('The end time must be after the start time.');
      return;
    }
    if (!purpose.trim()) {
      setFormError('Enter a brief purpose for your reservation.');
      return;
    }

    createMutation.mutate({
      resourceId: selectedResource.id,
      purpose: purpose.trim(),
      startsAt: startDate.toISOString(),
      endsAt: endDate.toISOString(),
    });
  }

  const resources = resourcesQuery.data?.content ?? [];
  const resourceTotalPages = resourcesQuery.data?.totalPages ?? 0;
  const reservations = reservationsQuery.data?.content ?? [];
  const myTotalPages = reservationsQuery.data?.totalPages ?? 0;

  return (
    <AppShell
      roleLabel="STUDENT"
      eyebrow="CAMPUS SPACES & EQUIPMENT"
      title="Resource reservations"
      navItems={STUDENT_NAV}
    >
      <div className="space-y-6">
        {feedbackMessage ? (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-2xl border border-[#72c6b4]/40 bg-[#0f2b27]/75 p-4 text-sm text-[#d4f7ef]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{feedbackMessage}</span>
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-12">
          <section
            aria-label="Search campus resources"
            className="glass-panel rounded-2xl p-5 lg:col-span-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                  RESOURCE DIRECTORY
                </p>
                <h1 className="font-display mt-1 text-xl font-medium text-white">
                  Rooms, labs, and equipment
                </h1>
              </div>
              <StatusBadge
                tone="neutral"
                label={`${resourcesQuery.data?.totalElements ?? 0} found`}
              />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label>
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Resource kind
                </span>
                <select
                  aria-label="Filter by resource kind"
                  value={kindFilter}
                  onChange={(event) => {
                    setKindFilter(event.target.value);
                    setResourcePage(0);
                  }}
                  className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white focus:border-white/35 focus:outline-none"
                >
                  <option value="">All kinds</option>
                  <option value="ROOM">Rooms</option>
                  <option value="LAB">Labs</option>
                  <option value="EQUIPMENT">Equipment</option>
                </select>
              </label>

              <label>
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Availability status
                </span>
                <select
                  aria-label="Filter by resource status"
                  value={statusFilter}
                  onChange={(event) => {
                    setStatusFilter(event.target.value);
                    setResourcePage(0);
                  }}
                  className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white focus:border-white/35 focus:outline-none"
                >
                  <option value="AVAILABLE">Available</option>
                  <option value="">All statuses</option>
                  <option value="MAINTENANCE">Maintenance</option>
                  <option value="RETIRED">Retired</option>
                </select>
              </label>
            </div>

            <div className="mt-4">
              {resourcesQuery.isLoading ? (
                <div className="space-y-2.5" aria-busy="true">
                  <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-white/5" />
                  <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-white/5" />
                </div>
              ) : resourcesQuery.isError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-4 text-xs text-[#ffd7ce]"
                >
                  <p>{normalizeApiError(resourcesQuery.error).message}</p>
                  <button
                    type="button"
                    onClick={() => resourcesQuery.refetch()}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] text-white"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Retry
                  </button>
                </div>
              ) : resources.length === 0 ? (
                <p className="rounded-xl border border-white/10 bg-white/[0.02] p-5 text-xs text-[var(--text-secondary)]">
                  No resources match the selected kind and status filters.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {resources.map((resource) => {
                    const isSelected = selectedResource?.id === resource.id;
                    const isAvailable = resource.status === 'AVAILABLE';
                    return (
                      <li
                        key={resource.id}
                        className={`rounded-xl border p-3.5 transition ${
                          isSelected
                            ? 'border-[var(--accent-mist)]/60 bg-white/[0.09]'
                            : 'border-white/10 bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-technical text-[11px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                              {resource.code} · {resource.kind}
                            </p>
                            <h2 className="mt-0.5 text-sm font-semibold text-white">
                              {resource.name}
                            </h2>
                            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                              Capacity {resource.capacity}
                              {resource.location ? ` · ${resource.location}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusBadge
                              tone={resourceTone(resource.status)}
                              label={resource.status}
                            />
                            <button
                              type="button"
                              disabled={!isAvailable}
                              onClick={() => setSelectedResource(resource)}
                              className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#0b141a] disabled:opacity-40"
                            >
                              {isSelected ? 'Selected' : 'Select'}
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {resourceTotalPages > 1 ? (
              <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                <span className="font-technical text-[11px] text-[var(--text-secondary)]">
                  Page {resourcePage + 1} of {resourceTotalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={resourcePage === 0}
                    onClick={() => setResourcePage((p) => Math.max(0, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 text-xs text-white disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={resourcePage + 1 >= resourceTotalPages}
                    onClick={() => setResourcePage((p) => p + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 text-xs text-white disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : null}
          </section>

          <section
            aria-label="Request a reservation"
            className="glass-panel rounded-2xl p-5 lg:col-span-5"
          >
            <h2 className="font-display border-b border-white/10 pb-3 text-lg font-medium text-white">
              Request reservation
            </h2>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs">
                <span className="font-technical block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Selected resource
                </span>
                {selectedResource ? (
                  <p className="mt-1 font-medium text-white">
                    {selectedResource.code} · {selectedResource.name}
                  </p>
                ) : (
                  <p className="mt-1 text-[var(--text-secondary)]">
                    Select an available resource from the directory.
                  </p>
                )}
              </div>

              <label className="block">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Start date &amp; time
                </span>
                <input
                  type="datetime-local"
                  aria-label="Reservation start time"
                  value={startsAt}
                  onChange={(event) => setStartsAt(event.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white focus:border-white/35 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  End date &amp; time
                </span>
                <input
                  type="datetime-local"
                  aria-label="Reservation end time"
                  value={endsAt}
                  onChange={(event) => setEndsAt(event.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white focus:border-white/35 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Purpose
                </span>
                <textarea
                  rows={3}
                  maxLength={500}
                  aria-label="Reservation purpose"
                  value={purpose}
                  onChange={(event) => setPurpose(event.target.value)}
                  placeholder="Describe your academic study group, lab work, or club activity"
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/35 focus:outline-none"
                />
              </label>

              {formError || createMutation.isError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-3 text-xs text-[#ffd7ce]"
                >
                  {formError ?? normalizeApiError(createMutation.error).message}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={createMutation.isPending}
                className="w-full rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#0b141a] transition hover:bg-white/90 disabled:opacity-50"
              >
                {createMutation.isPending
                  ? 'Submitting request…'
                  : 'Submit reservation request'}
              </button>
            </form>
          </section>
        </div>

        <section
          aria-label="My reservation requests"
          className="glass-panel rounded-2xl p-5 sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-medium text-white">
              My reservation requests
            </h2>
            <StatusBadge
              tone="neutral"
              label={`${reservationsQuery.data?.totalElements ?? 0} total`}
            />
          </div>

          {cancelMutation.isError ? (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-3 text-xs text-[#ffd7ce]"
            >
              {normalizeApiError(cancelMutation.error).message}
            </div>
          ) : null}

          {reservationsQuery.isLoading ? (
            <div className="space-y-2.5" aria-busy="true">
              <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-white/5" />
            </div>
          ) : reservationsQuery.isError ? (
            <div
              role="alert"
              className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-4 text-xs text-[#ffd7ce]"
            >
              {normalizeApiError(reservationsQuery.error).message}
            </div>
          ) : reservations.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              You have not submitted any resource reservations yet.
            </p>
          ) : (
            <ul className="space-y-3">
              {reservations.map((res) => {
                const canCancel =
                  res.status === 'PENDING' || res.status === 'APPROVED';
                return (
                  <li
                    key={res.id}
                    className="rounded-xl border border-white/10 bg-white/[0.03] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-technical text-[11px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                          {res.resourceCode} · {res.resourceName}
                        </p>
                        <p className="mt-1 text-sm font-medium text-white">
                          {res.purpose}
                        </p>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          {formatDateTime(res.startsAt)} —{' '}
                          {formatDateTime(res.endsAt)}
                        </p>
                        {res.reviewNote ? (
                          <p className="mt-1.5 text-xs text-white/85">
                            Reviewer outcome: {res.reviewNote}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2">
                        <StatusBadge
                          tone={reservationTone(res.status)}
                          label={res.status}
                        />
                        {canCancel ? (
                          <button
                            type="button"
                            disabled={
                              cancelMutation.isPending &&
                              cancelMutation.variables === res.id
                            }
                            onClick={() => cancelMutation.mutate(res.id)}
                            className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15 disabled:opacity-50"
                          >
                            {cancelMutation.isPending &&
                            cancelMutation.variables === res.id
                              ? 'Cancelling…'
                              : 'Cancel request'}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {myTotalPages > 1 ? (
            <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
              <span className="font-technical text-[11px] text-[var(--text-secondary)]">
                Page {myPage + 1} of {myTotalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={myPage === 0}
                  onClick={() => setMyPage((p) => Math.max(0, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 text-xs text-white disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={myPage + 1 >= myTotalPages}
                  onClick={() => setMyPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 text-xs text-white disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </AppShell>
  );
}
