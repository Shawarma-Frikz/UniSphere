import { useEffect, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Layers,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { resolveDashboardRoute, ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { BrandMark } from '../components/BrandMark';
import { StatusBadge } from '../components/StatusBadge';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchPublicCourseById,
  fetchPublicCourses,
  fetchPublicDepartments,
  fetchPublicOfferings,
  fetchPublicSemesters,
  publicQueryKeys,
} from '../lib/publicApi';

type CatalogueTab = 'courses' | 'offerings';

const PAGE_SIZE = 6;

function ErrorBanner({
  title,
  error,
  onRetry,
}: {
  title: string;
  error: unknown;
  onRetry: () => void;
}) {
  const normalized = normalizeApiError(error);
  return (
    <div
      role="alert"
      className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-4 text-xs text-[#ffd7ce]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge tone="clay" label={title} />
        {normalized.requestId ? (
          <span className="font-technical text-[10px] text-white/65">
            REQ / {normalized.requestId}
          </span>
        ) : null}
      </div>
      <p className="mt-2 leading-relaxed">{normalized.message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-white/15"
      >
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        Retry
      </button>
    </div>
  );
}

export function CataloguePage() {
  const { user, isAuthenticated } = useAuth();
  const isStudent = Boolean(isAuthenticated && user?.roles.includes('STUDENT'));
  const dashboardTarget = resolveDashboardRoute(user?.roles);

  const [tab, setTab] = useState<CatalogueTab>('courses');
  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [page, setPage] = useState(0);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = searchInput.trim();
      setAppliedQuery((prev) => {
        if (prev !== next) {
          setPage(0);
        }
        return next;
      });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const departmentsQuery = useQuery({
    queryKey: publicQueryKeys.departments(0, 50),
    queryFn: ({ signal }) => fetchPublicDepartments(0, 50, '', '', signal),
  });

  const semestersQuery = useQuery({
    queryKey: publicQueryKeys.semesters(0, 50),
    queryFn: ({ signal }) => fetchPublicSemesters(0, 50, signal),
  });

  const coursesQuery = useQuery({
    queryKey: publicQueryKeys.courses(page, PAGE_SIZE, appliedQuery, departmentId),
    queryFn: ({ signal }) =>
      fetchPublicCourses(page, PAGE_SIZE, appliedQuery, signal, departmentId),
    enabled: tab === 'courses',
  });

  const offeringsQuery = useQuery({
    queryKey: publicQueryKeys.offerings(
      page,
      PAGE_SIZE,
      appliedQuery,
      '',
      semesterId,
    ),
    queryFn: ({ signal }) =>
      fetchPublicOfferings(page, PAGE_SIZE, signal, {
        q: appliedQuery,
        semesterId,
      }),
    enabled: tab === 'offerings',
  });

  const activeCourseDetailQuery = useQuery({
    queryKey: publicQueryKeys.courseDetail(selectedCourseId ?? 'none'),
    queryFn: ({ signal }) => fetchPublicCourseById(selectedCourseId!, signal),
    enabled: Boolean(selectedCourseId),
  });

  const courseOfferingsQuery = useQuery({
    queryKey: publicQueryKeys.offerings(
      0,
      10,
      '',
      selectedCourseId ?? '',
      semesterId,
    ),
    queryFn: ({ signal }) =>
      fetchPublicOfferings(0, 10, signal, {
        courseId: selectedCourseId!,
        semesterId,
      }),
    enabled: Boolean(selectedCourseId),
  });

  const prerequisiteIds = activeCourseDetailQuery.data?.prerequisiteIds ?? [];
  const prerequisiteQueries = useQueries({
    queries: prerequisiteIds.map((id) => ({
      queryKey: publicQueryKeys.courseDetail(id),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        fetchPublicCourseById(id, signal),
      enabled: Boolean(selectedCourseId),
    })),
  });

  const activeListQuery = tab === 'courses' ? coursesQuery : offeringsQuery;
  const totalPages = activeListQuery.data?.totalPages ?? 0;
  const totalElements = activeListQuery.data?.totalElements ?? 0;

  function handleTabChange(nextTab: CatalogueTab) {
    setTab(nextTab);
    setPage(0);
  }

  function handleClearFilters() {
    setSearchInput('');
    setAppliedQuery('');
    setDepartmentId('');
    setSemesterId('');
    setPage(0);
  }

  return (
    <div className="workspace-shell min-h-screen bg-(--bg-canvas) text-(--text-primary)">
      <div className="workspace-main mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <header className="workspace-header glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-4">
          <div className="flex items-center gap-4">
            <Link to={ROUTES.home}>
              <BrandMark subtitle="PUBLIC CATALOGUE" />
            </Link>
          </div>
          <nav
            aria-label="Catalogue navigation"
            className="flex flex-wrap items-center gap-2.5"
          >
            <ActionLink to={ROUTES.home} variant="ghost">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Landing
            </ActionLink>
            {isAuthenticated ? (
              <>
                <ActionLink to={dashboardTarget.to} variant="secondary">
                  {dashboardTarget.label}
                </ActionLink>
                {isStudent ? (
                  <>
                    <ActionLink to={ROUTES.enroll} variant="primary">
                      Enroll in offerings
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </ActionLink>
                    <ActionLink to={ROUTES.enrollments} variant="ghost">
                      My courses
                    </ActionLink>
                  </>
                ) : null}
              </>
            ) : (
              <>
                <ActionLink to={ROUTES.login} variant="secondary">
                  Sign in
                </ActionLink>
                <ActionLink to={ROUTES.register} variant="primary">
                  Student register
                </ActionLink>
              </>
            )}
          </nav>
        </header>

        <section className="glass-panel rounded-2xl p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.14em] text-[var(--accent-mist)] uppercase">
                ACADEMIC CATALOGUE · PUBLIC DIRECTORY
              </p>
              <h1 className="font-display mt-1.5 text-3xl font-medium tracking-[-0.02em] text-white">
                Courses and semester offerings
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
                Browse live university courses by department or inspect active semester
                sections, credits, prerequisites, and seat capacity.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Catalogue view"
              className="inline-flex rounded-xl border border-white/15 bg-[#f3f0e7] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'courses'}
                onClick={() => handleTabChange('courses')}
                className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                  tab === 'courses'
                    ? 'bg-[#176b68] text-[#fffdf7]'
                    : 'text-[var(--text-secondary)] hover:bg-[#e8e4d9] hover:text-[var(--text-primary)]'
                }`}
              >
                Courses
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'offerings'}
                onClick={() => handleTabChange('offerings')}
                className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                  tab === 'offerings'
                    ? 'bg-[#176b68] text-[#fffdf7]'
                    : 'text-[var(--text-secondary)] hover:bg-[#e8e4d9] hover:text-[var(--text-primary)]'
                }`}
              >
                Offerings
              </button>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-12">
            <label className="sm:col-span-6">
              <span className="font-technical mb-1.5 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                {tab === 'courses'
                  ? 'Search courses (code or title)'
                  : 'Search offerings (course or section)'}
              </span>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/45"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder={
                    tab === 'courses'
                      ? 'e.g. CS101 or Algorithms'
                      : 'e.g. Fall, CS101, Section A'
                  }
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] py-2.5 pr-3 pl-9 text-sm text-white placeholder:text-white/40 focus:border-white/35 focus:outline-none"
                />
              </div>
            </label>

            {tab === 'courses' ? (
              <label className="sm:col-span-4">
                <span className="font-technical mb-1.5 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Department
                </span>
                <select
                  aria-label="Filter by department"
                  value={departmentId}
                  onChange={(event) => {
                    setDepartmentId(event.target.value);
                    setPage(0);
                  }}
                  className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2.5 text-sm text-white focus:border-white/35 focus:outline-none"
                >
                  <option value="">All departments</option>
                  {departmentsQuery.data?.content.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.code} · {dept.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="sm:col-span-4">
                <span className="font-technical mb-1.5 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Semester
                </span>
                <select
                  aria-label="Filter by semester"
                  value={semesterId}
                  onChange={(event) => {
                    setSemesterId(event.target.value);
                    setPage(0);
                  }}
                  className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2.5 text-sm text-white focus:border-white/35 focus:outline-none"
                >
                  <option value="">All semesters</option>
                  {semestersQuery.data?.content.map((sem) => (
                    <option key={sem.id} value={sem.id}>
                      {sem.name} ({sem.code})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="flex items-end sm:col-span-2">
              <button
                type="button"
                onClick={handleClearFilters}
                className="w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2.5 text-xs font-medium text-white/85 transition hover:border-white/25 hover:bg-white/10"
              >
                Reset filters
              </button>
            </div>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-12">
          <section
            aria-label={tab === 'courses' ? 'Course results' : 'Offering results'}
            className="glass-panel rounded-2xl p-5 lg:col-span-7"
          >
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                {tab === 'courses' ? (
                  <BookOpen className="h-4 w-4 text-[var(--accent-mist)]" aria-hidden="true" />
                ) : (
                  <CalendarClock className="h-4 w-4 text-[var(--accent-mist)]" aria-hidden="true" />
                )}
                <h2 className="font-display text-lg font-medium text-white">
                  {tab === 'courses' ? 'Courses' : 'Course offerings'}
                </h2>
              </div>
              <StatusBadge
                tone="neutral"
                label={`${totalElements} ${tab === 'courses' ? 'courses' : 'offerings'}`}
              />
            </div>

            {activeListQuery.isLoading ? (
              <div className="space-y-3" aria-busy="true" aria-label="Loading catalogue">
                <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-white/5" />
                <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-white/5" />
                <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-white/5" />
              </div>
            ) : activeListQuery.isError ? (
              <ErrorBanner
                title="Unable to load catalogue"
                error={activeListQuery.error}
                onRetry={() => activeListQuery.refetch()}
              />
            ) : tab === 'courses' ? (
              coursesQuery.data && coursesQuery.data.content.length > 0 ? (
                <ul className="space-y-2.5">
                  {coursesQuery.data.content.map((course) => {
                    const isSelected = selectedCourseId === course.id;
                    return (
                      <li key={course.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedCourseId(course.id)}
                          aria-pressed={isSelected}
                          className={`w-full rounded-xl border p-4 text-left transition ${
                            isSelected
                              ? 'border-[var(--accent-mist)]/60 bg-white/[0.09]'
                              : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="font-technical text-[11px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                                {course.code} · {course.departmentName}
                              </p>
                              <h3 className="mt-1 text-sm font-semibold text-white">
                                {course.title}
                              </h3>
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge tone="teal" label={`${course.credits} cr`} />
                              {course.prerequisiteIds.length > 0 ? (
                                <StatusBadge
                                  tone="brass"
                                  label={`${course.prerequisiteIds.length} prereq`}
                                />
                              ) : null}
                            </div>
                          </div>
                          {course.description ? (
                            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                              {course.description}
                            </p>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-center">
                  <p className="text-sm font-medium text-white">
                    No courses match your current search or department filter.
                  </p>
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="mt-3 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15"
                  >
                    Clear filters
                  </button>
                </div>
              )
            ) : offeringsQuery.data && offeringsQuery.data.content.length > 0 ? (
              <ul className="space-y-2.5">
                {offeringsQuery.data.content.map((offering) => {
                  const isSelected = selectedCourseId === offering.courseId;
                  return (
                    <li key={offering.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedCourseId(offering.courseId)}
                        aria-pressed={isSelected}
                        className={`w-full rounded-xl border p-4 text-left transition ${
                          isSelected
                            ? 'border-[var(--accent-mist)]/60 bg-white/[0.09]'
                            : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-technical text-[11px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                              {offering.courseCode} · Section {offering.sectionCode}
                            </p>
                            <h3 className="mt-1 text-sm font-semibold text-white">
                              {offering.courseTitle}
                            </h3>
                            <p className="mt-1 text-xs text-[var(--text-secondary)]">
                              Semester: {offering.semesterName}
                            </p>
                          </div>
                          <StatusBadge
                            tone="teal"
                            label={`Capacity ${offering.capacity}`}
                          />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-center">
                <p className="text-sm font-medium text-white">
                  No offerings match your current search or semester filter.
                </p>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="mt-3 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15"
                >
                  Clear filters
                </button>
              </div>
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
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs text-white disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page + 1 >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs text-white disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : null}
          </section>

          <aside
            aria-label="Course detail panel"
            className="glass-panel rounded-2xl p-5 lg:col-span-5"
          >
            <div className="mb-4 flex items-center gap-2 border-b border-white/10 pb-3">
              <Layers className="h-4 w-4 text-[var(--accent-mist)]" aria-hidden="true" />
              <h2 className="font-display text-lg font-medium text-white">
                Course details
              </h2>
            </div>

            {!selectedCourseId ? (
              <p className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-6 text-sm leading-relaxed text-[var(--text-secondary)]">
                Select any course or offering from the catalogue list to inspect its
                department, credits, prerequisites, and active sections.
              </p>
            ) : activeCourseDetailQuery.isLoading ? (
              <div className="space-y-3" aria-busy="true">
                <div className="h-16 animate-pulse rounded-xl border border-white/10 bg-white/5" />
                <div className="h-24 animate-pulse rounded-xl border border-white/10 bg-white/5" />
              </div>
            ) : activeCourseDetailQuery.isError ? (
              <ErrorBanner
                title="Unable to load course details"
                error={activeCourseDetailQuery.error}
                onRetry={() => activeCourseDetailQuery.refetch()}
              />
            ) : activeCourseDetailQuery.data ? (
              <div className="space-y-4">
                <div>
                  <p className="font-technical text-[11px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                    {activeCourseDetailQuery.data.code} ·{' '}
                    {activeCourseDetailQuery.data.departmentName}
                  </p>
                  <h3 className="font-display mt-1 text-2xl font-medium text-white">
                    {activeCourseDetailQuery.data.title}
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <StatusBadge
                      tone="teal"
                      label={`${activeCourseDetailQuery.data.credits} credits`}
                    />
                    {activeCourseDetailQuery.data.archivedAt ? (
                      <StatusBadge tone="clay" label="Archived" />
                    ) : (
                      <StatusBadge tone="neutral" label="Active course" />
                    )}
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  {activeCourseDetailQuery.data.description ??
                    'No catalogue description provided for this course.'}
                </p>

                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                  <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                    Prerequisites
                  </p>
                  {activeCourseDetailQuery.data.prerequisiteIds.length === 0 ? (
                    <p className="mt-1.5 text-xs text-white/80">
                      No prerequisites required.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-1.5">
                      {activeCourseDetailQuery.data.prerequisiteIds.map((id, idx) => {
                        const qResult = prerequisiteQueries[idx];
                        return (
                          <li
                            key={id}
                            className="flex items-center justify-between gap-2 text-xs text-white/90"
                          >
                            {qResult?.data ? (
                              <button
                                type="button"
                                onClick={() => setSelectedCourseId(qResult.data.id)}
                                className="text-left text-[var(--accent-mist)] underline-offset-2 hover:underline"
                              >
                                {qResult.data.code} — {qResult.data.title}
                              </button>
                            ) : (
                              <span className="font-technical text-[11px] text-white/70">
                                Course {id}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                  <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                    Offerings &amp; Sections
                  </p>
                  {courseOfferingsQuery.isLoading ? (
                    <p className="mt-2 text-xs text-[var(--text-secondary)]">
                      Loading offerings…
                    </p>
                  ) : courseOfferingsQuery.isError ? (
                    <p className="mt-2 text-xs text-[#ffd7ce]">
                      Could not load offerings for this course.
                    </p>
                  ) : courseOfferingsQuery.data &&
                    courseOfferingsQuery.data.content.length > 0 ? (
                    <ul className="mt-2 space-y-2">
                      {courseOfferingsQuery.data.content.map((off) => (
                        <li
                          key={off.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-medium text-white">
                              Section {off.sectionCode} · {off.semesterName}
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)]">
                              Capacity: {off.capacity} seats
                            </p>
                          </div>
                          {isStudent ? (
                            <ActionLink
                              to={`${ROUTES.enroll}?offeringId=${off.id}`}
                              variant="secondary"
                            >
                              Enroll
                            </ActionLink>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-[var(--text-secondary)]">
                      No offerings scheduled for the selected filter.
                    </p>
                  )}
                </div>
              </div>
            ) : null}
          </aside>
        </div>
      </div>
    </div>
  );
}
