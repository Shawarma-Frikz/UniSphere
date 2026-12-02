import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  RefreshCw,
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
  fetchProfessorAnnouncements,
  fetchPublicOfferingsBatch,
  professorQueryKeys,
} from '../lib/professorApi';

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

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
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

  const announcements = announcementsQuery.data?.content ?? [];
  const totalPages = announcementsQuery.data?.totalPages ?? 0;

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
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                ASSIGNED TEACHING SCOPE
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Course announcements &amp; materials
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Review published announcements from the live communication service
                and inspect your assigned teaching sections.
              </p>
            </div>
            <StatusBadge
              tone="neutral"
              label={`${assignedOfferings.length} assigned courses`}
            />
          </div>

          <div
            role="status"
            className="mt-4 rounded-xl border border-[#e3b56c]/35 bg-[#2a2112]/70 p-4 text-xs text-[#fae2b4]"
          >
            <p className="font-medium text-white">
              Professor course-announcement &amp; material upload endpoints missing
            </p>
            <p className="mt-1 leading-relaxed">
              The backend currently supports reading published role-targeted
              announcements via <code>GET /api/v1/announcements</code>, while
              publishing (<code>POST /api/v1/admin/announcements</code>) is
              restricted to admins with <code>ANNOUNCEMENT_MANAGE</code>. Course-scoped
              announcement creation and course-material upload endpoints are not
              implemented, so no simulated publish or upload controls are shown.
            </p>
          </div>
        </section>

        <section
          aria-label="Assigned courses scope"
          className="glass-panel rounded-2xl p-5 sm:p-6"
        >
          <h2 className="font-display border-b border-white/10 pb-3 text-lg font-medium text-white">
            Your assigned sections
          </h2>
          {offeringsQuery.isLoading ? (
            <p className="mt-3 text-xs text-[var(--text-secondary)]">
              Loading assigned sections…
            </p>
          ) : assignedOfferings.length === 0 ? (
            <p className="mt-3 text-xs text-[var(--text-secondary)]">
              No active courses are assigned to your account.
            </p>
          ) : (
            <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {assignedOfferings.map((o) => (
                <li
                  key={o.id}
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs"
                >
                  <p className="font-technical text-[10px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                    {o.courseCode} · Section {o.sectionCode} · {o.semesterName}
                  </p>
                  <p className="mt-0.5 font-semibold text-white">
                    {o.courseTitle}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-label="Published announcements"
          className="glass-panel rounded-2xl p-5 sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-medium text-white">
              Published announcements
            </h2>
            <StatusBadge
              tone="teal"
              label={`${announcementsQuery.data?.totalElements ?? 0} published`}
            />
          </div>

          {announcementsQuery.isLoading ? (
            <div className="space-y-2.5" aria-busy="true">
              <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-white/5" />
            </div>
          ) : announcementsQuery.isError ? (
            <div
              role="alert"
              className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-4 text-xs text-[#ffd7ce]"
            >
              <p>{normalizeApiError(announcementsQuery.error).message}</p>
              <button
                type="button"
                onClick={() => announcementsQuery.refetch()}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] text-white"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : announcements.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              No published announcements are currently addressed to your role.
            </p>
          ) : (
            <ul className="space-y-3">
              {announcements.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 font-technical text-[10px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                        Published {formatDateTime(item.publishedAt)} · Audience:{' '}
                        {item.audienceRoles.join(', ')}
                      </p>
                    </div>
                    <StatusBadge tone="teal" label="PUBLISHED" />
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-white/90">
                    {item.body}
                  </p>
                </li>
              ))}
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
      </div>
    </AppShell>
  );
}
