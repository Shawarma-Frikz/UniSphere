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
  addComplaintComment,
  createComplaint,
  fetchComplaintDetail,
  fetchMyComplaints,
  studentQueryKeys,
} from '../lib/studentApi';
import type { ComplaintCategory } from '../types/api';

const PAGE_SIZE = 6;

const CATEGORIES: Array<{ value: ComplaintCategory; label: string }> = [
  { value: 'ACADEMIC', label: 'Academic' },
  { value: 'FACILITIES', label: 'Facilities' },
  { value: 'TECHNICAL', label: 'Technical' },
  { value: 'SAFETY', label: 'Safety' },
  { value: 'OTHER', label: 'Other' },
];

const STUDENT_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.student, icon: LayoutDashboard },
  { label: 'Course catalogue', href: ROUTES.catalogue, icon: Compass },
  { label: 'Enroll', href: ROUTES.enroll, icon: BookOpen },
  { label: 'My courses', href: ROUTES.enrollments, icon: CalendarClock },
  { label: 'Timetable', href: ROUTES.studentTimetable, icon: CalendarClock },
  { label: 'Attendance', href: ROUTES.studentAttendance, icon: ClipboardList },
  { label: 'Grades', href: ROUTES.studentGrades, icon: GraduationCap },
  { label: 'Reservations', href: ROUTES.studentReservations, icon: MapPin },
  {
    label: 'Complaints',
    href: ROUTES.studentComplaints,
    icon: MessageSquareWarning,
    active: true,
  },
  { label: 'Notifications', href: ROUTES.notifications, icon: Bell },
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

export function StudentComplaintsPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();
  const isStudent = Boolean(isAuthenticated && user?.roles.includes('STUDENT'));

  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [category, setCategory] = useState<ComplaintCategory>('ACADEMIC');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [commentBody, setCommentBody] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);

  const complaintsQuery = useQuery({
    queryKey: studentQueryKeys.complaints(page, PAGE_SIZE),
    queryFn: ({ signal }) => fetchMyComplaints(page, PAGE_SIZE, signal),
    enabled: isStudent,
  });

  const detailQuery = useQuery({
    queryKey: studentQueryKeys.complaintDetail(selectedId ?? 'none'),
    queryFn: ({ signal }) => fetchComplaintDetail(selectedId!, signal),
    enabled: isStudent && Boolean(selectedId),
  });

  const createMutation = useMutation({
    mutationFn: createComplaint,
    onSuccess: (created) => {
      setFeedback(`Complaint ${created.ticketCode} submitted.`);
      setFormError(null);
      setTitle('');
      setDescription('');
      setSelectedId(created.id);
      void queryClient.invalidateQueries({ queryKey: ['student', 'complaints'] });
    },
  });

  const commentMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) =>
      addComplaintComment(id, body),
    onSuccess: () => {
      setCommentBody('');
      setCommentError(null);
      if (selectedId) {
        void queryClient.invalidateQueries({
          queryKey: studentQueryKeys.complaintDetail(selectedId),
        });
      }
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="STUDENT WORKSPACE"
        title="Restoring your session"
        description="Verifying your student complaint access."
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

  function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFeedback(null);

    if (!title.trim()) {
      setFormError('Enter a concise subject for your complaint.');
      return;
    }
    if (!description.trim()) {
      setFormError('Describe the issue so staff can investigate.');
      return;
    }

    createMutation.mutate({
      category,
      title: title.trim(),
      description: description.trim(),
    });
  }

  function handleCommentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCommentError(null);
    if (!selectedId) return;
    if (!commentBody.trim()) {
      setCommentError('Enter a reply before submitting.');
      return;
    }
    commentMutation.mutate({ id: selectedId, body: commentBody.trim() });
  }

  const tickets = complaintsQuery.data?.content ?? [];
  const totalPages = complaintsQuery.data?.totalPages ?? 0;
  const detail = detailQuery.data;

  return (
    <AppShell
      roleLabel="STUDENT"
      eyebrow="PRIVATE SUPPORT & REQUESTS"
      title="Complaints & requests"
      navItems={STUDENT_NAV}
    >
      <div className="space-y-6">
        {feedback ? (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-2xl border border-[#72c6b4]/40 bg-[#0f2b27]/75 p-4 text-sm text-[#d4f7ef]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{feedback}</span>
          </div>
        ) : null}

        <section
          aria-label="Submit a complaint"
          className="glass-panel rounded-2xl p-5 sm:p-6"
        >
          <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
            NEW TICKET
          </p>
          <h1 className="font-display mt-1 text-xl font-medium text-white">
            Submit a complaint or support request
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Tickets are private to your account and assigned staff. File uploads are
            not supported by the current API—include any reference details in your
            description.
          </p>

          <form onSubmit={handleCreateSubmit} className="mt-4 grid gap-3 sm:grid-cols-12">
            <label className="sm:col-span-4">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                Category
              </span>
              <select
                aria-label="Complaint category"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as ComplaintCategory)
                }
                className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white focus:border-white/35 focus:outline-none"
              >
                {CATEGORIES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="sm:col-span-8">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                Subject
              </span>
              <input
                type="text"
                maxLength={160}
                aria-label="Complaint title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Brief summary of the issue"
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/35 focus:outline-none"
              />
            </label>

            <label className="sm:col-span-12">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                Description
              </span>
              <textarea
                rows={3}
                maxLength={10000}
                aria-label="Complaint description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Provide clear details, dates, and location or course context"
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/35 focus:outline-none"
              />
            </label>

            {formError || createMutation.isError ? (
              <div
                role="alert"
                className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-3 text-xs text-[#ffd7ce] sm:col-span-12"
              >
                {formError ?? normalizeApiError(createMutation.error).message}
              </div>
            ) : null}

            <div className="sm:col-span-12">
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0b141a] transition hover:bg-white/90 disabled:opacity-50"
              >
                {createMutation.isPending ? 'Submitting…' : 'Submit complaint'}
              </button>
            </div>
          </form>
        </section>

        <div className="grid gap-6 lg:grid-cols-12">
          <section
            aria-label="My complaint tickets"
            className="glass-panel rounded-2xl p-5 lg:col-span-5"
          >
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="font-display text-lg font-medium text-white">
                My tickets
              </h2>
              <StatusBadge
                tone="neutral"
                label={`${complaintsQuery.data?.totalElements ?? 0} total`}
              />
            </div>

            {complaintsQuery.isLoading ? (
              <div className="space-y-2.5" aria-busy="true">
                <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-white/5" />
              </div>
            ) : complaintsQuery.isError ? (
              <div
                role="alert"
                className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-4 text-xs text-[#ffd7ce]"
              >
                <p>{normalizeApiError(complaintsQuery.error).message}</p>
                <button
                  type="button"
                  onClick={() => complaintsQuery.refetch()}
                  className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] text-white"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Retry
                </button>
              </div>
            ) : tickets.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                You have not submitted any complaints yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {tickets.map((ticket) => {
                  const isSelected = selectedId === ticket.id;
                  return (
                    <li key={ticket.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(ticket.id)}
                        aria-pressed={isSelected}
                        className={`w-full rounded-xl border p-3.5 text-left transition ${
                          isSelected
                            ? 'border-[var(--accent-mist)]/60 bg-white/[0.09]'
                            : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-technical text-[10px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                              {ticket.ticketCode} · {ticket.category}
                            </p>
                            <h3 className="mt-0.5 text-sm font-semibold text-white">
                              {ticket.title}
                            </h3>
                          </div>
                          <StatusBadge
                            tone={complaintTone(ticket.status)}
                            label={ticket.status}
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                          Updated {formatDateTime(ticket.updatedAt)}
                        </p>
                      </button>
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
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 text-xs text-white disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page + 1 >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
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
            aria-label="Complaint details, history, and replies"
            className="glass-panel rounded-2xl p-5 lg:col-span-7"
          >
            <h2 className="font-display border-b border-white/10 pb-3 text-lg font-medium text-white">
              Ticket thread &amp; status history
            </h2>

            {!selectedId ? (
              <p className="mt-4 text-sm text-[var(--text-secondary)]">
                Select one of your tickets to view its status history, staff replies,
                and comment thread.
              </p>
            ) : detailQuery.isLoading ? (
              <div className="mt-4 space-y-3" aria-busy="true">
                <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-white/5" />
              </div>
            ) : detailQuery.isError ? (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-4 text-xs text-[#ffd7ce]"
              >
                {normalizeApiError(detailQuery.error).message}
              </div>
            ) : detail ? (
              <div className="mt-4 space-y-5">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-technical text-[11px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                        {detail.complaint.ticketCode} · {detail.complaint.category}
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-white">
                        {detail.complaint.title}
                      </h3>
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

                <div>
                  <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                    Status history
                  </p>
                  {detail.history.length === 0 ? (
                    <p className="mt-2 text-xs text-[var(--text-secondary)]">
                      No status transitions recorded yet.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-1.5 text-xs text-white/85">
                      {detail.history.map((h) => (
                        <li
                          key={h.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/20 px-3 py-2"
                        >
                          <span>
                            {h.fromStatus ?? 'CREATED'} → {h.toStatus}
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
                    Comments &amp; staff replies
                  </p>
                  {detail.comments.length === 0 ? (
                    <p className="mt-2 text-xs text-[var(--text-secondary)]">
                      No comments on this ticket yet.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {detail.comments.map((comment) => {
                        const isStaffReply = comment.authorId !== user.id;
                        return (
                          <li
                            key={comment.id}
                            className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium text-white">
                                {comment.authorName}{' '}
                                <span className="text-[11px] font-normal text-[var(--accent-mist)]">
                                  ({isStaffReply ? 'Staff reply' : 'You'})
                                </span>
                              </span>
                              <span className="text-[11px] text-[var(--text-secondary)]">
                                {formatDateTime(comment.createdAt)}
                              </span>
                            </div>
                            <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-white/90">
                              {comment.body}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {detail.complaint.status !== 'CLOSED' ? (
                  <form onSubmit={handleCommentSubmit} className="space-y-2.5">
                    <label className="block">
                      <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                        Add a reply
                      </span>
                      <textarea
                        rows={2}
                        maxLength={5000}
                        aria-label="Reply to complaint"
                        value={commentBody}
                        onChange={(event) => setCommentBody(event.target.value)}
                        placeholder="Write a follow-up note for assigned staff"
                        className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/35 focus:outline-none"
                      />
                    </label>
                    {commentError || commentMutation.isError ? (
                      <div
                        role="alert"
                        className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-2.5 text-xs text-[#ffd7ce]"
                      >
                        {commentError ??
                          normalizeApiError(commentMutation.error).message}
                      </div>
                    ) : null}
                    <button
                      type="submit"
                      disabled={commentMutation.isPending}
                      className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0b141a] transition hover:bg-white/90 disabled:opacity-50"
                    >
                      {commentMutation.isPending ? 'Posting…' : 'Post reply'}
                    </button>
                  </form>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)]">
                    This ticket is closed and can no longer receive new comments.
                  </p>
                )}
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
