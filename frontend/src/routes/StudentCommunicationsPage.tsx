import { useState } from 'react';
import { useMutation, useQueries, useQuery } from '@tanstack/react-query';
import {
  Download,
  RefreshCw,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { StatusBadge } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { getWorkspaceNavigation } from '../layouts/workspaceNavigation';
import { normalizeApiError } from '../lib/apiClient';
import {
  courseMaterialQueryKeys,
  downloadCourseMaterial,
  fetchOfferingMaterials,
} from '../lib/courseCommunicationsApi';
import {
  fetchAnnouncements,
  fetchMyEnrollments,
  studentQueryKeys,
} from '../lib/studentApi';
import type { CourseMaterialResponse, EnrollmentResponse } from '../types/api';

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function sectionLabel(enrollment: EnrollmentResponse): string {
  return `${enrollment.courseCode} · Section ${enrollment.sectionCode}`;
}

function MaterialList({
  materials,
  onDownload,
}: {
  materials: CourseMaterialResponse[];
  onDownload: (material: CourseMaterialResponse) => void;
}) {
  if (materials.length === 0) {
    return <p className="mt-2 text-xs text-(--text-secondary)">No materials shared yet.</p>;
  }
  return (
    <ul className="mt-3 space-y-2">
      {materials.map((material) => (
        <li
          key={material.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/2.5 px-3 py-2.5"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-white">{material.title}</p>
            <p className="mt-0.5 truncate text-xs text-(--text-secondary)">
              {material.originalFilename}
            </p>
            {material.description ? (
              <p className="mt-1 text-xs text-white/75">{material.description}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => onDownload(material)}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download
          </button>
        </li>
      ))}
    </ul>
  );
}

export function StudentCommunicationsPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const isStudent = Boolean(isAuthenticated && user?.roles.includes('STUDENT'));
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const enrollmentsQuery = useQuery({
    queryKey: studentQueryKeys.enrollments(0, 100),
    queryFn: ({ signal }) => fetchMyEnrollments(0, 100, signal),
    enabled: isStudent,
  });
  const announcementsQuery = useQuery({
    queryKey: studentQueryKeys.announcements(0, 100),
    queryFn: ({ signal }) => fetchAnnouncements(0, 100, signal),
    enabled: isStudent,
  });
  const enrolledSections = (enrollmentsQuery.data?.content ?? []).filter(
    (enrollment) => enrollment.status === 'ENROLLED',
  );
  const materialsQueries = useQueries({
    queries: enrolledSections.map((enrollment) => ({
      queryKey: courseMaterialQueryKeys.offering(enrollment.offeringId),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        fetchOfferingMaterials(enrollment.offeringId, signal),
      enabled: isStudent,
    })),
  });
  const downloadMutation = useMutation({
    mutationFn: (material: CourseMaterialResponse) =>
      downloadCourseMaterial(material.id, material.originalFilename),
    onError: (error) => setDownloadError(normalizeApiError(error).message),
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="STUDENT WORKSPACE"
        title="Restoring your session"
        description="Verifying your account before loading course updates."
      >
        <div className="glass-panel rounded-2xl p-6 text-sm text-(--text-secondary)">
          Loading session…
        </div>
      </AuthLayout>
    );
  }
  if (!isAuthenticated || !user) return <Navigate to={ROUTES.login} replace />;
  if (!user.roles.includes('STUDENT')) return <Navigate to={ROUTES.unauthorized} replace />;

  const sectionsById = new Map(
    enrolledSections.map((enrollment) => [enrollment.offeringId, enrollment]),
  );
  const announcements = announcementsQuery.data?.content ?? [];
  const navItems =
    getWorkspaceNavigation(ROUTES.studentCommunications, user.roles, user.permissions) ?? [];

  return (
    <AppShell
      roleLabel="STUDENT"
      eyebrow="COURSE COMMUNICATION"
      title="Course updates"
      subtitle="Announcements and learning materials shared with your enrolled sections."
      navItems={navItems}
      headerActions={
        <button
          type="button"
          onClick={() => {
            void enrollmentsQuery.refetch();
            void announcementsQuery.refetch();
            materialsQueries.forEach((query) => void query.refetch());
          }}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/8 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/16"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </button>
      }
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-(--accent-mist) uppercase">
                YOUR ENROLLED SECTIONS
              </p>
              <h2 className="font-display mt-1 text-xl font-medium text-white">
                Updates for your courses
              </h2>
              <p className="mt-1.5 text-sm text-(--text-secondary)">
                Section announcements and files are private to students enrolled in that course.
              </p>
            </div>
            <StatusBadge tone="neutral" label={`${enrolledSections.length} enrolled sections`} />
          </div>
        </section>

        <section aria-label="Course announcements" className="glass-panel rounded-2xl p-5 sm:p-6">
          <h2 className="font-display border-b border-white/10 pb-3 text-lg font-medium text-white">
            Announcements
          </h2>
          {announcementsQuery.isPending ? (
            <p className="mt-3 text-xs text-(--text-secondary)">Loading announcements…</p>
          ) : announcementsQuery.isError ? (
            <div role="alert" className="mt-3 rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-4 text-xs text-[#ffd7ce]">
              <p>{normalizeApiError(announcementsQuery.error).message}</p>
              <button type="button" onClick={() => void announcementsQuery.refetch()} className="mt-2 inline-flex items-center gap-1 underline">
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : announcements.length === 0 ? (
            <p className="mt-3 text-sm text-(--text-secondary)">No announcements are available yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {announcements.map((announcement) => {
                const enrollment = announcement.offeringId
                  ? sectionsById.get(announcement.offeringId)
                  : undefined;
                return (
                  <li key={announcement.id} className="rounded-xl border border-white/10 bg-white/3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-white">{announcement.title}</h3>
                        <p className="mt-0.5 font-technical text-[10px] tracking-widest text-(--accent-mist) uppercase">
                          {enrollment ? sectionLabel(enrollment) : 'Campus announcement'}
                          {' · '}Published {formatDateTime(announcement.publishedAt)}
                        </p>
                      </div>
                      <StatusBadge tone="teal" label="NEW UPDATE" />
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-white/90">
                      {announcement.body}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-label="Course materials" className="glass-panel rounded-2xl p-5 sm:p-6">
          <h2 className="font-display border-b border-white/10 pb-3 text-lg font-medium text-white">
            Course materials
          </h2>
          {enrollmentsQuery.isPending ? (
            <p className="mt-3 text-xs text-(--text-secondary)">Loading your sections…</p>
          ) : enrollmentsQuery.isError ? (
            <p role="alert" className="mt-3 text-xs text-[#ffd7ce]">
              {normalizeApiError(enrollmentsQuery.error).message}
            </p>
          ) : enrolledSections.length === 0 ? (
            <p className="mt-3 text-sm text-(--text-secondary)">
              Enroll in a course to see its shared materials here.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {enrolledSections.map((enrollment, index) => {
                const materialsQuery = materialsQueries[index];
                return (
                  <article key={enrollment.offeringId} className="rounded-xl border border-white/10 p-4">
                    <p className="font-technical text-[10px] tracking-widest text-(--accent-mist) uppercase">
                      {sectionLabel(enrollment)} · {enrollment.semesterName}
                    </p>
                    <h3 className="mt-1 text-sm font-semibold text-white">{enrollment.courseTitle}</h3>
                    {materialsQuery.isPending ? (
                      <p className="mt-2 text-xs text-(--text-secondary)">Loading files…</p>
                    ) : materialsQuery.isError ? (
                      <p role="alert" className="mt-2 text-xs text-[#ffd7ce]">
                        {normalizeApiError(materialsQuery.error).message}
                      </p>
                    ) : (
                      <MaterialList
                        materials={materialsQuery.data ?? []}
                        onDownload={(material) => {
                          setDownloadError(null);
                          downloadMutation.mutate(material);
                        }}
                      />
                    )}
                  </article>
                );
              })}
            </div>
          )}
          {downloadError ? (
            <p role="alert" className="mt-3 rounded-lg bg-[#361613]/70 p-3 text-xs text-[#ffd7ce]">
              {downloadError}
            </p>
          ) : downloadMutation.isPending ? (
            <p role="status" className="mt-3 text-xs text-(--text-secondary)">Preparing download…</p>
          ) : null}
        </section>
      </div>
    </AppShell>
  );
}
