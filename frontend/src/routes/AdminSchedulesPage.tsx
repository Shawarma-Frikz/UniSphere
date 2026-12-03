import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  LayoutDashboard,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { StatusBadge } from '../components/StatusBadge';
import { WeeklyTimetableEditor } from '../components/WeeklyTimetableEditor';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import {
  adminQueryKeys,
  cancelAdminSession,
  createAdminSession,
  fetchAdminSessions,
  fetchAdminUsers,
  fetchCampusResources,
} from '../lib/adminApi';
import { normalizeApiError } from '../lib/apiClient';
import { fetchPublicOfferings, publicQueryKeys } from '../lib/publicApi';

const PAGE_SIZE = 10;

const ADMIN_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.admin, icon: LayoutDashboard },
  {
    label: 'Faculties & Departments',
    href: ROUTES.adminOrganization,
    icon: Building2,
  },
  { label: 'Academic Catalogue', href: ROUTES.adminCatalogue, icon: BookOpen },
  {
    label: 'Enrollment Controls',
    href: ROUTES.adminEnrollmentControls,
    icon: ClipboardCheck,
  },
  {
    label: 'Schedules',
    href: ROUTES.adminSchedules,
    icon: CalendarClock,
    active: true,
  },
];

function describeConflictCode(code?: string): string {
  switch (code) {
    case 'ROOM_TIME_CONFLICT':
      return 'Room conflict';
    case 'PROFESSOR_TIME_CONFLICT':
      return 'Professor conflict';
    case 'STUDENT_TIME_CONFLICT':
      return 'Student conflict';
    case 'RESOURCE_RESERVED':
      return 'Resource reservation conflict';
    case 'RESOURCE_NOT_SCHEDULABLE':
      return 'Resource not schedulable';
    case 'RESOURCE_UNAVAILABLE':
      return 'Resource unavailable';
    case 'PROFESSOR_NOT_ASSIGNED':
      return 'Professor not assigned';
    case 'SESSION_MUST_BE_FUTURE':
      return 'Session must be in future';
    default:
      return 'Schedule rejected';
  }
}

function formatTimeRange(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startsAt} – ${endsAt}`;
  }
  const day = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
  }).format(start);
  const timeFmt = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${day} · ${timeFmt.format(start)}–${timeFmt.format(end)}`;
}

export function AdminSchedulesPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();

  const isAdmin = Boolean(
    isAuthenticated &&
      (user?.roles.includes('ADMIN') || user?.roles.includes('SUPER_ADMIN')),
  );
  const canManageSchedules = Boolean(
    user?.permissions.includes('SCHEDULE_MANAGE') ||
      user?.roles.includes('SUPER_ADMIN'),
  );
  const canReadUsers = Boolean(
    user?.permissions.includes('IDENTITY_READ') ||
      user?.permissions.includes('USER_READ') ||
      user?.roles.includes('SUPER_ADMIN'),
  );

  const [page, setPage] = useState(0);
  const [offeringId, setOfferingId] = useState('');
  const [resourceId, setResourceId] = useState('');
  const [professorUserId, setProfessorUserId] = useState('');
  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  const sessionsQuery = useQuery({
    queryKey: adminQueryKeys.sessions(page, PAGE_SIZE),
    queryFn: ({ signal }) => fetchAdminSessions(page, PAGE_SIZE, signal),
    enabled: isAdmin && canManageSchedules,
  });

  const offeringsQuery = useQuery({
    queryKey: publicQueryKeys.offerings(0, 100, '', '', ''),
    queryFn: ({ signal }) => fetchPublicOfferings(0, 100, signal),
    enabled: isAdmin && canManageSchedules,
  });

  const resourcesQuery = useQuery({
    queryKey: adminQueryKeys.resources(0, 100),
    queryFn: ({ signal }) => fetchCampusResources(0, 100, signal),
    enabled: isAdmin && canManageSchedules,
  });

  const usersQuery = useQuery({
    queryKey: adminQueryKeys.users(0, 100),
    queryFn: ({ signal }) => fetchAdminUsers(0, 100, signal),
    enabled: isAdmin && canManageSchedules && canReadUsers,
  });

  const createMutation = useMutation({
    mutationFn: createAdminSession,
    onSuccess: (created) => {
      setFeedback(
        `Scheduled ${created.courseCode} · Sec ${created.sectionCode} — ${created.title}.`,
      );
      setTitle('');
      setStartsAt('');
      setEndsAt('');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'sessions'] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancelAdminSession(id),
    onSuccess: () => {
      setConfirmCancelId(null);
      setFeedback('Session cancelled.');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'sessions'] });
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="ADMIN WORKSPACE"
        title="Restoring your session"
        description="Verifying your schedule-management permissions."
      >
        <div className="glass-panel rounded-2xl p-6 text-sm text-(--text-secondary)">
          Loading session…
        </div>
      </AuthLayout>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to={ROUTES.login} replace />;
  }

  if (!isAdmin) {
    return <Navigate to={ROUTES.unauthorized} replace />;
  }

  if (!canManageSchedules) {
    return (
      <AppShell
        roleLabel="ADMIN"
        eyebrow="SCHEDULES & SESSIONS"
        title="Schedules & sessions"
        navItems={ADMIN_NAV}
      >
        <section className="glass-panel rounded-2xl p-6 text-sm text-[#ffd7ce]">
          <StatusBadge tone="clay" label="SCHEDULE_MANAGE required" />
          <p className="mt-3">
            Your administrator account does not hold the{' '}
            <code>SCHEDULE_MANAGE</code> permission required to manage class
            sessions.
          </p>
        </section>
      </AppShell>
    );
  }

  const offerings = (offeringsQuery.data?.content ?? []).filter(
    (o) => !o.archivedAt,
  );
  const selectedOffering = offerings.find((o) => o.id === offeringId);
  const schedulableResources = (resourcesQuery.data?.content ?? []).filter(
    (r) => (r.kind === 'ROOM' || r.kind === 'LAB') && r.status === 'AVAILABLE',
  );
  const userMap = new Map(
    (usersQuery.data?.content ?? []).map((u) => [u.id, u.displayName]),
  );

  const serverConflict = createMutation.isError
    ? normalizeApiError(createMutation.error)
    : null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFeedback(null);

    if (!offeringId || !resourceId || !professorUserId.trim() || !title.trim()) {
      setFormError(
        'Course offering, room/lab, assigned professor, and session title are required.',
      );
      return;
    }
    if (!startsAt || !endsAt) {
      setFormError('Choose both start and end timestamps.');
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

    createMutation.mutate({
      offeringId,
      resourceId,
      professorUserId: professorUserId.trim(),
      title: title.trim(),
      startsAt: startDate.toISOString(),
      endsAt: endDate.toISOString(),
    });
  }

  const sessions = sessionsQuery.data?.content ?? [];
  const totalPages = sessionsQuery.data?.totalPages ?? 0;

  return (
    <AppShell
      roleLabel={user.roles.includes('SUPER_ADMIN') ? 'SUPER_ADMIN' : 'ADMIN'}
      eyebrow="CONFLICT-CHECKED TIMETABLE"
      title="Schedules & sessions"
      navItems={ADMIN_NAV}
    >
      <div className="space-y-6">
        <WeeklyTimetableEditor />

        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-(--accent-mist) uppercase">
                ROOM · PROFESSOR · STUDENT CONFLICT CHECKS
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Class session scheduling
              </h1>
              <p className="mt-1.5 text-sm text-(--text-secondary)">
                Create conflict-checked sessions or cancel scheduled sessions (to
                reschedule, cancel and create a new session; in-place session edits
                are not supported by the backend).
              </p>
            </div>
            <StatusBadge tone="teal" label="SCHEDULE_MANAGE" />
          </div>
        </section>

        {feedback ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-2xl border border-[#72c6b4]/40 bg-[#0f2b27]/75 p-4 text-sm text-[#d4f7ef]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{feedback}</span>
          </div>
        ) : null}

        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <h2 className="font-display border-b border-white/10 pb-3 text-lg font-medium text-white">
            Schedule new class session
          </h2>

          <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-12">
            <label className="sm:col-span-4">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-(--text-secondary) uppercase">
                Course offering
              </span>
              <select
                aria-label="Session course offering"
                value={offeringId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setOfferingId(nextId);
                  const found = offerings.find((o) => o.id === nextId);
                  setProfessorUserId(found?.professorIds[0] ?? '');
                }}
                className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
              >
                <option value="">Select offering…</option>
                {offerings.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.courseCode} · Sec {o.sectionCode} ({o.semesterName})
                  </option>
                ))}
              </select>
            </label>

            <label className="sm:col-span-4">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-(--text-secondary) uppercase">
                Room or lab
              </span>
              <select
                aria-label="Session room or lab"
                value={resourceId}
                onChange={(e) => setResourceId(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
              >
                <option value="">Select available room/lab…</option>
                {schedulableResources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} · {r.name} ({r.kind})
                  </option>
                ))}
              </select>
            </label>

            <label className="sm:col-span-4">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-(--text-secondary) uppercase">
                Assigned professor
              </span>
              {selectedOffering && selectedOffering.professorIds.length > 0 ? (
                <select
                  aria-label="Session professor"
                  value={professorUserId}
                  onChange={(e) => setProfessorUserId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
                >
                  {selectedOffering.professorIds.map((pid) => (
                    <option key={pid} value={pid}>
                      {userMap.get(pid) ?? pid}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  aria-label="Session professor"
                  value={professorUserId}
                  onChange={(e) => setProfessorUserId(e.target.value)}
                  placeholder="Professor UUID"
                  className="w-full rounded-xl border border-white/15 bg-white/4 px-3 py-2 text-xs text-white"
                />
              )}
            </label>

            <label className="sm:col-span-4">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-(--text-secondary) uppercase">
                Session title
              </span>
              <input
                type="text"
                maxLength={160}
                aria-label="Session title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Week 1 Lecture"
                className="w-full rounded-xl border border-white/15 bg-white/4 px-3 py-2 text-xs text-white"
              />
            </label>

            <label className="sm:col-span-4">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-(--text-secondary) uppercase">
                Starts at
              </span>
              <input
                type="datetime-local"
                aria-label="Session starts at"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-white/4 px-3 py-2 text-xs text-white"
              />
            </label>

            <label className="sm:col-span-4">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-(--text-secondary) uppercase">
                Ends at
              </span>
              <input
                type="datetime-local"
                aria-label="Session ends at"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-white/4 px-3 py-2 text-xs text-white"
              />
            </label>

            {formError || serverConflict ? (
              <div
                role="alert"
                className="rounded-xl border border-[#f0836d]/40 bg-[#361613]/75 p-4 text-xs text-[#ffd7ce] sm:col-span-12"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <StatusBadge
                      tone="clay"
                      label={
                        serverConflict
                          ? describeConflictCode(serverConflict.code)
                          : 'Validation error'
                      }
                    />
                  </div>
                  {serverConflict?.requestId ? (
                    <span className="font-technical text-[10px] text-white/65">
                      REQ / {serverConflict.requestId}
                    </span>
                  ) : null}
                </div>
                <p className="mt-2 leading-relaxed">
                  {formError ?? serverConflict?.message}
                </p>
              </div>
            ) : null}

            <div className="sm:col-span-12">
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0b141a] disabled:opacity-50"
              >
                {createMutation.isPending ? 'Scheduling…' : 'Schedule session'}
              </button>
            </div>
          </form>
        </section>

        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-medium text-white">
              Scheduled sessions
            </h2>
            <StatusBadge
              tone="neutral"
              label={`${sessionsQuery.data?.totalElements ?? 0} total`}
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

          {sessionsQuery.isLoading ? (
            <p className="text-xs text-(--text-secondary)">
              Loading sessions…
            </p>
          ) : sessionsQuery.isError ? (
            <div role="alert" className="text-xs text-[#ffd7ce]">
              <p>{normalizeApiError(sessionsQuery.error).message}</p>
              <button
                type="button"
                onClick={() => sessionsQuery.refetch()}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-white"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : sessions.length === 0 ? (
            <p className="text-sm text-(--text-secondary)">
              No class sessions scheduled yet.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {sessions.map((s) => (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/3 p-4 text-xs"
                >
                  <div>
                    <p className="font-technical text-[10px] tracking-widest text-(--accent-mist) uppercase">
                      {s.courseCode} · Sec {s.sectionCode} ·{' '}
                      {formatTimeRange(s.startsAt, s.endsAt)}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {s.courseTitle} — {s.title}
                    </p>
                    <p className="mt-0.5 text-(--text-secondary)">
                      {s.resourceCode} · {s.resourceName} · Professor:{' '}
                      {userMap.get(s.professorId) ?? s.professorId}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {confirmCancelId === s.id ? (
                      <>
                        <button
                          type="button"
                          disabled={cancelMutation.isPending}
                          onClick={() => cancelMutation.mutate(s.id)}
                          className="rounded-lg bg-[#f0836d] px-3 py-1.5 text-xs font-semibold text-[#1a0a07]"
                        >
                          Confirm cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white"
                        >
                          Keep
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(s.id)}
                        className="rounded-lg border border-[#f0836d]/40 px-3 py-1.5 text-xs text-[#ffd7ce]"
                      >
                        Cancel session
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {totalPages > 1 ? (
            <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
              <span>Page {page + 1} of {totalPages}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 disabled:opacity-40"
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
