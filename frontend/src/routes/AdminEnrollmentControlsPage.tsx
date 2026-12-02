import { useMemo, useState } from 'react';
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
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { StatusBadge } from '../components/StatusBadge';
import type { StatusTone } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import {
  adminQueryKeys,
  cancelEnrollmentWindow,
  createEnrollmentWindow,
  fetchAdminEnrollmentWindows,
  updateEnrollmentWindow,
} from '../lib/adminApi';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchPublicOfferings,
  fetchPublicSemesters,
  publicQueryKeys,
} from '../lib/publicApi';
import type { WindowResponse } from '../types/api';

const PAGE_SIZE = 8;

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
    active: true,
  },
  { label: 'Schedules', href: ROUTES.adminSchedules, icon: CalendarClock },
];

function computeWindowState(w: WindowResponse): {
  label: string;
  tone: StatusTone;
} {
  if (w.cancelledAt) return { label: 'CANCELLED', tone: 'clay' };
  const now = Date.now();
  const opens = new Date(w.opensAt).getTime();
  const closes = new Date(w.closesAt).getTime();
  if (now < opens) return { label: 'UPCOMING', tone: 'brass' };
  if (now >= opens && now < closes) return { label: 'OPEN', tone: 'teal' };
  return { label: 'CLOSED', tone: 'neutral' };
}

function toLocalDateTimeInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function AdminEnrollmentControlsPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();

  const isAdmin = Boolean(
    isAuthenticated &&
      (user?.roles.includes('ADMIN') || user?.roles.includes('SUPER_ADMIN')),
  );
  const canManageWindows = Boolean(
    user?.permissions.includes('ENROLLMENT_WINDOW_MANAGE') ||
      user?.roles.includes('SUPER_ADMIN'),
  );

  const [page, setPage] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [semesterId, setSemesterId] = useState('');
  const [opensAt, setOpensAt] = useState('');
  const [closesAt, setClosesAt] = useState('');
  const [maxCredits, setMaxCredits] = useState('18');
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  const windowsQuery = useQuery({
    queryKey: adminQueryKeys.enrollmentWindows(page, PAGE_SIZE),
    queryFn: ({ signal }) => fetchAdminEnrollmentWindows(page, PAGE_SIZE, signal),
    enabled: isAdmin && canManageWindows,
  });

  const semestersQuery = useQuery({
    queryKey: publicQueryKeys.semesters(0, 100, ''),
    queryFn: ({ signal }) => fetchPublicSemesters(0, 100, signal, ''),
    enabled: isAdmin,
  });

  const offeringsQuery = useQuery({
    queryKey: publicQueryKeys.offerings(0, 100, '', '', ''),
    queryFn: ({ signal }) => fetchPublicOfferings(0, 100, signal),
    enabled: isAdmin,
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        semesterId,
        opensAt: new Date(opensAt).toISOString(),
        closesAt: new Date(closesAt).toISOString(),
        maxCreditsPerStudent: Number(maxCredits),
      };
      if (editingId) {
        return updateEnrollmentWindow(editingId, payload);
      }
      return createEnrollmentWindow(payload);
    },
    onSuccess: (saved) => {
      setFeedback(
        editingId
          ? `Updated registration window (${saved.maxCreditsPerStudent} max credits).`
          : `Created registration window (${saved.maxCreditsPerStudent} max credits).`,
      );
      setEditingId(null);
      setOpensAt('');
      setClosesAt('');
      setMaxCredits('18');
      setFormError(null);
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'enrollment-windows'],
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancelEnrollmentWindow(id),
    onSuccess: () => {
      setConfirmCancelId(null);
      setFeedback('Registration window cancelled.');
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'enrollment-windows'],
      });
    },
  });

  const semesterById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of semestersQuery.data?.content ?? []) {
      map.set(s.id, `${s.name} (${s.code})`);
    }
    return map;
  }, [semestersQuery.data]);

  const offeringsCountBySemester = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of offeringsQuery.data?.content ?? []) {
      if (!o.archivedAt) {
        map.set(o.semesterId, (map.get(o.semesterId) ?? 0) + 1);
      }
    }
    return map;
  }, [offeringsQuery.data]);

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="ADMIN WORKSPACE"
        title="Restoring your session"
        description="Verifying your enrollment-control permissions."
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

  if (!isAdmin) {
    return <Navigate to={ROUTES.unauthorized} replace />;
  }

  if (!canManageWindows) {
    return (
      <AppShell
        roleLabel="ADMIN"
        eyebrow="ENROLLMENT CONTROLS"
        title="Enrollment controls"
        navItems={ADMIN_NAV}
      >
        <section className="glass-panel rounded-2xl p-6 text-sm text-[#ffd7ce]">
          <StatusBadge tone="clay" label="ENROLLMENT_WINDOW_MANAGE required" />
          <p className="mt-3">
            Your administrator account does not hold the{' '}
            <code>ENROLLMENT_WINDOW_MANAGE</code> permission required to view or
            modify registration windows.
          </p>
        </section>
      </AppShell>
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFeedback(null);

    if (!semesterId) {
      setFormError('Select a semester for the registration window.');
      return;
    }
    if (!opensAt || !closesAt) {
      setFormError('Choose both opening and closing timestamps.');
      return;
    }
    const openDate = new Date(opensAt);
    const closeDate = new Date(closesAt);
    if (
      Number.isNaN(openDate.getTime()) ||
      Number.isNaN(closeDate.getTime()) ||
      closeDate <= openDate
    ) {
      setFormError('The closing time must be after the opening time.');
      return;
    }
    const creditsNum = Number(maxCredits);
    if (!Number.isInteger(creditsNum) || creditsNum < 1 || creditsNum > 60) {
      setFormError('Max credits per student must be an integer between 1 and 60.');
      return;
    }

    saveMutation.mutate();
  }

  function startEdit(w: WindowResponse) {
    setEditingId(w.id);
    setSemesterId(w.semesterId);
    setOpensAt(toLocalDateTimeInput(w.opensAt));
    setClosesAt(toLocalDateTimeInput(w.closesAt));
    setMaxCredits(String(w.maxCreditsPerStudent));
    setFormError(null);
  }

  const windows = windowsQuery.data?.content ?? [];
  const semesters = semestersQuery.data?.content ?? [];
  const totalPages = windowsQuery.data?.totalPages ?? 0;

  return (
    <AppShell
      roleLabel={user.roles.includes('SUPER_ADMIN') ? 'SUPER_ADMIN' : 'ADMIN'}
      eyebrow="REGISTRATION WINDOWS & CREDIT CAPS"
      title="Enrollment controls"
      navItems={ADMIN_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                SEMESTER REGISTRATION WINDOWS
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Enrollment windows &amp; credit limits
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Configure per-semester opening/closing dates and student credit
                limits confirmed by the enrollment service.
              </p>
            </div>
            <StatusBadge tone="teal" label="ENROLLMENT_WINDOW_MANAGE" />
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
            {editingId
              ? 'Update registration window'
              : 'Create registration window'}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-12">
            <label className="sm:col-span-4">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                Semester
              </span>
              <select
                aria-label="Window semester"
                disabled={Boolean(editingId)}
                value={semesterId}
                onChange={(e) => setSemesterId(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white disabled:opacity-60"
              >
                <option value="">Select semester…</option>
                {semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </label>

            <label className="sm:col-span-3">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                Opens at
              </span>
              <input
                type="datetime-local"
                aria-label="Window opens at"
                value={opensAt}
                onChange={(e) => setOpensAt(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
              />
            </label>

            <label className="sm:col-span-3">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                Closes at
              </span>
              <input
                type="datetime-local"
                aria-label="Window closes at"
                value={closesAt}
                onChange={(e) => setClosesAt(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
              />
            </label>

            <label className="sm:col-span-2">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                Max credits
              </span>
              <input
                type="number"
                min={1}
                max={60}
                aria-label="Max credits per student"
                value={maxCredits}
                onChange={(e) => setMaxCredits(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
              />
            </label>

            {formError || saveMutation.isError ? (
              <div
                role="alert"
                className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-3 text-xs text-[#ffd7ce] sm:col-span-12"
              >
                {formError ?? normalizeApiError(saveMutation.error).message}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2 sm:col-span-12">
              <button
                type="submit"
                disabled={saveMutation.isPending}
                className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0b141a] disabled:opacity-50"
              >
                {saveMutation.isPending
                  ? 'Saving…'
                  : editingId
                    ? 'Save window'
                    : 'Create window'}
              </button>
              {editingId ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setOpensAt('');
                    setClosesAt('');
                  }}
                  className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs text-white"
                >
                  Cancel edit
                </button>
              ) : null}
            </div>
          </form>
        </section>

        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-medium text-white">
              Configured registration windows
            </h2>
            <StatusBadge
              tone="neutral"
              label={`${windowsQuery.data?.totalElements ?? 0} total`}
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

          {windowsQuery.isLoading ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Loading windows…
            </p>
          ) : windowsQuery.isError ? (
            <div role="alert" className="text-xs text-[#ffd7ce]">
              <p>{normalizeApiError(windowsQuery.error).message}</p>
              <button
                type="button"
                onClick={() => windowsQuery.refetch()}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-white"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : windows.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              No registration windows configured yet.
            </p>
          ) : (
            <ul className="space-y-3">
              {windows.map((w) => {
                const state = computeWindowState(w);
                const offeringsCount =
                  offeringsCountBySemester.get(w.semesterId) ?? 0;
                return (
                  <li
                    key={w.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs"
                  >
                    <div>
                      <p className="font-technical text-[10px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                        {semesterById.get(w.semesterId) ?? w.semesterId} ·{' '}
                        {offeringsCount} active offering
                        {offeringsCount === 1 ? '' : 's'}
                      </p>
                      <p className="mt-1 text-sm font-medium text-white">
                        {formatDateTime(w.opensAt)} — {formatDateTime(w.closesAt)}
                      </p>
                      <p className="mt-0.5 text-[var(--text-secondary)]">
                        Credit limit: {w.maxCreditsPerStudent} credits per student
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone={state.tone} label={state.label} />
                      {!w.cancelledAt ? (
                        <>
                          <button
                            type="button"
                            onClick={() => startEdit(w)}
                            className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-white"
                          >
                            Edit
                          </button>
                          {confirmCancelId === w.id ? (
                            <>
                              <button
                                type="button"
                                disabled={cancelMutation.isPending}
                                onClick={() => cancelMutation.mutate(w.id)}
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
                              onClick={() => setConfirmCancelId(w.id)}
                              className="rounded-lg border border-[#f0836d]/40 px-3 py-1.5 text-xs text-[#ffd7ce]"
                            >
                              Cancel window
                            </button>
                          )}
                        </>
                      ) : null}
                    </div>
                  </li>
                );
              })}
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
