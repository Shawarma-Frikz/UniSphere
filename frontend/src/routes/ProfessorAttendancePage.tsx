import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  LayoutDashboard,
  RefreshCw,
  ShieldAlert,
  Users,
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
  fetchProfessorTimetable,
  fetchSessionRoster,
  professorQueryKeys,
  recordSessionAttendance,
} from '../lib/professorApi';
import type { AttendanceStatusValue } from '../types/api';

const ATTENDANCE_STATUSES: AttendanceStatusValue[] = [
  'PRESENT',
  'ABSENT',
  'LATE',
  'EXCUSED',
];

const PROFESSOR_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.professor, icon: LayoutDashboard },
  { label: 'Assigned Courses', href: ROUTES.professorCourses, icon: BookOpen },
  { label: 'Course Roster', href: ROUTES.professorRoster, icon: Users },
  {
    label: 'Attendance',
    href: ROUTES.professorAttendance,
    icon: ClipboardCheck,
    active: true,
  },
  { label: 'Notifications', href: ROUTES.notifications, icon: Bell },
];

interface DraftRow {
  status: AttendanceStatusValue;
  note: string;
}

export function ProfessorAttendancePage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const [searchParams] = useSearchParams();
  const initialSessionId = searchParams.get('sessionId')?.trim() ?? '';
  const isProfessor = Boolean(isAuthenticated && user?.roles.includes('PROFESSOR'));

  const [selectedSessionId, setSelectedSessionId] = useState(initialSessionId);
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmedCount, setConfirmedCount] = useState<number | null>(null);

  useEffect(() => {
    if (initialSessionId) {
      setSelectedSessionId(initialSessionId);
    }
  }, [initialSessionId]);

  const timetableQuery = useQuery({
    queryKey: professorQueryKeys.timetable(0, 100),
    queryFn: ({ signal }) => fetchProfessorTimetable(0, 100, signal),
    enabled: isProfessor,
  });

  const sessions = timetableQuery.data?.content ?? [];
  const activeSessionId = selectedSessionId || sessions[0]?.id || '';

  const rosterQuery = useQuery({
    queryKey: professorQueryKeys.roster(activeSessionId || 'none'),
    queryFn: ({ signal }) => fetchSessionRoster(activeSessionId, signal),
    enabled: isProfessor && Boolean(activeSessionId),
  });

  useEffect(() => {
    setConfirmedCount(null);
    setValidationError(null);
    if (!rosterQuery.data) return;
    const next: Record<string, DraftRow> = {};
    for (const student of rosterQuery.data) {
      next[student.id] = { status: 'PRESENT', note: '' };
    }
    setDrafts(next);
  }, [activeSessionId, rosterQuery.data]);

  const submitMutation = useMutation({
    mutationFn: (records: Array<{ studentId: string; status: AttendanceStatusValue; note?: string }>) =>
      recordSessionAttendance(activeSessionId, { records }),
    onSuccess: (_data, variables) => {
      setConfirmedCount(variables.length);
      setValidationError(null);
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="PROFESSOR WORKSPACE"
        title="Restoring your session"
        description="Verifying your teaching assignment permissions."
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

  if (!user.roles.includes('PROFESSOR')) {
    return <Navigate to={ROUTES.unauthorized} replace />;
  }

  const roster = rosterQuery.data ?? [];
  const rosterError = rosterQuery.isError
    ? normalizeApiError(rosterQuery.error)
    : null;
  const isScopeForbidden =
    rosterError?.status === 403 || rosterError?.code === 'PROFESSOR_NOT_ASSIGNED';

  const submitError = submitMutation.isError
    ? normalizeApiError(submitMutation.error)
    : null;

  function handleMarkAll(status: AttendanceStatusValue) {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const student of roster) {
        next[student.id] = {
          status,
          note: prev[student.id]?.note ?? '',
        };
      }
      return next;
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    setConfirmedCount(null);

    if (!activeSessionId || isScopeForbidden) {
      setValidationError('Select an assigned session before submitting attendance.');
      return;
    }
    if (roster.length === 0) {
      setValidationError('Cannot submit attendance for an empty roster.');
      return;
    }

    const seenIds = new Set<string>();
    const records: Array<{
      studentId: string;
      status: AttendanceStatusValue;
      note?: string;
    }> = [];

    for (const student of roster) {
      if (seenIds.has(student.id)) {
        setValidationError('Each student may appear only once.');
        return;
      }
      seenIds.add(student.id);
      const entry = drafts[student.id] ?? { status: 'PRESENT', note: '' };
      if (!ATTENDANCE_STATUSES.includes(entry.status)) {
        setValidationError(`Choose a valid status for ${student.displayName}.`);
        return;
      }
      const trimmedNote = entry.note.trim();
      if (trimmedNote.length > 500) {
        setValidationError(`Note for ${student.displayName} exceeds 500 characters.`);
        return;
      }
      records.push({
        studentId: student.id,
        status: entry.status,
        ...(trimmedNote.length > 0 ? { note: trimmedNote } : {}),
      });
    }

    submitMutation.mutate(records);
  }

  return (
    <AppShell
      roleLabel="PROFESSOR"
      eyebrow="SESSION ATTENDANCE"
      title="Record attendance"
      navItems={PROFESSOR_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                ASSIGNED SESSION ATTENDANCE
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Record student attendance
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Only active sessions assigned to your account can accept attendance
                submissions.
              </p>
            </div>
            <StatusBadge tone="neutral" label={`${roster.length} students`} />
          </div>

          {sessions.length > 0 ? (
            <div className="mt-4">
              <label className="block max-w-xl">
                <span className="font-technical mb-1.5 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Assigned session
                </span>
                <select
                  aria-label="Select session for attendance"
                  value={activeSessionId}
                  onChange={(event) => setSelectedSessionId(event.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2.5 text-xs text-white focus:border-white/35 focus:outline-none"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.courseCode} · Sec {s.sectionCode} — {s.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
        </section>

        {confirmedCount !== null ? (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-2xl border border-[#72c6b4]/40 bg-[#0f2b27]/75 p-4 text-sm text-[#d4f7ef]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Attendance confirmed by server for {confirmedCount} enrolled student
              {confirmedCount === 1 ? '' : 's'}.
            </span>
          </div>
        ) : null}

        {!activeSessionId && !timetableQuery.isLoading ? (
          <section className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            <p className="font-medium text-white">
              No assigned sessions are scheduled for attendance recording.
            </p>
            <div className="mt-4">
              <ActionLink to={ROUTES.professorCourses} variant="secondary">
                View assigned courses
              </ActionLink>
            </div>
          </section>
        ) : rosterQuery.isLoading ? (
          <div className="glass-panel space-y-3 rounded-2xl p-6" aria-busy="true">
            <div className="h-14 animate-pulse rounded-xl border border-white/10 bg-white/5" />
            <div className="h-14 animate-pulse rounded-xl border border-white/10 bg-white/5" />
          </div>
        ) : rosterError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#f0836d]/40 bg-[#361613]/75 p-5 text-xs text-[#ffd7ce]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <StatusBadge
                  tone="clay"
                  label={
                    isScopeForbidden
                      ? '403 Assignment scope required'
                      : 'Session unavailable'
                  }
                />
              </div>
              {rosterError.requestId ? (
                <span className="font-technical text-[10px] text-white/65">
                  REQ / {rosterError.requestId}
                </span>
              ) : null}
            </div>
            <p className="mt-2.5 leading-relaxed">{rosterError.message}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {!isScopeForbidden ? (
                <button
                  type="button"
                  onClick={() => rosterQuery.refetch()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </button>
              ) : null}
              <ActionLink to={ROUTES.professorCourses} variant="secondary">
                Back to assigned courses
              </ActionLink>
            </div>
          </div>
        ) : roster.length === 0 ? (
          <section className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            <p className="font-medium text-white">
              No enrolled students in this session’s roster.
            </p>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="glass-panel space-y-4 rounded-2xl p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <h2 className="font-display text-lg font-medium text-white">
                Roster attendance sheet
              </h2>
              <button
                type="button"
                onClick={() => handleMarkAll('PRESENT')}
                className="rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs text-white hover:bg-white/10"
              >
                Mark all present
              </button>
            </div>

            <ul className="space-y-3">
              {roster.map((student) => {
                const row = drafts[student.id] ?? { status: 'PRESENT', note: '' };
                return (
                  <li
                    key={student.id}
                    className="grid gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-12 sm:items-center"
                  >
                    <div className="sm:col-span-4">
                      <p className="text-sm font-semibold text-white">
                        {student.displayName}
                      </p>
                      <p className="font-technical text-[11px] text-[var(--text-secondary)]">
                        {student.id}
                      </p>
                    </div>

                    <label className="sm:col-span-3">
                      <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                        Status
                      </span>
                      <select
                        aria-label={`Attendance status for ${student.displayName}`}
                        value={row.status}
                        onChange={(event) => {
                          const status = event.target
                            .value as AttendanceStatusValue;
                          setDrafts((prev) => ({
                            ...prev,
                            [student.id]: {
                              status,
                              note: prev[student.id]?.note ?? '',
                            },
                          }));
                        }}
                        className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white focus:border-white/35 focus:outline-none"
                      >
                        {ATTENDANCE_STATUSES.map((statusOption) => (
                          <option key={statusOption} value={statusOption}>
                            {statusOption}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="sm:col-span-5">
                      <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                        Optional note
                      </span>
                      <input
                        type="text"
                        maxLength={500}
                        aria-label={`Attendance note for ${student.displayName}`}
                        value={row.note}
                        onChange={(event) => {
                          const note = event.target.value;
                          setDrafts((prev) => ({
                            ...prev,
                            [student.id]: {
                              status: prev[student.id]?.status ?? 'PRESENT',
                              note,
                            },
                          }));
                        }}
                        placeholder="Optional note (max 500 chars)"
                        className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/35 focus:outline-none"
                      />
                    </label>
                  </li>
                );
              })}
            </ul>

            {validationError || submitError ? (
              <div
                role="alert"
                className="rounded-xl border border-[#f0836d]/40 bg-[#361613]/75 p-3.5 text-xs text-[#ffd7ce]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{validationError ?? submitError?.message}</span>
                  {submitError?.requestId ? (
                    <span className="font-technical text-[10px] text-white/65">
                      REQ / {submitError.requestId}
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={submitMutation.isPending}
                className="rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#0b141a] transition hover:bg-white/90 disabled:opacity-50"
              >
                {submitMutation.isPending
                  ? 'Saving attendance…'
                  : 'Submit attendance'}
              </button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
