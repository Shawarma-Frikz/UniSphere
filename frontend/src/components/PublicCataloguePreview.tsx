import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, RefreshCw, Search, Users, X } from 'lucide-react';
import { ActionLink } from './ActionLink';
import { StatusBadge } from './StatusBadge';
import { ROUTES } from '../app/routes';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchPublicCourses,
  fetchPublicFaculties,
  fetchPublicOfferings,
  publicQueryKeys,
} from '../lib/publicApi';

export function PublicCataloguePreview() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const facultiesQuery = useQuery({
    queryKey: publicQueryKeys.faculties(0, 6),
    queryFn: ({ signal }) => fetchPublicFaculties(0, 6, signal),
  });

  const coursesQuery = useQuery({
    queryKey: publicQueryKeys.courses(0, 6, debouncedQuery),
    queryFn: ({ signal }) => fetchPublicCourses(0, 6, debouncedQuery, signal),
  });

  const offeringsQuery = useQuery({
    queryKey: publicQueryKeys.offerings(0, 1),
    queryFn: ({ signal }) => fetchPublicOfferings(0, 1, signal),
  });

  const initialLoading =
    facultiesQuery.isPending || coursesQuery.isPending || offeringsQuery.isPending;

  const catalogueError =
    facultiesQuery.error || coursesQuery.error || offeringsQuery.error;

  const normalizedError = catalogueError ? normalizeApiError(catalogueError) : null;

  const facultyTotal = facultiesQuery.data?.totalElements ?? 0;
  const courseTotal = coursesQuery.data?.totalElements ?? 0;
  const offeringTotal = offeringsQuery.data?.totalElements ?? 0;

  const isFiltered = debouncedQuery.length > 0;
  const databaseEmpty =
    !initialLoading &&
    !catalogueError &&
    !isFiltered &&
    facultyTotal === 0 &&
    courseTotal === 0 &&
    offeringTotal === 0;

  function retryAll() {
    void facultiesQuery.refetch();
    void coursesQuery.refetch();
    void offeringsQuery.refetch();
  }

  return (
    <section
      id="catalogue"
      aria-labelledby="catalogue-heading"
      className="glass-panel rounded-[24px] p-6 sm:p-8 lg:p-10"
    >
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <p className="font-technical text-[11px] tracking-[0.14em] text-[var(--accent-mist)] uppercase">
            02 / Live Academic Catalogue
          </p>
          <h2
            id="catalogue-heading"
            className="font-display mt-2 text-[30px] leading-[1.08] font-light tracking-[-0.03em] text-white sm:text-[38px]"
          >
            Published university structure
          </h2>
          <p className="mt-2 max-w-[540px] text-sm text-[var(--text-secondary)]">
            Queried live from PostgreSQL and the Redis public catalogue cache. Sign in
            or register to check semester eligibility and enroll.
          </p>
          <div className="mt-4">
            <ActionLink to={ROUTES.catalogue} variant="secondary">
              <span>Browse full catalogue</span>
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </ActionLink>
          </div>
        </div>

        <div className="w-full max-w-[360px]">
          <label
            htmlFor="catalogue-search"
            className="font-technical mb-1.5 block text-[10px] font-medium tracking-[0.12em] text-white/60 uppercase"
          >
            Filter courses by title or code
          </label>
          <div className="relative flex items-center">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-white/55"
            />
            <input
              id="catalogue-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search e.g. CS201 or Systems"
              className="min-h-11 w-full rounded-xl border border-white/15 bg-white/8 pr-10 pl-10 text-sm text-white placeholder:text-white/45 focus:border-white/45 focus:outline-none"
            />
            {searchInput.length > 0 ? (
              <button
                type="button"
                aria-label="Clear course search"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedQuery('');
                }}
                className="absolute right-2 inline-flex h-7 w-7 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {initialLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="glass-card-inset mt-7 rounded-2xl p-6"
        >
          <p className="font-technical text-xs tracking-[0.08em] text-white/70 uppercase">
            Loading public academic catalogue…
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="h-20 rounded-xl border border-white/10 bg-white/5" />
            <div className="h-20 rounded-xl border border-white/10 bg-white/5" />
            <div className="h-20 rounded-xl border border-white/10 bg-white/5" />
          </div>
        </div>
      ) : normalizedError ? (
        <div
          role="alert"
          className="mt-7 rounded-2xl border border-[#f0836d]/35 bg-[#361613]/65 p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <StatusBadge tone="clay" label="Catalogue unavailable" />
            {normalizedError.requestId ? (
              <span className="font-technical text-[11px] text-white/60">
                REQ / {normalizedError.requestId}
              </span>
            ) : null}
          </div>
          <p className="mt-3 text-sm text-white/90">{normalizedError.message}</p>
          <button
            type="button"
            onClick={retryAll}
            className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-sm font-medium text-white hover:bg-white/18"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Retry catalogue check
          </button>
        </div>
      ) : databaseEmpty ? (
        <div className="glass-card-inset mt-7 rounded-2xl p-7">
          <StatusBadge tone="neutral" label="Catalogue empty" />
          <h3 className="font-display mt-4 text-[24px] leading-tight font-normal text-white">
            No public courses or faculties are published yet.
          </h3>
          <p className="mt-2 max-w-[560px] text-sm text-[var(--text-secondary)]">
            The catalogue API is connected and responding, with zero published records
            so far. Once an administrator publishes faculties, courses, and semester
            offerings, they will appear here live.
          </p>
        </div>
      ) : (
        <div className="mt-7 space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="glass-card-inset rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Published faculties
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {facultyTotal}
              </p>
            </div>
            <div className="glass-card-inset rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                {isFiltered ? 'Matching courses' : 'Published courses'}
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {courseTotal}
              </p>
            </div>
            <div className="glass-card-inset rounded-2xl p-5">
              <span className="font-technical text-[10px] tracking-[0.12em] text-white/55 uppercase">
                Active offerings
              </span>
              <p className="font-display mt-2 text-3xl font-light text-white">
                {offeringTotal}
              </p>
            </div>
          </div>

          {coursesQuery.data && coursesQuery.data.content.length > 0 ? (
            <div className="glass-card-inset overflow-x-auto rounded-2xl">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-white/12 bg-white/5">
                    <th className="font-technical px-4 py-3.5 text-[11px] font-medium tracking-[0.08em] text-white/60 uppercase">
                      Code
                    </th>
                    <th className="font-technical px-4 py-3.5 text-[11px] font-medium tracking-[0.08em] text-white/60 uppercase">
                      Course title
                    </th>
                    <th className="font-technical px-4 py-3.5 text-[11px] font-medium tracking-[0.08em] text-white/60 uppercase">
                      Department
                    </th>
                    <th className="font-technical px-4 py-3.5 text-right text-[11px] font-medium tracking-[0.08em] text-white/60 uppercase">
                      Credits
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {coursesQuery.data.content.map((course) => (
                    <tr
                      key={course.id}
                      className="border-b border-white/8 transition-colors duration-150 last:border-b-0 hover:bg-white/6"
                    >
                      <td className="font-technical px-4 py-3.5 text-xs font-semibold text-[var(--accent-amber)]">
                        {course.code}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-white">
                        {course.title}
                      </td>
                      <td className="px-4 py-3.5 text-[var(--text-secondary)]">
                        {course.departmentName}
                      </td>
                      <td className="font-technical px-4 py-3.5 text-right text-xs text-white/85">
                        {course.credits}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : isFiltered ? (
            <div className="glass-card-inset rounded-2xl p-6">
              <p className="font-display text-xl text-white">
                No courses match &ldquo;{debouncedQuery}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedQuery('');
                }}
                className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-white/20 bg-white/8 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-white/16"
              >
                Clear filter
              </button>
            </div>
          ) : null}

          {facultiesQuery.data && facultiesQuery.data.content.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
              <Users aria-hidden="true" className="h-4 w-4 text-[var(--accent-mist)]" />
              <span className="font-medium text-white">Faculties:</span>
              {facultiesQuery.data.content.map((faculty) => (
                <span
                  key={faculty.id}
                  className="rounded-full border border-white/15 bg-white/6 px-3 py-1 text-white/90"
                >
                  <span className="font-technical mr-1.5 text-[11px] text-[var(--accent-amber)]">
                    {faculty.code}
                  </span>
                  {faculty.name}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
