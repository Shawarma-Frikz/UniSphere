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
  KeyRound,
  LayoutDashboard,
  MessageSquareWarning,
  RefreshCw,
  Users,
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
  addAdminComplaintComment,
  adminQueryKeys,
  assignAdminComplaint,
  fetchAdminComplaintDetail,
  fetchAdminComplaints,
  fetchAdminUsers,
  updateAdminComplaintStatus,
} from '../lib/adminApi';
import { normalizeApiError } from '../lib/apiClient';
import type { ComplaintResponse } from '../types/api';

type ComplaintStatus = ComplaintResponse['status'];

const PAGE_SIZE = 8;

const ALLOWED_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  OPEN: ['IN_PROGRESS', 'CLOSED'],
  IN_PROGRESS: ['WAITING_FOR_STUDENT', 'RESOLVED', 'CLOSED'],
  WAITING_FOR_STUDENT: ['IN_PROGRESS', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['IN_PROGRESS', 'CLOSED'],
  CLOSED: [],
};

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
  { label: 'Reservation Queue', href: ROUTES.adminReservations, icon: KeyRound },
  {
    label: 'Complaints',
    href: ROUTES.adminComplaints,
    icon: MessageSquareWarning,
    active: true,
  },
  { label: 'Users', href: ROUTES.adminUsers, icon: Users },
];

function complaintTone(status: string): StatusTone {
  switch (status) {
    case 'RESOLVED':
      return 'teal';
    case 'IN_PROGRESS':
    case 'WAITING_FOR_STUDENT':
      return 'brass';
    case 'OPEN':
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

export function AdminComplaintsPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();

  const isAdmin = Boolean(
    isAuthenticated &&
      (user?.roles.includes('ADMIN') || user?.roles.includes('SUPER_ADMIN')),
  );
  const canProcess = Boolean(
    user?.permissions.includes('COMPLAINT_PROCESS') ||
      user?.roles.includes('SUPER_ADMIN'),
  );
  const canReadUsers = Boolean(
    user?.permissions.includes('USER_READ') ||
      user?.permissions.includes('IDENTITY_READ') ||
      user?.roles.includes('SUPER_ADMIN'),
  );

  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [commentBody, setCommentBody] = useState('');
  const [internalNote, setInternalNote] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);

  const queueQuery = useQuery({
    queryKey: adminQueryKeys.complaints(page, PAGE_SIZE, statusFilter),
    queryFn: ({ signal }) =>
      fetchAdminComplaints(page, PAGE_SIZE, signal, statusFilter),
    enabled: isAdmin && canProcess,
  });

  const detailQuery = useQuery({
    queryKey: adminQueryKeys.complaintDetail(selectedId ?? 'none'),
    queryFn: ({ signal }) => fetchAdminComplaintDetail(selectedId!, signal),
    enabled: isAdmin && canProcess && Boolean(selectedId),
  });

  const usersQuery = useQuery({
    queryKey: adminQueryKeys.users(0, 100),
    queryFn: ({ signal }) => fetchAdminUsers(0, 100, signal),
    enabled: isAdmin && canProcess && canReadUsers,
  });

  const assignMutation = useMutation({
    mutationFn: ({
      id,
      assigneeUserId,
    }: {
      id: string;
      assigneeUserId: string | null;
    }) => assignAdminComplaint(id, assigneeUserId),
    onSuccess: () => {
      setFeedback('Ticket assignment updated.');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'complaints'] });
      if (selectedId) {
        void queryClient.invalidateQueries({
          queryKey: adminQueryKeys.complaintDetail(selectedId),
        });
      }
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ComplaintStatus }) =>
      updateAdminComplaintStatus(id, status),
    onSuccess: (updated) => {
      setFeedback(`Status updated to ${updated.status}.`);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'complaints'] });
      if (selectedId) {
        void queryClient.invalidateQueries({
          queryKey: adminQueryKeys.complaintDetail(selectedId),
        });
      }
    },
  });

  const commentMutation = useMutation({
    mutationFn: ({
      id,
      body,
      isInternal,
    }: {
      id: string;
      body: string;
      isInternal: boolean;
    }) => addAdminComplaintComment(id, body, isInternal),
    onSuccess: () => {
      setCommentBody('');
      setCommentError(null);
      setFeedback(
        internalNote ? 'Internal staff note recorded.' : 'Public reply posted.',
      );
      if (selectedId) {
        void queryClient.invalidateQueries({
          queryKey: adminQueryKeys.complaintDetail(selectedId),
        });
      }
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="ADMIN WORKSPACE"
        title="Restoring your session"
        description="Verifying your complaint-processing permissions."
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

  if (!canProcess) {
    return (
      <AppShell
        roleLabel="ADMIN"
        eyebrow="COMPLAINT PROCESSING"
        title="Complaint queue"
        navItems={ADMIN_NAV}
      >
        <section className="glass-panel rounded-2xl p-6 text-sm text-[#ffd7ce]">
          <StatusBadge tone="clay" label="COMPLAINT_PROCESS required" />
          <p className="mt-3">
            Your administrator account does not hold the{' '}
            <code>COMPLAINT_PROCESS</code> permission required to triage student
            complaints.
          </p>
        </section>
      </AppShell>
    );
  }

  function handleCommentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCommentError(null);
    if (!selectedId) return;
    if (!commentBody.trim()) {
      setCommentError('Enter a comment before submitting.');
      return;
    }
    commentMutation.mutate({
      id: selectedId,
      body: commentBody.trim(),
      isInternal: internalNote,
    });
  }

  const userMap = new Map(
    (usersQuery.data?.content ?? []).map((u) => [u.id, u.displayName]),
  );
  const adminUsers = (usersQuery.data?.content ?? []).filter(
    (u) => u.roles.includes('ADMIN') || u.roles.includes('SUPER_ADMIN'),
  );

  const normalized = searchText.trim().toLowerCase();
  const tickets = (queueQuery.data?.content ?? []).filter((t) => {
    if (categoryFilter && t.category !== categoryFilter) return false;
    if (!normalized) return true;
    return (
      t.ticketCode.toLowerCase().includes(normalized) ||
      t.title.toLowerCase().includes(normalized)
    );
  });
  const totalPages = queueQuery.data?.totalPages ?? 0;
  const detail = detailQuery.data;
  const allowedNext = detail
    ? ALLOWED_TRANSITIONS[detail.complaint.status]
    : [];

  return (
    <AppShell
      roleLabel={user.roles.includes('SUPER_ADMIN') ? 'SUPER_ADMIN' : 'ADMIN'}
      eyebrow="STAFF COMPLAINT TRIAGE"
      title="Complaint queue"
      navItems={ADMIN_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                PRIVATE TICKET TRIAGE
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Staff complaint queue
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Assign tickets, transition allowed statuses, and distinguish
                internal staff notes from student-visible replies.
              </p>
            </div>
            <StatusBadge tone="teal" label="COMPLAINT_PROCESS" />
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <select
              aria-label="Filter complaints by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
              className="rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
            >
              <option value="">All statuses</option>
              <option value="OPEN">OPEN</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="WAITING_FOR_STUDENT">WAITING_FOR_STUDENT</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="CLOSED">CLOSED</option>
            </select>

            <select
              aria-label="Filter loaded complaints by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
            >
              <option value="">All categories (page)</option>
              <option value="ACADEMIC">ACADEMIC</option>
              <option value="FACILITIES">FACILITIES</option>
              <option value="TECHNICAL">TECHNICAL</option>
              <option value="SAFETY">SAFETY</option>
              <option value="OTHER">OTHER</option>
            </select>

            <input
              type="search"
              aria-label="Search loaded complaints"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Filter loaded page by ticket code or title…"
              className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40"
            />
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

        <div className="grid gap-6 lg:grid-cols-12">
          <section
            aria-label="Complaint queue list"
            className="glass-panel rounded-2xl p-5 lg:col-span-5"
          >
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="font-display text-lg font-medium text-white">
                Tickets
              </h2>
              <StatusBadge
                tone="neutral"
                label={`${queueQuery.data?.totalElements ?? 0} total`}
              />
            </div>

            {queueQuery.isLoading ? (
              <p className="text-xs text-[var(--text-secondary)]">Loading…</p>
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
            ) : tickets.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No complaints match the selected filters.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {tickets.map((t) => {
                  const isSelected = selectedId === t.id;
                  return (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(t.id)}
                        aria-pressed={isSelected}
                        className={`w-full rounded-xl border p-3.5 text-left transition ${
                          isSelected
                            ? 'border-[var(--accent-mist)]/60 bg-white/[0.09]'
                            : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-technical text-[10px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                              {t.ticketCode} · {t.category}
                            </p>
                            <h3 className="mt-0.5 text-sm font-semibold text-white">
                              {t.title}
                            </h3>
                          </div>
                          <StatusBadge
                            tone={complaintTone(t.status)}
                            label={t.status}
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                          Assignee:{' '}
                          {t.assigneeId
                            ? (userMap.get(t.assigneeId) ?? t.assigneeId)
                            : 'Unassigned'}
                        </p>
                      </button>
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

          <section
            aria-label="Complaint triage detail"
            className="glass-panel rounded-2xl p-5 lg:col-span-7"
          >
            <h2 className="font-display border-b border-white/10 pb-3 text-lg font-medium text-white">
              Ticket workspace
            </h2>

            {!selectedId ? (
              <p className="mt-4 text-sm text-[var(--text-secondary)]">
                Select a ticket from the queue to review ownership, status
                transitions, and staff/student comments.
              </p>
            ) : detailQuery.isLoading ? (
              <p className="mt-4 text-xs text-[var(--text-secondary)]">
                Loading ticket details…
              </p>
            ) : detailQuery.isError ? (
              <div role="alert" className="mt-4 text-xs text-[#ffd7ce]">
                {normalizeApiError(detailQuery.error).message}
              </div>
            ) : detail ? (
              <div className="mt-4 space-y-5">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-technical text-[11px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                        {detail.complaint.ticketCode} ·{' '}
                        {detail.complaint.category}
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-white">
                        {detail.complaint.title}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        Owner:{' '}
                        {userMap.get(detail.complaint.ownerId) ??
                          detail.complaint.ownerId}{' '}
                        · Assignee:{' '}
                        {detail.complaint.assigneeId
                          ? (userMap.get(detail.complaint.assigneeId) ??
                            detail.complaint.assigneeId)
                          : 'Unassigned'}
                      </p>
                    </div>
                    <StatusBadge
                      tone={complaintTone(detail.complaint.status)}
                      label={detail.complaint.status}
                    />
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-white/90">
                    {detail.complaint.description}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 text-xs">
                    <p className="font-technical mb-2 text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Assignment
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={assignMutation.isPending}
                        onClick={() =>
                          assignMutation.mutate({
                            id: detail.complaint.id,
                            assigneeUserId: user.id,
                          })
                        }
                        className="rounded-lg bg-white px-3 py-1.5 font-semibold text-[#0b141a]"
                      >
                        Assign to me
                      </button>
                      {detail.complaint.assigneeId ? (
                        <button
                          type="button"
                          disabled={assignMutation.isPending}
                          onClick={() =>
                            assignMutation.mutate({
                              id: detail.complaint.id,
                              assigneeUserId: null,
                            })
                          }
                          className="rounded-lg border border-white/15 px-3 py-1.5 text-white"
                        >
                          Unassign
                        </button>
                      ) : null}
                      {adminUsers.length > 0 ? (
                        <select
                          aria-label="Assign ticket to administrator"
                          value={detail.complaint.assigneeId ?? ''}
                          onChange={(e) =>
                            assignMutation.mutate({
                              id: detail.complaint.id,
                              assigneeUserId: e.target.value || null,
                            })
                          }
                          className="w-full rounded-lg border border-white/15 bg-[#0e1c23] px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="">Unassigned</option>
                          {adminUsers.map((adm) => (
                            <option key={adm.id} value={adm.id}>
                              {adm.displayName}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 text-xs">
                    <p className="font-technical mb-2 text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Allowed status transitions
                    </p>
                    {allowedNext.length === 0 ? (
                      <p className="text-[var(--text-secondary)]">
                        Ticket is closed (terminal status).
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {allowedNext.map((nextStatus) => (
                          <button
                            key={nextStatus}
                            type="button"
                            disabled={statusMutation.isPending}
                            onClick={() =>
                              statusMutation.mutate({
                                id: detail.complaint.id,
                                status: nextStatus,
                              })
                            }
                            className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/15"
                          >
                            {nextStatus}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {assignMutation.isError || statusMutation.isError ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-3 text-xs text-[#ffd7ce]"
                  >
                    {normalizeApiError(
                      assignMutation.error ?? statusMutation.error,
                    ).message}
                  </div>
                ) : null}

                <div>
                  <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                    Actor &amp; time history
                  </p>
                  {detail.history.length === 0 ? (
                    <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                      No transitions recorded yet.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-1.5 text-xs">
                      {detail.history.map((h) => (
                        <li
                          key={h.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/20 px-3 py-2"
                        >
                          <span>
                            {h.fromStatus ?? 'CREATED'} → {h.toStatus} (by{' '}
                            {userMap.get(h.actorId) ?? h.actorId})
                          </span>
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            {formatDateTime(h.createdAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                    Comments (Public &amp; Internal)
                  </p>
                  {detail.comments.length === 0 ? (
                    <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                      No comments yet.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2 text-xs">
                      {detail.comments.map((c) => (
                        <li
                          key={c.id}
                          className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-medium text-white">
                              {c.authorName}
                            </span>
                            <div className="flex items-center gap-2">
                              <StatusBadge
                                tone={
                                  c.visibility === 'INTERNAL' ? 'brass' : 'teal'
                                }
                                label={c.visibility}
                              />
                              <span className="text-[11px] text-[var(--text-secondary)]">
                                {formatDateTime(c.createdAt)}
                              </span>
                            </div>
                          </div>
                          <p className="mt-1.5 whitespace-pre-wrap text-white/90">
                            {c.body}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {detail.complaint.status !== 'CLOSED' ? (
                  <form onSubmit={handleCommentSubmit} className="space-y-2.5">
                    <textarea
                      rows={2}
                      maxLength={5000}
                      aria-label="Staff comment body"
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      placeholder="Write a student-visible reply or internal staff note"
                      className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 text-xs text-white">
                        <input
                          type="checkbox"
                          checked={internalNote}
                          onChange={(e) => setInternalNote(e.target.checked)}
                        />
                        <span>Internal staff note (hidden from student)</span>
                      </label>
                      <button
                        type="submit"
                        disabled={commentMutation.isPending}
                        className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0b141a] disabled:opacity-50"
                      >
                        {commentMutation.isPending
                          ? 'Posting…'
                          : internalNote
                            ? 'Add internal note'
                            : 'Send public reply'}
                      </button>
                    </div>
                    {commentError || commentMutation.isError ? (
                      <div
                        role="alert"
                        className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-2.5 text-xs text-[#ffd7ce]"
                      >
                        {commentError ??
                          normalizeApiError(commentMutation.error).message}
                      </div>
                    ) : null}
                  </form>
                ) : null}
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
