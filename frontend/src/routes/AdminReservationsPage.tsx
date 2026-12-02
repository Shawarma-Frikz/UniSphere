import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  KeyRound,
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
  decideAdminReservation,
  fetchAdminPendingReservations,
  fetchAdminUsers,
} from '../lib/adminApi';
import { normalizeApiError } from '../lib/apiClient';
import type { ReservationResponse } from '../types/api';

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
  },
  { label: 'Schedules', href: ROUTES.adminSchedules, icon: CalendarClock },
  { label: 'Rooms & Resources', href: ROUTES.adminResources, icon: Building2 },
  {
    label: 'Reservation Queue',
    href: ROUTES.adminReservations,
    icon: KeyRound,
    active: true,
  },
];

function decisionTone(status: string): StatusTone {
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

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function AdminReservationsPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();

  const isAdmin = Boolean(
    isAuthenticated &&
      (user?.roles.includes('ADMIN') || user?.roles.includes('SUPER_ADMIN')),
  );
  const canReview = Boolean(
    user?.permissions.includes('RESERVATION_REVIEW') ||
      user?.roles.includes('SUPER_ADMIN'),
  );
  const canReadUsers = Boolean(
    user?.permissions.includes('IDENTITY_READ') ||
      user?.permissions.includes('USER_READ') ||
      user?.roles.includes('SUPER_ADMIN'),
  );

  const [page, setPage] = useState(0);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [validationError, setValidationError] = useState<string | null>(null);
  const [recentDecisions, setRecentDecisions] = useState<ReservationResponse[]>(
    [],
  );

  const queueQuery = useQuery({
    queryKey: adminQueryKeys.pendingReservations(page, PAGE_SIZE),
    queryFn: ({ signal }) =>
      fetchAdminPendingReservations(page, PAGE_SIZE, signal),
    enabled: isAdmin && canReview,
  });

  const usersQuery = useQuery({
    queryKey: adminQueryKeys.users(0, 100),
    queryFn: ({ signal }) => fetchAdminUsers(0, 100, signal),
    enabled: isAdmin && canReview && canReadUsers,
  });

  const decisionMutation = useMutation({
    mutationFn: ({
      id,
      decision,
      note,
    }: {
      id: string;
      decision: 'APPROVE' | 'REJECT';
      note?: string;
    }) => decideAdminReservation(id, { decision, note: note || null }),
    onSuccess: (updated) => {
      setValidationError(null);
      setRecentDecisions((prev) => [
        updated,
        ...prev.filter((item) => item.id !== updated.id),
      ]);
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'reservations'],
      });
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="ADMIN WORKSPACE"
        title="Restoring your session"
        description="Verifying your reservation-review permissions."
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

  if (!canReview) {
    return (
      <AppShell
        roleLabel="ADMIN"
        eyebrow="RESERVATION REVIEW"
        title="Reservation queue"
        navItems={ADMIN_NAV}
      >
        <section className="glass-panel rounded-2xl p-6 text-sm text-[#ffd7ce]">
          <StatusBadge tone="clay" label="RESERVATION_REVIEW required" />
          <p className="mt-3">
            Your administrator account does not hold the{' '}
            <code>RESERVATION_REVIEW</code> permission required to review
            resource reservations.
          </p>
        </section>
      </AppShell>
    );
  }

  const userMap = new Map(
    (usersQuery.data?.content ?? []).map((u) => [u.id, u.displayName]),
  );
  const queue = queueQuery.data?.content ?? [];
  const totalPages = queueQuery.data?.totalPages ?? 0;

  function handleDecision(item: ReservationResponse, decision: 'APPROVE' | 'REJECT') {
    setValidationError(null);
    if (item.status !== 'PENDING') {
      setValidationError('Only pending reservations can be reviewed.');
      return;
    }
    const note = (notesById[item.id] ?? '').trim();
    if (decision === 'REJECT' && !note) {
      setValidationError(
        'Provide a brief reason in the review note before rejecting a reservation.',
      );
      return;
    }
    decisionMutation.mutate({ id: item.id, decision, note });
  }

  return (
    <AppShell
      roleLabel={user.roles.includes('SUPER_ADMIN') ? 'SUPER_ADMIN' : 'ADMIN'}
      eyebrow="RESOURCE REQUEST TRIAGE"
      title="Reservation queue"
      navItems={ADMIN_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                PENDING RESOURCE RESERVATIONS
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Reservation review queue
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Approve or reject pending campus resource requests. Requests that
                are no longer pending cannot be decided.
              </p>
            </div>
            <StatusBadge
              tone="teal"
              label={`${queueQuery.data?.totalElements ?? 0} pending`}
            />
          </div>
        </section>

        {validationError || decisionMutation.isError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#f0836d]/40 bg-[#361613]/75 p-4 text-xs text-[#ffd7ce]"
          >
            {validationError ?? normalizeApiError(decisionMutation.error).message}
          </div>
        ) : null}

        <section
          aria-label="Pending reservation requests"
          className="glass-panel rounded-2xl p-5 sm:p-6"
        >
          {queueQuery.isLoading ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Loading pending reservations…
            </p>
          ) : queueQuery.isError ? (
            <div role="alert" className="text-xs text-[#ffd7ce]">
              <p>{normalizeApiError(queueQuery.error).message}</p>
              <button
                type="button"
                onClick={() => queueQuery.refetch()}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-white"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : queue.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              No pending reservation requests in the queue.
            </p>
          ) : (
            <ul className="space-y-3">
              {queue.map((item) => {
                const isPending = item.status === 'PENDING';
                return (
                  <li
                    key={item.id}
                    className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-technical text-[10px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                          {item.resourceCode} · {item.resourceName} · Requester:{' '}
                          {userMap.get(item.requesterId) ?? item.requesterId}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-white">
                          {item.purpose}
                        </p>
                        <p className="mt-1 text-[var(--text-secondary)]">
                          Requested time: {formatDateTime(item.startsAt)} —{' '}
                          {formatDateTime(item.endsAt)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-white/60">
                          Submitted {formatDateTime(item.createdAt)} · Last
                          updated {formatDateTime(item.updatedAt)}
                        </p>
                      </div>
                      <StatusBadge
                        tone={decisionTone(item.status)}
                        label={item.status}
                      />
                    </div>

                    {isPending ? (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          maxLength={500}
                          aria-label={`Review note for ${item.resourceCode}`}
                          value={notesById[item.id] ?? ''}
                          onChange={(e) =>
                            setNotesById((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional approval note or required rejection reason"
                          className="min-w-[220px] flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40"
                        />
                        <button
                          type="button"
                          disabled={decisionMutation.isPending}
                          onClick={() => handleDecision(item, 'APPROVE')}
                          className="rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#0b141a] disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={decisionMutation.isPending}
                          onClick={() => handleDecision(item, 'REJECT')}
                          className="rounded-xl border border-[#f0836d]/45 px-3.5 py-2 text-xs font-semibold text-[#ffd7ce] disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    ) : null}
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

        {recentDecisions.length > 0 ? (
          <section
            aria-label="Recent review decisions"
            className="glass-panel rounded-2xl p-5 sm:p-6"
          >
            <div className="mb-3 flex items-center gap-2 border-b border-white/10 pb-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#72c6b4]" aria-hidden="true" />
              <h2 className="font-display text-base font-medium text-white">
                Confirmed decisions (status history)
              </h2>
            </div>
            <ul className="space-y-2 text-xs">
              {recentDecisions.map((d) => (
                <li
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3"
                >
                  <div>
                    <p className="font-medium text-white">
                      {d.resourceCode} · {d.resourceName} — {d.purpose}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Decided {formatDateTime(d.updatedAt)}
                      {d.reviewNote ? ` · Note: ${d.reviewNote}` : ''}
                    </p>
                  </div>
                  <StatusBadge tone={decisionTone(d.status)} label={d.status} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
