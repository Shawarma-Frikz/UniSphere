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
import campusHeroUrl from '../assets/campus-hero.jpg';
import { useAuth } from '../app/AuthContext';
import { ActionLink } from '../components/ActionLink';
import { BrandMark } from '../components/BrandMark';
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
  const [introProgress, setIntroProgress] = useState<number>(() => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return 100;
    }
    return 18;
  });

  useEffect(() => {
    if (introProgress >= 100) return;
    const durationMs = 620;
    const started = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - started);
      const ratio = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - ratio, 3);
      setIntroProgress(Math.round(18 + eased * 82));
      if (ratio < 1) {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [introProgress >= 100]);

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
    <div className="min-h-screen px-3 py-3 text-[var(--text-primary)] sm:px-5 sm:py-5 lg:px-7 lg:py-6">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <main id="main-content" className="mx-auto max-w-[1360px] space-y-6">
        <section
          aria-labelledby="hero-heading"
          className="hero-frame animate-frame-settle flex min-h-[640px] flex-col justify-between rounded-[24px] lg:min-h-[700px] lg:rounded-[30px]"
        >
          <img
            src={campusHeroUrl}
            alt="Minimalist modern university library pavilion glowing softly in twilight mist"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
          />
          <div aria-hidden="true" className="hero-scrim pointer-events-none absolute inset-0" />

          {introProgress < 100 ? (
            <span
              aria-hidden="true"
              className="font-display pointer-events-none absolute bottom-6 left-7 z-30 text-2xl font-light tracking-tight text-white/75"
            >
              {introProgress}%
            </span>
          ) : null}

          <header className="relative z-20 flex flex-wrap items-center justify-between gap-4 px-5 pt-5 sm:px-9 sm:pt-7">
            <BrandMark subtitle="University Operations" />

            <nav
              aria-label="Primary navigation and account access"
              className="flex flex-wrap items-center gap-1.5 sm:gap-3"
            >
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
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white bg-white px-4 py-2 text-sm font-semibold text-[#081217] shadow-sm transition-colors hover:bg-[#e5eff2]"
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

          <div className="relative z-20 flex flex-1 flex-col justify-between gap-10 px-5 pt-12 pb-6 sm:px-9 sm:pt-16 sm:pb-9">
            <div className="animate-hero-rise max-w-[700px]">
              <h1
                id="hero-heading"
                className="font-display text-[clamp(2.9rem,7vw,5.6rem)] leading-[0.96] font-light tracking-[-0.035em] text-white"
              >
                Campus{' '}
                <br />
                Life,{' '}
                <br />
                Connected.
              </h1>
            </div>

            <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-6">
                <p className="max-w-[460px] text-[15px] leading-relaxed text-white/82 sm:text-[16px]">
                  UniSphere connects students, professors, and university administrators
                  across course enrollment, conflict-free timetables, attendance,
                  campus resources, and official communication.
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
                      <span className="text-xs text-white/75">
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

              <div className="lg:col-span-6 lg:flex lg:justify-end">
                <aside
                  aria-label="Campus portal quick overview"
                  className="glass-panel animate-hero-rise w-full max-w-[440px] rounded-2xl p-5 sm:p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                        Single-University Platform
                      </p>
                      <h2 className="font-display mt-1 text-xl font-medium tracking-[-0.02em] text-white">
                        Academic &amp; Campus Portal
                      </h2>
                    </div>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[var(--accent-amber)]">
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
                              ? 'bg-white/18 text-white'
                              : 'text-white/65 hover:text-white'
                          }`}
                        >
                          {QUICK_ROLES[roleId].label}
                        </button>
                      );
                    })}
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {selectedQuickRole.summary}
                  </p>

                  <div className="mt-4 flex items-center justify-between border-t border-white/12 pt-3.5 text-xs">
                    <span className="font-technical text-[11px] text-white/65">
                      {offeringSummary}
                    </span>
                    <span className="font-technical text-[11px] text-[var(--accent-amber)] uppercase">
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

        <RoleWorkflowExplorer />

        <PublicCataloguePreview />

        <footer className="glass-panel flex flex-col justify-between gap-6 rounded-[24px] px-6 py-8 sm:flex-row sm:items-center sm:px-10">
          <div>
            <BrandMark subtitle="Academic & Campus Operations" />
            <p className="font-display mt-3 max-w-[460px] text-lg font-light text-white/85">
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
      </main>
    </div>
  );
}
