import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  Lock,
  Megaphone,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { StatusBadge } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchOfferingGradebook,
  fetchPublicOfferingsBatch,
  professorQueryKeys,
  publishOfferingGrades,
  saveOfferingAssessments,
  saveOfferingDraftGrades,
} from '../lib/professorApi';

const PROFESSOR_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.professor, icon: LayoutDashboard },
  { label: 'Assigned Courses', href: ROUTES.professorCourses, icon: BookOpen },
  { label: 'Course Roster', href: ROUTES.professorRoster, icon: Users },
  { label: 'Attendance', href: ROUTES.professorAttendance, icon: ClipboardCheck },
  {
    label: 'Grade Entry',
    href: ROUTES.professorGrades,
    icon: GraduationCap,
    active: true,
  },
  {
    label: 'Announcements',
    href: ROUTES.professorCommunications,
    icon: Megaphone,
  },
  { label: 'Notifications', href: ROUTES.notifications, icon: Bell },
];

interface EditableAssessment {
  id?: string;
  title: string;
  weightPercent: string;
}

export function ProfessorGradesPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();
  const isProfessor = Boolean(isAuthenticated && user?.roles.includes('PROFESSOR'));
  const [selectedOfferingId, setSelectedOfferingId] = useState('');
  const [assessmentsDraft, setAssessmentsDraft] = useState<EditableAssessment[]>([]);
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, Record<string, string>>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);

  const offeringsQuery = useQuery({
    queryKey: professorQueryKeys.offerings(0, 100),
    queryFn: ({ signal }) => fetchPublicOfferingsBatch(0, 100, signal),
    enabled: isProfessor,
  });

  const assignedOfferings = useMemo(() => {
    if (!offeringsQuery.data || !user) return [];
    return offeringsQuery.data.content.filter(
      (offering) => !offering.archivedAt && offering.professorIds.includes(user.id),
    );
  }, [offeringsQuery.data, user]);

  const activeOfferingId = selectedOfferingId || assignedOfferings[0]?.id || '';

  const gradebookQuery = useQuery({
    queryKey: professorQueryKeys.gradebook(activeOfferingId || 'none'),
    queryFn: ({ signal }) => fetchOfferingGradebook(activeOfferingId, signal),
    enabled: isProfessor && Boolean(activeOfferingId),
  });

  useEffect(() => {
    const gb = gradebookQuery.data;
    if (!gb) return;
    setAssessmentsDraft(
      gb.assessments.length > 0
        ? gb.assessments.map((a) => ({
            id: a.id,
            title: a.title,
            weightPercent: String(a.weightPercent),
          }))
        : [{ title: 'Final Exam', weightPercent: '100' }],
    );
    const nextScores: Record<string, Record<string, string>> = {};
    const nextNotes: Record<string, string> = {};
    for (const student of gb.students) {
      const map: Record<string, string> = {};
      for (const s of student.scores) {
        map[s.assessmentId] = s.score !== null ? String(s.score) : '';
      }
      nextScores[student.enrollmentId] = map;
      nextNotes[student.enrollmentId] = student.note ?? '';
    }
    setScoreDrafts(nextScores);
    setNoteDrafts(nextNotes);
  }, [gradebookQuery.data]);

  const assessmentsMutation = useMutation({
    mutationFn: (payload: Parameters<typeof saveOfferingAssessments>[1]) =>
      saveOfferingAssessments(activeOfferingId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        professorQueryKeys.gradebook(activeOfferingId),
        updated,
      );
      setClientError(null);
      setFeedback('Assessment structure saved.');
    },
  });

  const saveDraftsMutation = useMutation({
    mutationFn: (payload: Parameters<typeof saveOfferingDraftGrades>[1]) =>
      saveOfferingDraftGrades(activeOfferingId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        professorQueryKeys.gradebook(activeOfferingId),
        updated,
      );
      setClientError(null);
      setFeedback('Draft grades saved (hidden from students until published).');
    },
  });

  const publishMutation = useMutation({
    mutationFn: () => publishOfferingGrades(activeOfferingId),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        professorQueryKeys.gradebook(activeOfferingId),
        updated,
      );
      setClientError(null);
      setFeedback(
        'Grades published to students and locked against further edits.',
      );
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

  const gradebook = gradebookQuery.data;
  const hasPublished = Boolean(
    gradebook?.students.some((s) => s.gradeStatus === 'PUBLISHED'),
  );
  const draftWeightTotal = assessmentsDraft.reduce((acc, item) => {
    const parsed = Number.parseInt(item.weightPercent, 10);
    return acc + (Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
  }, 0);

  const activeError =
    assessmentsMutation.error ??
    saveDraftsMutation.error ??
    publishMutation.error ??
    gradebookQuery.error;
  const normalizedError = activeError ? normalizeApiError(activeError) : null;

  function handleSaveAssessments() {
    setFeedback(null);
    setClientError(null);
    if (assessmentsDraft.length === 0) {
      setClientError('Add at least one assessment.');
      return;
    }
    const items = [];
    for (const item of assessmentsDraft) {
      const title = item.title.trim();
      const weight = Number.parseInt(item.weightPercent, 10);
      if (!title) {
        setClientError('Every assessment must have a title.');
        return;
      }
      if (!Number.isInteger(weight) || weight < 1 || weight > 100) {
        setClientError('Each assessment weight must be between 1 and 100%.');
        return;
      }
      items.push({ id: item.id, title, weightPercent: weight });
    }
    if (draftWeightTotal > 100) {
      setClientError('Total assessment weights cannot exceed 100%.');
      return;
    }
    assessmentsMutation.mutate({ assessments: items });
  }

  function handleSaveDrafts() {
    if (!gradebook) return;
    setFeedback(null);
    setClientError(null);
    const gradesPayload = [];
    for (const student of gradebook.students) {
      if (student.gradeStatus === 'PUBLISHED') continue;
      const rowScores = scoreDrafts[student.enrollmentId] ?? {};
      const scores = [];
      for (const assessment of gradebook.assessments) {
        const raw = (rowScores[assessment.id] ?? '').trim();
        if (!raw) continue;
        const val = Number(raw);
        if (Number.isNaN(val) || val < 0 || val > 20) {
          setClientError(
            `Invalid score for ${student.studentDisplayName} (${assessment.title}): must be between 0 and 20.`,
          );
          return;
        }
        scores.push({ assessmentId: assessment.id, score: val });
      }
      const note = (noteDrafts[student.enrollmentId] ?? '').trim();
      if (scores.length > 0 || note.length > 0) {
        gradesPayload.push({
          enrollmentId: student.enrollmentId,
          scores,
          note: note || null,
        });
      }
    }
    if (gradesPayload.length === 0) {
      setClientError('Enter at least one score (0–20) before saving drafts.');
      return;
    }
    saveDraftsMutation.mutate({ grades: gradesPayload });
  }

  return (
    <AppShell
      roleLabel="PROFESSOR"
      eyebrow="ASSESSMENT & GRADING (0–20 SCALE)"
      title="Grade entry"
      navItems={PROFESSOR_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                ASSIGNED OFFERING GRADEBOOK
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Assessments, draft scores, and publishing
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
                Configure weighted assessments (0–20 scale), save draft grades
                privately, and publish finalized results when weights total 100%.
              </p>
            </div>
            <StatusBadge
              tone={hasPublished ? 'teal' : 'brass'}
              label={hasPublished ? 'Published grades locked' : 'Draft mode'}
            />
          </div>

          <div className="mt-5 flex flex-wrap items-end gap-4">
            <div className="min-w-[260px] flex-1">
              <label
                htmlFor="grade-offering-select"
                className="font-technical block text-[11px] tracking-[0.1em] text-[var(--text-muted)] uppercase"
              >
                Assigned course offering
              </label>
              <select
                id="grade-offering-select"
                value={activeOfferingId}
                onChange={(e) => {
                  setSelectedOfferingId(e.target.value);
                  setFeedback(null);
                  setClientError(null);
                }}
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#0c1d24] px-3 py-2 text-sm text-white focus:border-[var(--accent-teal)] focus:outline-none"
              >
                {assignedOfferings.length === 0 ? (
                  <option value="">No assigned offerings</option>
                ) : (
                  assignedOfferings.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.courseCode} · {o.courseTitle} (Sec {o.sectionCode} ·{' '}
                      {o.semesterName})
                    </option>
                  ))
                )}
              </select>
            </div>
            {activeOfferingId ? (
              <button
                type="button"
                onClick={() => void gradebookQuery.refetch()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/14"
              >
                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                Refresh gradebook
              </button>
            ) : null}
          </div>
        </section>

        {feedback ? (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-xl border border-[#2dd4bf]/35 bg-[#102c30]/75 px-4 py-3 text-xs text-[#ccfbf1]"
          >
            <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        ) : null}

        {clientError || normalizedError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[#f87171]/35 bg-[#36151a]/70 px-4 py-3 text-xs text-[#fecaca]"
          >
            <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium text-white">
                {clientError ?? normalizedError?.message}
              </p>
              {normalizedError?.requestId ? (
                <p className="font-technical mt-1 text-[10px] text-[#fca5a5]">
                  REQ / {normalizedError.requestId}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {!activeOfferingId ? (
          <div className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            No active offerings are assigned to your professor account.
          </div>
        ) : gradebookQuery.isLoading ? (
          <div className="glass-panel rounded-2xl p-6 text-sm text-[var(--text-secondary)]">
            Loading gradebook…
          </div>
        ) : gradebook ? (
          <>
            <section className="glass-panel rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-medium text-white">
                    Weighted assessments
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    Total configured weight: <strong>{draftWeightTotal}%</strong>{' '}
                    (must equal 100% before publishing).
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={hasPublished || assessmentsMutation.isPending}
                    onClick={() =>
                      setAssessmentsDraft((prev) => [
                        ...prev,
                        { title: '', weightPercent: '20' },
                      ])
                    }
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/14 disabled:opacity-50"
                  >
                    <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                    Add assessment
                  </button>
                  <button
                    type="button"
                    disabled={hasPublished || assessmentsMutation.isPending}
                    onClick={handleSaveAssessments}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0b1f26] hover:bg-white/90 disabled:opacity-50"
                  >
                    {assessmentsMutation.isPending
                      ? 'Saving…'
                      : 'Save assessments'}
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {assessmentsDraft.map((item, index) => (
                  <div
                    key={item.id ?? `new-${index}`}
                    className="flex items-end gap-2 rounded-xl border border-white/12 bg-white/4 p-3"
                  >
                    <div className="flex-1">
                      <label className="font-technical block text-[10px] text-[var(--text-muted)] uppercase">
                        Title
                      </label>
                      <input
                        type="text"
                        disabled={hasPublished}
                        value={item.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAssessmentsDraft((prev) =>
                            prev.map((row, idx) =>
                              idx === index ? { ...row, title: val } : row,
                            ),
                          );
                        }}
                        placeholder="e.g. Midterm"
                        className="mt-1 w-full rounded-lg border border-white/15 bg-[#0c1d24] px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
                      />
                    </div>
                    <div className="w-20">
                      <label className="font-technical block text-[10px] text-[var(--text-muted)] uppercase">
                        Weight %
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        disabled={hasPublished}
                        value={item.weightPercent}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAssessmentsDraft((prev) =>
                            prev.map((row, idx) =>
                              idx === index ? { ...row, weightPercent: val } : row,
                            ),
                          );
                        }}
                        className="mt-1 w-full rounded-lg border border-white/15 bg-[#0c1d24] px-2 py-1.5 text-xs text-white disabled:opacity-50"
                      />
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${item.title || 'assessment'}`}
                      disabled={hasPublished || assessmentsDraft.length <= 1}
                      onClick={() =>
                        setAssessmentsDraft((prev) =>
                          prev.filter((_, idx) => idx !== index),
                        )
                      }
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 text-white/70 hover:bg-white/10 disabled:opacity-40"
                    >
                      <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className="glass-panel rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-medium text-white">
                    Enrolled students ({gradebook.students.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    Enter scores on a 0–20 scale. Draft grades stay hidden from
                    students until published.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={
                      gradebook.assessments.length === 0 ||
                      saveDraftsMutation.isPending
                    }
                    onClick={handleSaveDrafts}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-white/15 disabled:opacity-50"
                  >
                    {saveDraftsMutation.isPending ? 'Saving…' : 'Save drafts'}
                  </button>
                  <button
                    type="button"
                    disabled={
                      gradebook.totalWeightPercent !== 100 ||
                      publishMutation.isPending
                    }
                    onClick={() => {
                      setFeedback(null);
                      setClientError(null);
                      publishMutation.mutate();
                    }}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#2dd4bf] px-3.5 py-1.5 text-xs font-semibold text-[#062226] hover:bg-[#5eead4] disabled:opacity-50"
                  >
                    <Send aria-hidden="true" className="h-3.5 w-3.5" />
                    {publishMutation.isPending ? 'Publishing…' : 'Publish grades'}
                  </button>
                </div>
              </div>

              {gradebook.students.length === 0 ? (
                <p className="mt-4 text-sm text-[var(--text-secondary)]">
                  No students are currently enrolled in this offering.
                </p>
              ) : gradebook.assessments.length === 0 ? (
                <p className="mt-4 text-sm text-[var(--text-secondary)]">
                  Save your assessment structure above before entering student
                  scores.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/12 text-[var(--text-muted)] uppercase">
                        <th className="py-2.5 pr-3">Student</th>
                        {gradebook.assessments.map((a) => (
                          <th key={a.id} className="px-2 py-2.5">
                            {a.title} ({a.weightPercent}%)
                          </th>
                        ))}
                        <th className="px-2 py-2.5">Final (/20)</th>
                        <th className="px-2 py-2.5">Status</th>
                        <th className="py-2.5 pl-2">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8">
                      {gradebook.students.map((student) => {
                        const locked = student.gradeStatus === 'PUBLISHED';
                        return (
                          <tr key={student.enrollmentId}>
                            <td className="py-3 pr-3 font-medium text-white">
                              {student.studentDisplayName}
                            </td>
                            {gradebook.assessments.map((a) => (
                              <td key={a.id} className="px-2 py-3">
                                <input
                                  type="number"
                                  min={0}
                                  max={20}
                                  step="0.25"
                                  aria-label={`${student.studentDisplayName} ${a.title}`}
                                  disabled={locked}
                                  value={
                                    scoreDrafts[student.enrollmentId]?.[a.id] ?? ''
                                  }
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setScoreDrafts((prev) => ({
                                      ...prev,
                                      [student.enrollmentId]: {
                                        ...(prev[student.enrollmentId] ?? {}),
                                        [a.id]: val,
                                      },
                                    }));
                                  }}
                                  className="w-20 rounded-lg border border-white/15 bg-[#0c1d24] px-2 py-1 text-xs text-white disabled:opacity-60"
                                />
                              </td>
                            ))}
                            <td className="font-technical px-2 py-3 text-white">
                              {student.finalScore !== null
                                ? `${student.finalScore.toFixed(2)}`
                                : '—'}
                            </td>
                            <td className="px-2 py-3">
                              {locked ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#2dd4bf]/35 bg-[#102c30] px-2.5 py-0.5 text-[11px] text-[#99f6e4]">
                                  <Lock aria-hidden="true" className="h-3 w-3" />
                                  Published
                                </span>
                              ) : (
                                <StatusBadge
                                  tone={
                                    student.gradeStatus === 'DRAFT'
                                      ? 'brass'
                                      : 'neutral'
                                  }
                                  label={student.gradeStatus}
                                />
                              )}
                            </td>
                            <td className="py-3 pl-2">
                              <input
                                type="text"
                                disabled={locked}
                                aria-label={`Note for ${student.studentDisplayName}`}
                                value={noteDrafts[student.enrollmentId] ?? ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setNoteDrafts((prev) => ({
                                    ...prev,
                                    [student.enrollmentId]: val,
                                  }));
                                }}
                                placeholder="Optional note"
                                className="w-36 rounded-lg border border-white/15 bg-[#0c1d24] px-2 py-1 text-xs text-white disabled:opacity-60"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
