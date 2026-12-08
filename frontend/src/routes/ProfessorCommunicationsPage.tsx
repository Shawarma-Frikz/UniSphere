import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileUp,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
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
  archiveOfferingMaterial,
  fetchProfessorAnnouncements,
  fetchPublicOfferingsBatch,
  professorQueryKeys,
  publishOfferingAnnouncement,
  uploadOfferingMaterial,
} from '../lib/professorApi';
import {
  courseMaterialQueryKeys,
  downloadCourseMaterial,
  fetchOfferingMaterials,
} from '../lib/courseCommunicationsApi';
import type { Offering } from '../types/api';

const PAGE_SIZE = 10;

const PROFESSOR_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.professor, icon: LayoutDashboard },
  { label: 'Assigned Courses', href: ROUTES.professorCourses, icon: BookOpen },
  { label: 'Course Roster', href: ROUTES.professorRoster, icon: Users },
  { label: 'Attendance', href: ROUTES.professorAttendance, icon: ClipboardCheck },
  { label: 'Grade Entry', href: ROUTES.professorGrades, icon: GraduationCap },
  {
    label: 'Announcements',
    href: ROUTES.professorCommunications,
    icon: Megaphone,
    active: true,
  },
  { label: 'Notifications', href: ROUTES.notifications, icon: Bell },
];

const fieldClass =
  'mt-1.5 w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:border-(--accent-mist)';

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

function sectionName(offering: Offering): string {
  return `${offering.courseCode} · Section ${offering.sectionCode}`;
}

function OfferingCommunicationTools({ offering }: { offering: Offering }) {
  const queryClient = useQueryClient();
  const [fileError, setFileError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const materialsQuery = useQuery({
    queryKey: courseMaterialQueryKeys.offering(offering.id),
    queryFn: ({ signal }) => fetchOfferingMaterials(offering.id, signal),
  });

  const announcementMutation = useMutation({
    mutationFn: (payload: { title: string; body: string; sendEmail: boolean }) =>
      publishOfferingAnnouncement(offering.id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['professor', 'announcements'] });
    },
  });
  const uploadMutation = useMutation({
    mutationFn: (payload: { title: string; description: string; file: File }) =>
      uploadOfferingMaterial(offering.id, payload.title, payload.description, payload.file),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: courseMaterialQueryKeys.offering(offering.id),
      });
    },
  });
  const archiveMutation = useMutation({
    mutationFn: (materialId: string) => archiveOfferingMaterial(offering.id, materialId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: courseMaterialQueryKeys.offering(offering.id),
      });
    },
  });

  function submitAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    announcementMutation.mutate(
      {
        title: String(data.get('title') ?? ''),
        body: String(data.get('body') ?? ''),
        sendEmail: data.get('sendEmail') === 'on',
      },
      { onSuccess: () => form.reset() },
    );
  }

  function submitMaterial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFileError(null);
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get('file');
    if (!(file instanceof File) || file.size === 0) {
      setFileError('Choose a file to upload.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setFileError('Files must be 25 MB or smaller.');
      return;
    }
    uploadMutation.mutate(
      {
        title: String(data.get('title') ?? ''),
        description: String(data.get('description') ?? ''),
        file,
      },
      { onSuccess: () => form.reset() },
    );
  }

  async function download(id: string, filename: string) {
    setDownloadError(null);
    try {
      await downloadCourseMaterial(id, filename);
    } catch (error) {
      setDownloadError(normalizeApiError(error).message);
    }
  }

  return (
    <article className="rounded-2xl border border-white/10 bg-white/2.5 p-4 sm:p-5">
      <div className="mb-4">
        <p className="font-technical text-[10px] tracking-widest text-(--text-secondary) uppercase">
          {sectionName(offering)} · {offering.semesterName}
        </p>
        <h3 className="mt-1 text-base font-semibold text-white">
          {offering.courseTitle}
        </h3>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <form
          onSubmit={submitAnnouncement}
          className="space-y-3 rounded-xl border border-white/10 bg-black/10 p-4"
        >
          <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Megaphone className="h-4 w-4 text-(--text-secondary)" aria-hidden="true" />
            Publish section announcement
          </h4>
          <label className="block text-xs text-(--text-secondary)">
            Title
            <input name="title" required maxLength={180} className={fieldClass} />
          </label>
          <label className="block text-xs text-(--accent-mist)">
            Message
            <textarea name="body" required maxLength={5000} rows={3} className={fieldClass} />
          </label>
          <label className="flex items-center gap-2 text-xs text-(--text-secondary)">
            <input name="sendEmail" type="checkbox" className="text-(--accent-mist)" />
            Also email enrolled students who allow email notifications
          </label>
          {announcementMutation.isError ? (
            <p role="alert" className="text-xs text-[#ffd7ce]">
              {normalizeApiError(announcementMutation.error).message}
            </p>
          ) : announcementMutation.isSuccess ? (
            <p role="status" className="text-xs text-[#a6e3d5]">
              Announcement sent to students enrolled in this section.
            </p>
          ) : null}
          <button
            type="submit"
            disabled={announcementMutation.isPending}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl text-(--text-secondary) px-4 py-2 text-xs font-semibold text-[#071417] disabled:opacity-50"
          >
            <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
            {announcementMutation.isPending ? 'Publishing…' : 'Publish announcement'}
          </button>
        </form>

        <div className="space-y-4 rounded-xl border border-white/10 bg-black/10 p-4">
          <form onSubmit={submitMaterial} className="space-y-3">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
              <FileUp className="h-4 w-4 text-(--accent-mist)" aria-hidden="true" />
              Share course material
            </h4>
            <label className="block text-xs text-(--text-secondary)">
              Material title
              <input name="title" required maxLength={180} className={fieldClass} />
            </label>
            <label className="block text-xs text-(--text-secondary)">
              Description <span className="opacity-70">(optional)</span>
              <textarea name="description" maxLength={1000} rows={2} className={fieldClass} />
            </label>
            <label className="block text-xs text-(--text-secondary)">
              File
              <input
                name="file"
                required
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png"
                className={`${fieldClass} file:mr-3 file:rounded-md file:border file:border-white/15 file:bg-white/10 file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white`}
              />
            </label>
            <p className="text-[11px] text-(--text-secondary)">
              PDF, Office, CSV, text, PNG or JPEG · up to 25 MB
            </p>
            {fileError ? <p role="alert" className="text-xs text-[#ffd7ce]">{fileError}</p> : null}
            {uploadMutation.isError ? (
              <p role="alert" className="text-xs text-[#ffd7ce]">
                {normalizeApiError(uploadMutation.error).message}
              </p>
            ) : uploadMutation.isSuccess ? (
              <p role="status" className="text-xs text-[#a6e3d5]">
                Material is now available to enrolled students.
              </p>
            ) : null}
            <button
              type="submit"
              disabled={uploadMutation.isPending}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              {uploadMutation.isPending ? 'Uploading…' : 'Upload material'}
            </button>
          </form>

          <div className="border-t border-white/10 pt-3">
            <h4 className="text-xs font-semibold text-white">Shared materials</h4>
            {materialsQuery.isPending ? (
              <p className="mt-2 text-xs text-(--text-secondary)">Loading materials…</p>
            ) : materialsQuery.isError ? (
              <p role="alert" className="mt-2 text-xs text-[#ffd7ce]">
                {normalizeApiError(materialsQuery.error).message}
              </p>
            ) : materialsQuery.data.length === 0 ? (
              <p className="mt-2 text-xs text-(--text-secondary)">No materials shared yet.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {materialsQuery.data.map((material) => (
                  <li
                    key={material.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-white">{material.title}</p>
                      <p className="truncate text-[10px] text-(--text-secondary)">
                        {material.originalFilename}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Download ${material.title}`}
                        onClick={() => void download(material.id, material.originalFilename)}
                        className="rounded-lg p-2 text-white/80 hover:bg-white/10"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Archive ${material.title}`}
                        disabled={archiveMutation.isPending}
                        onClick={() => archiveMutation.mutate(material.id)}
                        className="rounded-lg p-2 text-white/80 hover:bg-white/10 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {archiveMutation.isError ? (
              <p role="alert" className="mt-2 text-xs text-[#ffd7ce]">
                {normalizeApiError(archiveMutation.error).message}
              </p>
            ) : null}
            {downloadError ? <p role="alert" className="mt-2 text-xs text-[#ffd7ce]">{downloadError}</p> : null}
          </div>
        </div>
      </div>
    </article>
  );
}

export function ProfessorCommunicationsPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const isProfessor = Boolean(isAuthenticated && user?.roles.includes('PROFESSOR'));
  const [page, setPage] = useState(0);

  const offeringsQuery = useQuery({
    queryKey: professorQueryKeys.offerings(0, 100),
    queryFn: ({ signal }) => fetchPublicOfferingsBatch(0, 100, signal),
    enabled: isProfessor,
  });

  const announcementsQuery = useQuery({
    queryKey: professorQueryKeys.announcements(page, PAGE_SIZE),
    queryFn: ({ signal }) => fetchProfessorAnnouncements(page, PAGE_SIZE, signal),
    enabled: isProfessor,
  });

  const assignedOfferings = useMemo(() => {
    if (!offeringsQuery.data || !user) return [];
    return offeringsQuery.data.content.filter(
      (offering) => !offering.archivedAt && offering.professorIds.includes(user.id),
    );
  }, [offeringsQuery.data, user]);

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="PROFESSOR WORKSPACE"
        title="Restoring your session"
        description="Verifying your teaching assignment permissions."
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

  if (!user.roles.includes('PROFESSOR')) {
    return <Navigate to={ROUTES.unauthorized} replace />;
  }

  const announcements = announcementsQuery.data?.content ?? [];
  const totalPages = announcementsQuery.data?.totalPages ?? 0;
  const offeringLabels = new Map(
    assignedOfferings.map((offering) => [offering.id, sectionName(offering)]),
  );

  return (
    <AppShell
      roleLabel="PROFESSOR"
      eyebrow="COURSE COMMUNICATION"
      title="Announcements & materials"
      navItems={PROFESSOR_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-(--accent-mist) uppercase">
                ASSIGNED TEACHING SCOPE
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Course announcements &amp; materials
              </h1>
              <p className="mt-1.5 max-w-3xl text-sm text-(--text-secondary)">
                Publish updates and share files with the students enrolled in each
                section you teach. Notifications are delivered only to that
                section&apos;s active students and respect their delivery settings.
              </p>
            </div>
            <StatusBadge tone="neutral" label={`${assignedOfferings.length} assigned sections`} />
          </div>
        </section>

        <section aria-label="Assigned courses scope" className="glass-panel space-y-4 rounded-2xl p-5 sm:p-6">
          <h2 className="font-display border-b border-white/10 pb-3 text-lg font-medium text-white">
            Your assigned sections
          </h2>
          {offeringsQuery.isLoading ? (
            <p className="text-xs text-(--text-secondary)">Loading assigned sections…</p>
          ) : offeringsQuery.isError ? (
            <div role="alert" className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-4 text-xs text-[#ffd7ce]">
              <p>{normalizeApiError(offeringsQuery.error).message}</p>
              <button type="button" onClick={() => void offeringsQuery.refetch()} className="mt-2 underline">
                Retry
              </button>
            </div>
          ) : assignedOfferings.length === 0 ? (
            <p className="text-xs text-(--text-secondary)">No active courses are assigned to your account.</p>
          ) : (
            assignedOfferings.map((offering) => (
              <OfferingCommunicationTools key={offering.id} offering={offering} />
            ))
          )}
        </section>

        <section aria-label="Published announcements" className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-medium text-white">Published announcements</h2>
            <StatusBadge tone="teal" label={`${announcementsQuery.data?.totalElements ?? 0} published`} />
          </div>
          {announcementsQuery.isLoading ? (
            <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-white/5" aria-busy="true" />
          ) : announcementsQuery.isError ? (
            <div role="alert" className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-4 text-xs text-[#ffd7ce]">
              <p>{normalizeApiError(announcementsQuery.error).message}</p>
              <button type="button" onClick={() => void announcementsQuery.refetch()} className="mt-2 underline">
                Retry
              </button>
            </div>
          ) : announcements.length === 0 ? (
            <p className="text-sm text-(--text-secondary)">No announcements are currently available to your account.</p>
          ) : (
            <ul className="space-y-3">
              {announcements.map((item) => (
                <li key={item.id} className="rounded-xl border border-white/10 bg-white/3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                      <p className="mt-0.5 font-technical text-[10px] tracking-widest text-(--accent-mist) uppercase">
                        {item.offeringId ? offeringLabels.get(item.offeringId) ?? 'Assigned section' : 'Campus announcement'}
                        {' · '}Published {formatDateTime(item.publishedAt)}
                      </p>
                    </div>
                    <StatusBadge tone="teal" label="PUBLISHED" />
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-white/90">{item.body}</p>
                </li>
              ))}
            </ul>
          )}
          {totalPages > 1 ? (
            <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
              <span className="font-technical text-[11px] text-(--text-secondary)">
                Page {page + 1} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 text-xs text-white disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((current) => current + 1)}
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
