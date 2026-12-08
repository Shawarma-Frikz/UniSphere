import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import campusIllustrationUrl from '../assets/campus-illustration.svg';
import { useAuth } from '../app/AuthContext';
import { ActionLink } from '../components/ActionLink';
import { BrandMark } from '../components/BrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { PublicCataloguePreview } from '../components/PublicCataloguePreview';
import { RoleWorkflowExplorer } from '../components/RoleWorkflowExplorer';
import { StatusBadge } from '../components/StatusBadge';
import { ROUTES } from '../app/routes';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchFoundationStatus,
  fetchPublicCourses,
  fetchPublicFaculties,
  fetchPublicOfferings,
  publicQueryKeys,
} from '../lib/publicApi';

type QuickRoleId = 'STUDENT' | 'PROFESSOR' | 'ADMIN';

const QUICK_ROLES: Record<
  QuickRoleId,
  { label: string; summary: string; ctaLabel: string; ctaTo: string }
> = {
  STUDENT: {
    label: 'Student',
    summary:
      'Register with email OTP, enroll within open semester windows, view timetables, and submit campus complaints.',
    ctaLabel: 'Create student account',
    ctaTo: ROUTES.register,
  },
  PROFESSOR: {
    label: 'Professor',
    summary:
      'Schedule assigned class sessions without room or student conflicts, inspect rosters, and record attendance.',
    ctaLabel: 'Sign in as professor',
    ctaTo: ROUTES.login,
  },
  ADMIN: {
    label: 'Administrator',
    summary:
      'Maintain faculties and courses, manage registration windows, approve reservations, and triage complaints.',
    ctaLabel: 'Sign in as administrator',
    ctaTo: ROUTES.login,
  },
};

export function LandingPage() {
  const { user, isAuthenticated, logout } = useAuth();
  const [quickRole, setQuickRole] = useState<QuickRoleId>('STUDENT');
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setPrefersReducedMotion(motionPreference.matches);
    motionPreference.addEventListener('change', updatePreference);
    return () => motionPreference.removeEventListener('change', updatePreference);
  }, []);

  const foundationQuery = useQuery({
    queryKey: publicQueryKeys.foundation,
    queryFn: ({ signal }) => fetchFoundationStatus(signal),
  });

  const facultiesQuery = useQuery({
    queryKey: publicQueryKeys.faculties(0, 6),
    queryFn: ({ signal }) => fetchPublicFaculties(0, 6, signal),
  });

  const coursesQuery = useQuery({
    queryKey: publicQueryKeys.courses(0, 6, ''),
    queryFn: ({ signal }) => fetchPublicCourses(0, 6, '', signal),
  });

  const offeringsQuery = useQuery({
    queryKey: publicQueryKeys.offerings(0, 1),
    queryFn: ({ signal }) => fetchPublicOfferings(0, 1, signal),
  });

  const selectedQuickRole = QUICK_ROLES[quickRole];

  const facultyCountLabel = facultiesQuery.isPending
    ? '…'
    : facultiesQuery.isError
      ? '—'
      : String(facultiesQuery.data.totalElements);

  const courseCountLabel = coursesQuery.isPending
    ? '…'
    : coursesQuery.isError
      ? '—'
      : String(coursesQuery.data.totalElements);

  const offeringSummary = offeringsQuery.isPending
    ? 'Checking live offerings…'
    : offeringsQuery.isError
      ? 'Catalogue unreachable'
      : `${offeringsQuery.data.totalElements} published offerings`;

  return (
    <div className="workspace-shell min-h-screen bg-(--bg-canvas) px-3 py-3 text-(--text-primary) sm:px-5 sm:py-5 lg:px-7 lg:py-6">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <main id="main-content" className="mx-auto max-w-340 space-y-6">
        <section
          aria-labelledby="hero-heading"
          className="landing-hero animate-frame-settle flex min-h-160 flex-col rounded-3xl lg:min-h-175 lg:rounded-[30px]"
        >
          <video
            aria-hidden="true"
            autoPlay={!prefersReducedMotion}
            muted
            loop
            playsInline
            preload="metadata"
            poster={campusIllustrationUrl}
            className="landing-hero-video"
          >
            <source src="/videos/welcome-to-cambridge.mp4" type="video/mp4" />
          </video>
          <div aria-hidden="true" className="landing-video-scrim" />

          <header className="relative z-20 flex flex-wrap items-center justify-between gap-4 px-5 pt-5 sm:px-9 sm:pt-7">
            <div className="landing-brand">
              <BrandMark subtitle="University Operations" />
            </div>

            <nav
              aria-label="Primary navigation and account access"
              className="landing-nav flex flex-wrap items-center gap-1.5 sm:gap-3"
            >
              <ThemeToggle />
              <a
                href="#workflows"
                className="hidden rounded-xl px-3 py-2 text-xs font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white md:inline-flex"
              >
                Workflows
              </a>
              <a
                href="#catalogue"
                className="hidden rounded-xl px-3 py-2 text-xs font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white md:inline-flex"
              >
                Catalogue
              </a>
              {isAuthenticated && user ? (
                <>
                  <ActionLink
                    to={
                      user.roles.includes('SUPER_ADMIN')
                        ? ROUTES.superAdmin
                        : user.roles.includes('ADMIN')
                          ? ROUTES.admin
                          : user.roles.includes('PROFESSOR')
                            ? ROUTES.professor
                            : user.roles.includes('STUDENT')
                              ? ROUTES.student
                              : ROUTES.login
                    }
                    variant="secondary"
                  >
                    {user.roles.includes('SUPER_ADMIN')
                      ? 'Super-Admin Overview'
                      : user.roles.includes('ADMIN')
                        ? 'Admin Overview'
                        : user.roles.includes('PROFESSOR')
                          ? 'Professor Overview'
                          : user.roles.includes('STUDENT')
                            ? 'Student Overview'
                            : user.displayName}
                  </ActionLink>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/18"
                  >
                    <LogOut aria-hidden="true" className="h-4 w-4" />
                    <span>Sign out</span>
                  </button>
                </>
              ) : (
                <>
                  <ActionLink to={ROUTES.login} variant="secondary">
                    Sign in
                  </ActionLink>
                  <ActionLink to={ROUTES.register} variant="primary">
                    Register
                  </ActionLink>
                </>
              )}
            </nav>
          </header>

          <div className="relative z-20 grid flex-1 grid-cols-1 items-center gap-9 px-5 py-10 sm:px-9 sm:py-12 lg:grid-cols-12 lg:gap-10">
            <div className="landing-copy space-y-6 lg:col-span-6">
              <div className="animate-hero-rise">
                <p className="font-technical text-[11px] tracking-[0.14em] text-(--accent-mist) uppercase">
                  University operations / One connected campus
                </p>
                <h1
                  id="hero-heading"
                  className="font-display mt-4 text-[clamp(3.2rem,6.7vw,5.4rem)] leading-[0.96] font-light tracking-[-0.045em] text-white"
                >
                  Campus Life,
                  <br />
                  Connected.
                </h1>
              </div>

              <p className="max-w-122.5 text-[15px] leading-relaxed text-white/85 sm:text-[16px]">
                UniSphere connects students, professors, and university administrators
                across course enrollment, conflict-free timetables, attendance, campus
                resources, and official communication.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <ActionLink to={ROUTES.register} variant="primary">
                  <span>Create student account</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </ActionLink>
                <ActionLink to={ROUTES.login} variant="secondary">
                  Sign in to portal
                </ActionLink>
              </div>

              <div
                role="status"
                aria-live="polite"
                className="flex flex-wrap items-center gap-3 pt-1"
              >
                {foundationQuery.isPending ? (
                  <StatusBadge tone="neutral" label="Checking API service" />
                ) : foundationQuery.isError ? (
                  <>
                    <StatusBadge tone="clay" label="API offline" />
                    <span className="text-xs text-white/80">
                      {normalizeApiError(foundationQuery.error).message}
                    </span>
                    <button
                      type="button"
                      onClick={() => void foundationQuery.refetch()}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-1 text-xs font-medium text-white backdrop-blur-md hover:bg-white/20"
                    >
                      <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                      Retry
                    </button>
                  </>
                ) : (
                  <>
                    <StatusBadge
                      tone="teal"
                      label={`Service ${foundationQuery.data.status}`}
                      icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                    />
                    <span className="font-technical text-[11px] tracking-[0.06em] text-white/75 uppercase">
                      {foundationQuery.data.application} · /api/v1 ·{' '}
                      {foundationQuery.data.latencyMs} ms
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="workspace-main lg:col-span-6 lg:flex lg:justify-end">
              <div className="flex w-full justify-center px-4 sm:px-8 lg:px-0">
                <aside
                  aria-label="Campus portal quick overview"
                  className="glass-panel animate-hero-rise w-full max-w-120 rounded-2xl p-5 sm:p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-technical text-[10px] tracking-[0.12em] text-(--accent-mist) uppercase">
                        Single-University Platform
                      </p>
                      <h2 className="font-display mt-1 text-xl font-medium tracking-[-0.02em] text-white">
                        Academic &amp; Campus Portal
                      </h2>
                    </div>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-(--accent-amber)">
                      {quickRole === 'STUDENT' ? (
                        <BookOpen aria-hidden="true" className="h-4 w-4" />
                      ) : quickRole === 'PROFESSOR' ? (
                        <CalendarClock aria-hidden="true" className="h-4 w-4" />
                      ) : (
                        <ClipboardCheck aria-hidden="true" className="h-4 w-4" />
                      )}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    <div className="glass-card-inset rounded-xl px-3.5 py-2.5">
                      <span className="font-technical block text-[10px] tracking-[0.08em] text-white/55 uppercase">
                        Faculties
                      </span>
                      <span className="font-display mt-0.5 block text-xl font-light text-white">
                        {facultyCountLabel}
                      </span>
                    </div>
                    <div className="glass-card-inset rounded-xl px-3.5 py-2.5">
                      <span className="font-technical block text-[10px] tracking-[0.08em] text-white/55 uppercase">
                        Published Courses
                      </span>
                      <span className="font-display mt-0.5 block text-xl font-light text-white">
                        {courseCountLabel}
                      </span>
                    </div>
                  </div>

                  <div
                    role="group"
                    aria-label="Preview role access"
                    className="glass-card-inset mt-3 grid grid-cols-3 gap-1 rounded-xl p-1"
                  >
                    {(['STUDENT', 'PROFESSOR', 'ADMIN'] as const).map((roleId) => {
                      const active = quickRole === roleId;
                      return (
                        <button
                          key={roleId}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setQuickRole(roleId)}
                          className={`min-h-8 rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[#176b68] text-[#fffdf7]'
                              : 'text-(--text-secondary) hover:bg-white/10'
                          }`}
                        >
                          {QUICK_ROLES[roleId].label}
                        </button>
                      );
                    })}
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-(--text-secondary)">
                    {selectedQuickRole.summary}
                  </p>

                  <div className="mt-4 flex items-center justify-between border-t border-white/12 pt-3.5 text-xs">
                    <span className="font-technical text-[11px] text-(--text-secondary)">
                      {offeringSummary}
                    </span>
                    <span className="font-technical text-[11px] text-(--accent-amber) uppercase">
                      /api/v1
                    </span>
                  </div>

                  <div className="mt-4">
                    <ActionLink
                      to={selectedQuickRole.ctaTo}
                      variant="primary"
                      className="w-full"
                    >
                      <span>{selectedQuickRole.ctaLabel}</span>
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </ActionLink>
                  </div>
                </aside>
              </div>
            </div>
          </div>
        </section>

        <div className="workspace-main space-y-6">
          <RoleWorkflowExplorer />

          <PublicCataloguePreview />

          <footer className="glass-panel flex flex-col justify-between gap-6 rounded-3xl px-6 py-8 sm:flex-row sm:items-center sm:px-10">
            <div>
              <BrandMark subtitle="Academic & Campus Operations" />
              <p className="font-display mt-3 max-w-115 text-lg font-light text-white/85">
                A campus is a collection of people. A good system helps them move together.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <ActionLink to={ROUTES.login} variant="secondary">
                Sign in
              </ActionLink>
              <ActionLink to={ROUTES.register} variant="primary">
                Create student account
              </ActionLink>
            </div>
          </footer>
        </div>
      </main>
    </div>
  );
}
