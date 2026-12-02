import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { StatusBadge } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import {
  adminQueryKeys,
  archiveAcademicYear,
  archiveCourse,
  archiveOffering,
  archiveSemester,
  createAcademicYear,
  createCourse,
  createOffering,
  createSemester,
  fetchAdminUsers,
  updateAcademicYear,
  updateCourse,
  updateOffering,
  updateSemester,
} from '../lib/adminApi';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchPublicAcademicYears,
  fetchPublicCourses,
  fetchPublicDepartments,
  fetchPublicOfferings,
  fetchPublicSemesters,
  publicQueryKeys,
} from '../lib/publicApi';
import type { AcademicYear, Course, Offering, Semester } from '../types/api';

type CatalogueAdminTab = 'years' | 'semesters' | 'courses' | 'offerings';

const PAGE_SIZE = 8;

const ADMIN_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.admin, icon: LayoutDashboard },
  {
    label: 'Faculties & Departments',
    href: ROUTES.adminOrganization,
    icon: Building2,
  },
  {
    label: 'Academic Catalogue',
    href: ROUTES.adminCatalogue,
    icon: BookOpen,
    active: true,
  },
];

export function AdminCataloguePage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();

  const isAdmin = Boolean(
    isAuthenticated &&
      (user?.roles.includes('ADMIN') || user?.roles.includes('SUPER_ADMIN')),
  );
  const canWrite = Boolean(user?.permissions.includes('CATALOGUE_WRITE'));
  const canArchive = Boolean(user?.permissions.includes('CATALOGUE_ARCHIVE'));
  const canReadUsers = Boolean(
    user?.permissions.includes('IDENTITY_READ') ||
      user?.permissions.includes('USER_READ') ||
      user?.roles.includes('SUPER_ADMIN'),
  );

  const [tab, setTab] = useState<CatalogueAdminTab>('courses');
  const [page, setPage] = useState(0);
  const [searchQ, setSearchQ] = useState('');
  const [filterYearId, setFilterYearId] = useState('');
  const [filterDeptId, setFilterDeptId] = useState('');
  const [filterCourseId, setFilterCourseId] = useState('');
  const [filterSemesterId, setFilterSemesterId] = useState('');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);

  // Academic Year form state
  const [editingYearId, setEditingYearId] = useState<string | null>(null);
  const [yearName, setYearName] = useState('');
  const [yearStartsOn, setYearStartsOn] = useState('');
  const [yearEndsOn, setYearEndsOn] = useState('');

  // Semester form state
  const [editingSemesterId, setEditingSemesterId] = useState<string | null>(
    null,
  );
  const [semYearId, setSemYearId] = useState('');
  const [semCode, setSemCode] = useState('');
  const [semName, setSemName] = useState('');
  const [semStartsOn, setSemStartsOn] = useState('');
  const [semEndsOn, setSemEndsOn] = useState('');

  // Course form state
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseDeptId, setCourseDeptId] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [courseCredits, setCourseCredits] = useState('3');
  const [courseDescription, setCourseDescription] = useState('');
  const [coursePrereqs, setCoursePrereqs] = useState<string[]>([]);

  // Offering form state
  const [editingOfferingId, setEditingOfferingId] = useState<string | null>(
    null,
  );
  const [offCourseId, setOffCourseId] = useState('');
  const [offSemesterId, setOffSemesterId] = useState('');
  const [offSectionCode, setOffSectionCode] = useState('');
  const [offCapacity, setOffCapacity] = useState('30');
  const [offProfessorIds, setOffProfessorIds] = useState<string[]>([]);

  // Reference lists
  const allDeptsQuery = useQuery({
    queryKey: publicQueryKeys.departments(0, 100, '', ''),
    queryFn: ({ signal }) => fetchPublicDepartments(0, 100, '', '', signal),
    enabled: isAdmin,
  });
  const allYearsQuery = useQuery({
    queryKey: publicQueryKeys.academicYears(0, 100, ''),
    queryFn: ({ signal }) => fetchPublicAcademicYears(0, 100, '', signal),
    enabled: isAdmin,
  });
  const allSemestersQuery = useQuery({
    queryKey: publicQueryKeys.semesters(0, 100, ''),
    queryFn: ({ signal }) => fetchPublicSemesters(0, 100, signal, ''),
    enabled: isAdmin,
  });
  const allCoursesQuery = useQuery({
    queryKey: publicQueryKeys.courses(0, 100, '', ''),
    queryFn: ({ signal }) => fetchPublicCourses(0, 100, '', signal, ''),
    enabled: isAdmin,
  });
  const usersQuery = useQuery({
    queryKey: adminQueryKeys.users(0, 100),
    queryFn: ({ signal }) => fetchAdminUsers(0, 100, signal),
    enabled: isAdmin && canReadUsers,
  });

  // Tab-specific paginated lists
  const yearsPageQuery = useQuery({
    queryKey: publicQueryKeys.academicYears(page, PAGE_SIZE, searchQ),
    queryFn: ({ signal }) =>
      fetchPublicAcademicYears(page, PAGE_SIZE, searchQ, signal),
    enabled: isAdmin && tab === 'years',
  });
  const semestersPageQuery = useQuery({
    queryKey: publicQueryKeys.semesters(page, PAGE_SIZE, filterYearId),
    queryFn: ({ signal }) =>
      fetchPublicSemesters(page, PAGE_SIZE, signal, filterYearId),
    enabled: isAdmin && tab === 'semesters',
  });
  const coursesPageQuery = useQuery({
    queryKey: publicQueryKeys.courses(page, PAGE_SIZE, searchQ, filterDeptId),
    queryFn: ({ signal }) =>
      fetchPublicCourses(page, PAGE_SIZE, searchQ, signal, filterDeptId),
    enabled: isAdmin && tab === 'courses',
  });
  const offeringsPageQuery = useQuery({
    queryKey: publicQueryKeys.offerings(
      page,
      PAGE_SIZE,
      searchQ,
      filterCourseId,
      filterSemesterId,
    ),
    queryFn: ({ signal }) =>
      fetchPublicOfferings(page, PAGE_SIZE, signal, {
        q: searchQ,
        courseId: filterCourseId,
        semesterId: filterSemesterId,
      }),
    enabled: isAdmin && tab === 'offerings',
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (tab === 'years') {
        const payload = {
          name: yearName.trim(),
          startsOn: yearStartsOn,
          endsOn: yearEndsOn,
        };
        if (editingYearId) await updateAcademicYear(editingYearId, payload);
        else await createAcademicYear(payload);
      } else if (tab === 'semesters') {
        const payload = {
          academicYearId: semYearId,
          code: semCode.trim(),
          name: semName.trim(),
          startsOn: semStartsOn,
          endsOn: semEndsOn,
        };
        if (editingSemesterId)
          await updateSemester(editingSemesterId, payload);
        else await createSemester(payload);
      } else if (tab === 'courses') {
        const payload = {
          departmentId: courseDeptId,
          code: courseCode.trim(),
          title: courseTitle.trim(),
          description: courseDescription.trim() || null,
          credits: Number(courseCredits),
          prerequisiteIds: coursePrereqs,
        };
        if (editingCourseId) await updateCourse(editingCourseId, payload);
        else await createCourse(payload);
      } else {
        const payload = {
          courseId: offCourseId,
          semesterId: offSemesterId,
          sectionCode: offSectionCode.trim(),
          capacity: Number(offCapacity),
          professorIds: offProfessorIds,
        };
        if (editingOfferingId)
          await updateOffering(editingOfferingId, payload);
        else await createOffering(payload);
      }
    },
    onSuccess: () => {
      setFeedback('Catalogue record saved.');
      setFormError(null);
      resetForms();
      void queryClient.invalidateQueries({ queryKey: ['public'] });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: async (id: string) => {
      if (tab === 'years') await archiveAcademicYear(id);
      else if (tab === 'semesters') await archiveSemester(id);
      else if (tab === 'courses') await archiveCourse(id);
      else await archiveOffering(id);
    },
    onSuccess: () => {
      setConfirmArchiveId(null);
      setFeedback('Catalogue record archived.');
      void queryClient.invalidateQueries({ queryKey: ['public'] });
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="ADMIN WORKSPACE"
        title="Restoring your session"
        description="Verifying your catalogue permissions."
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

  if (!isAdmin) {
    return <Navigate to={ROUTES.unauthorized} replace />;
  }

  function resetForms() {
    setEditingYearId(null);
    setYearName('');
    setYearStartsOn('');
    setYearEndsOn('');
    setEditingSemesterId(null);
    setSemCode('');
    setSemName('');
    setSemStartsOn('');
    setSemEndsOn('');
    setEditingCourseId(null);
    setCourseCode('');
    setCourseTitle('');
    setCourseCredits('3');
    setCourseDescription('');
    setCoursePrereqs([]);
    setEditingOfferingId(null);
    setOffSectionCode('');
    setOffCapacity('30');
    setOffProfessorIds([]);
  }

  function handleTabSwitch(next: CatalogueAdminTab) {
    setTab(next);
    setPage(0);
    setSearchQ('');
    setFormError(null);
    setConfirmArchiveId(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFeedback(null);

    if (tab === 'years') {
      if (!yearName.trim() || !yearStartsOn || !yearEndsOn) {
        setFormError('Year name, start date, and end date are required.');
        return;
      }
    } else if (tab === 'semesters') {
      if (
        !semYearId ||
        !semCode.trim() ||
        !semName.trim() ||
        !semStartsOn ||
        !semEndsOn
      ) {
        setFormError(
          'Academic year, semester code, name, and dates are required.',
        );
        return;
      }
    } else if (tab === 'courses') {
      const creditsNum = Number(courseCredits);
      if (
        !courseDeptId ||
        !courseCode.trim() ||
        !courseTitle.trim() ||
        !Number.isInteger(creditsNum) ||
        creditsNum < 1 ||
        creditsNum > 30
      ) {
        setFormError(
          'Department, code, title, and integer credits (1–30) are required.',
        );
        return;
      }
    } else {
      const capNum = Number(offCapacity);
      if (
        !offCourseId ||
        !offSemesterId ||
        !offSectionCode.trim() ||
        !Number.isInteger(capNum) ||
        capNum < 1
      ) {
        setFormError(
          'Course, semester, section code, and positive capacity are required.',
        );
        return;
      }
    }

    saveMutation.mutate();
  }

  function editYear(y: AcademicYear) {
    setEditingYearId(y.id);
    setYearName(y.name);
    setYearStartsOn(y.startsOn);
    setYearEndsOn(y.endsOn);
  }

  function editSemester(s: Semester) {
    setEditingSemesterId(s.id);
    setSemYearId(s.academicYearId);
    setSemCode(s.code);
    setSemName(s.name);
    setSemStartsOn(s.startsOn);
    setSemEndsOn(s.endsOn);
  }

  function editCourse(c: Course) {
    setEditingCourseId(c.id);
    setCourseDeptId(c.departmentId);
    setCourseCode(c.code);
    setCourseTitle(c.title);
    setCourseCredits(String(c.credits));
    setCourseDescription(c.description ?? '');
    setCoursePrereqs(c.prerequisiteIds);
  }

  function editOffering(o: Offering) {
    setEditingOfferingId(o.id);
    setOffCourseId(o.courseId);
    setOffSemesterId(o.semesterId);
    setOffSectionCode(o.sectionCode);
    setOffCapacity(String(o.capacity));
    setOffProfessorIds(o.professorIds);
  }

  const professors = (usersQuery.data?.content ?? []).filter((u) =>
    u.roles.includes('PROFESSOR'),
  );
  const departments = allDeptsQuery.data?.content ?? [];
  const years = allYearsQuery.data?.content ?? [];
  const semesters = allSemestersQuery.data?.content ?? [];
  const courses = allCoursesQuery.data?.content ?? [];

  const activeQuery =
    tab === 'years'
      ? yearsPageQuery
      : tab === 'semesters'
        ? semestersPageQuery
        : tab === 'courses'
          ? coursesPageQuery
          : offeringsPageQuery;

  const totalPages = activeQuery.data?.totalPages ?? 0;

  return (
    <AppShell
      roleLabel={user.roles.includes('SUPER_ADMIN') ? 'SUPER_ADMIN' : 'ADMIN'}
      eyebrow="CATALOGUE ADMINISTRATION"
      title="Academic catalogue"
      navItems={ADMIN_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                YEARS · SEMESTERS · COURSES · OFFERINGS
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Academic catalogue workspace
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                tone={canWrite ? 'teal' : 'brass'}
                label={canWrite ? 'CATALOGUE_WRITE' : 'Read-only'}
              />
              <StatusBadge
                tone={canArchive ? 'teal' : 'neutral'}
                label={canArchive ? 'CATALOGUE_ARCHIVE' : 'Archive restricted'}
              />
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Catalogue entity tabs"
            className="mt-4 inline-flex flex-wrap rounded-xl border border-white/15 bg-black/25 p-1"
          >
            {(
              [
                ['years', 'Academic Years'],
                ['semesters', 'Semesters'],
                ['courses', 'Courses'],
                ['offerings', 'Offerings'],
              ] as Array<[CatalogueAdminTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => handleTabSwitch(id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                  tab === id
                    ? 'bg-white text-[#0b141a]'
                    : 'text-[var(--text-secondary)] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            {tab !== 'semesters' ? (
              <input
                type="search"
                aria-label="Search catalogue records"
                value={searchQ}
                onChange={(event) => {
                  setSearchQ(event.target.value);
                  setPage(0);
                }}
                placeholder="Search…"
                className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40"
              />
            ) : null}

            {tab === 'semesters' ? (
              <select
                aria-label="Filter semesters by academic year"
                value={filterYearId}
                onChange={(event) => {
                  setFilterYearId(event.target.value);
                  setPage(0);
                }}
                className="rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
              >
                <option value="">All academic years</option>
                {years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
              </select>
            ) : null}

            {tab === 'courses' ? (
              <select
                aria-label="Filter courses by department"
                value={filterDeptId}
                onChange={(event) => {
                  setFilterDeptId(event.target.value);
                  setPage(0);
                }}
                className="rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
              >
                <option value="">All departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} · {d.name}
                  </option>
                ))}
              </select>
            ) : null}

            {tab === 'offerings' ? (
              <>
                <select
                  aria-label="Filter offerings by course"
                  value={filterCourseId}
                  onChange={(event) => {
                    setFilterCourseId(event.target.value);
                    setPage(0);
                  }}
                  className="rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
                >
                  <option value="">All courses</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.title}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter offerings by semester"
                  value={filterSemesterId}
                  onChange={(event) => {
                    setFilterSemesterId(event.target.value);
                    setPage(0);
                  }}
                  className="rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
                >
                  <option value="">All semesters</option>
                  {semesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </>
            ) : null}
          </div>
        </section>

        {feedback ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-2xl border border-[#72c6b4]/40 bg-[#0f2b27]/75 p-4 text-sm text-[#d4f7ef]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{feedback}</span>
          </div>
        ) : null}

        {canWrite ? (
          <section className="glass-panel rounded-2xl p-5 sm:p-6">
            <h2 className="font-display border-b border-white/10 pb-3 text-lg font-medium text-white">
              {tab === 'years'
                ? editingYearId
                  ? 'Edit academic year'
                  : 'Create academic year'
                : tab === 'semesters'
                  ? editingSemesterId
                    ? 'Edit semester'
                    : 'Create semester'
                  : tab === 'courses'
                    ? editingCourseId
                      ? 'Edit course'
                      : 'Create course'
                    : editingOfferingId
                      ? 'Edit offering'
                      : 'Create offering'}
            </h2>

            <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-12">
              {tab === 'years' ? (
                <>
                  <label className="sm:col-span-4">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Year name
                    </span>
                    <input
                      type="text"
                      aria-label="Academic year name"
                      value={yearName}
                      onChange={(e) => setYearName(e.target.value)}
                      placeholder="2026-2027"
                      className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="sm:col-span-4">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Starts on
                    </span>
                    <input
                      type="date"
                      aria-label="Academic year start date"
                      value={yearStartsOn}
                      onChange={(e) => setYearStartsOn(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="sm:col-span-4">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Ends on
                    </span>
                    <input
                      type="date"
                      aria-label="Academic year end date"
                      value={yearEndsOn}
                      onChange={(e) => setYearEndsOn(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                    />
                  </label>
                </>
              ) : tab === 'semesters' ? (
                <>
                  <label className="sm:col-span-3">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Academic year
                    </span>
                    <select
                      aria-label="Semester academic year"
                      value={semYearId}
                      onChange={(e) => setSemYearId(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
                    >
                      <option value="">Select year…</option>
                      {years.map((y) => (
                        <option key={y.id} value={y.id}>
                          {y.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sm:col-span-2">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Code
                    </span>
                    <input
                      type="text"
                      aria-label="Semester code"
                      value={semCode}
                      onChange={(e) => setSemCode(e.target.value)}
                      placeholder="F26"
                      className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="sm:col-span-3">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Name
                    </span>
                    <input
                      type="text"
                      aria-label="Semester name"
                      value={semName}
                      onChange={(e) => setSemName(e.target.value)}
                      placeholder="Fall 2026"
                      className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="sm:col-span-2">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Starts on
                    </span>
                    <input
                      type="date"
                      aria-label="Semester start date"
                      value={semStartsOn}
                      onChange={(e) => setSemStartsOn(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="sm:col-span-2">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Ends on
                    </span>
                    <input
                      type="date"
                      aria-label="Semester end date"
                      value={semEndsOn}
                      onChange={(e) => setSemEndsOn(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                    />
                  </label>
                </>
              ) : tab === 'courses' ? (
                <>
                  <label className="sm:col-span-3">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Department
                    </span>
                    <select
                      aria-label="Course department"
                      value={courseDeptId}
                      onChange={(e) => setCourseDeptId(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
                    >
                      <option value="">Select department…</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} · {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sm:col-span-2">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Code
                    </span>
                    <input
                      type="text"
                      aria-label="Course code"
                      value={courseCode}
                      onChange={(e) => setCourseCode(e.target.value)}
                      placeholder="CS201"
                      className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="sm:col-span-5">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Title
                    </span>
                    <input
                      type="text"
                      aria-label="Course title"
                      value={courseTitle}
                      onChange={(e) => setCourseTitle(e.target.value)}
                      placeholder="Data Structures"
                      className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="sm:col-span-2">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Credits
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      aria-label="Course credits"
                      value={courseCredits}
                      onChange={(e) => setCourseCredits(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="sm:col-span-12">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Description
                    </span>
                    <input
                      type="text"
                      aria-label="Course description"
                      value={courseDescription}
                      onChange={(e) => setCourseDescription(e.target.value)}
                      placeholder="Optional course description"
                      className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                    />
                  </label>
                  {courses.length > 0 ? (
                    <fieldset className="sm:col-span-12">
                      <legend className="font-technical mb-1.5 text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                        Prerequisites
                      </legend>
                      <div className="flex flex-wrap gap-2">
                        {courses
                          .filter((c) => c.id !== editingCourseId)
                          .map((c) => {
                            const checked = coursePrereqs.includes(c.id);
                            return (
                              <label
                                key={c.id}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-xs text-white"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setCoursePrereqs((prev) =>
                                      checked
                                        ? prev.filter((id) => id !== c.id)
                                        : [...prev, c.id],
                                    )
                                  }
                                />
                                <span>{c.code}</span>
                              </label>
                            );
                          })}
                      </div>
                    </fieldset>
                  ) : null}
                </>
              ) : (
                <>
                  <label className="sm:col-span-4">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Course
                    </span>
                    <select
                      aria-label="Offering course"
                      value={offCourseId}
                      onChange={(e) => setOffCourseId(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
                    >
                      <option value="">Select course…</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} · {c.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sm:col-span-4">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Semester
                    </span>
                    <select
                      aria-label="Offering semester"
                      value={offSemesterId}
                      onChange={(e) => setOffSemesterId(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
                    >
                      <option value="">Select semester…</option>
                      {semesters.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.code})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sm:col-span-2">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Section
                    </span>
                    <input
                      type="text"
                      aria-label="Offering section"
                      value={offSectionCode}
                      onChange={(e) => setOffSectionCode(e.target.value)}
                      placeholder="A"
                      className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="sm:col-span-2">
                    <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                      Capacity
                    </span>
                    <input
                      type="number"
                      min={1}
                      aria-label="Offering capacity"
                      value={offCapacity}
                      onChange={(e) => setOffCapacity(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                    />
                  </label>
                  {professors.length > 0 ? (
                    <fieldset className="sm:col-span-12">
                      <legend className="font-technical mb-1.5 text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                        Assigned professors
                      </legend>
                      <div className="flex flex-wrap gap-2">
                        {professors.map((p) => {
                          const checked = offProfessorIds.includes(p.id);
                          return (
                            <label
                              key={p.id}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-xs text-white"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setOffProfessorIds((prev) =>
                                    checked
                                      ? prev.filter((id) => id !== p.id)
                                      : [...prev, p.id],
                                  )
                                }
                              />
                              <span>{p.displayName}</span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  ) : null}
                </>
              )}

              {formError || saveMutation.isError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-3 text-xs text-[#ffd7ce] sm:col-span-12"
                >
                  {formError ?? normalizeApiError(saveMutation.error).message}
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2 sm:col-span-12">
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0b141a] disabled:opacity-50"
                >
                  {saveMutation.isPending ? 'Saving…' : 'Save record'}
                </button>
                <button
                  type="button"
                  onClick={resetForms}
                  className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs text-white"
                >
                  Clear form
                </button>
              </div>
            </form>
          </section>
        ) : null}

        {archiveMutation.isError ? (
          <div
            role="alert"
            className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-3 text-xs text-[#ffd7ce]"
          >
            {normalizeApiError(archiveMutation.error).message}
          </div>
        ) : null}

        <section
          aria-label="Catalogue table"
          className="glass-panel overflow-x-auto rounded-2xl p-5 sm:p-6"
        >
          {activeQuery.isLoading ? (
            <p className="text-xs text-[var(--text-secondary)]">Loading…</p>
          ) : activeQuery.isError ? (
            <div role="alert" className="text-xs text-[#ffd7ce]">
              {normalizeApiError(activeQuery.error).message}
            </div>
          ) : (activeQuery.data?.content.length ?? 0) === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              No records match the current filter.
            </p>
          ) : tab === 'years' ? (
            <table className="w-full min-w-[520px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/15 font-technical text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  <th scope="col" className="py-2 pr-3">Name</th>
                  <th scope="col" className="py-2 pr-3">Starts on</th>
                  <th scope="col" className="py-2 pr-3">Ends on</th>
                  <th scope="col" className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {(yearsPageQuery.data?.content ?? []).map((y) => (
                  <tr key={y.id}>
                    <td className="py-3 pr-3 font-medium text-white">{y.name}</td>
                    <td className="py-3 pr-3">{y.startsOn}</td>
                    <td className="py-3 pr-3">{y.endsOn}</td>
                    <td className="py-3">
                      <div className="flex gap-2">
                        {canWrite ? (
                          <button type="button" onClick={() => editYear(y)} className="rounded-lg border border-white/15 px-2.5 py-1">Edit</button>
                        ) : null}
                        {canArchive ? (
                          confirmArchiveId === y.id ? (
                            <>
                              <button type="button" onClick={() => archiveMutation.mutate(y.id)} className="rounded-lg bg-[#f0836d] px-2.5 py-1 font-semibold text-[#1a0a07]">Confirm archive</button>
                              <button type="button" onClick={() => setConfirmArchiveId(null)} className="rounded-lg border border-white/15 px-2.5 py-1">Cancel</button>
                            </>
                          ) : (
                            <button type="button" onClick={() => setConfirmArchiveId(y.id)} className="rounded-lg border border-[#f0836d]/40 px-2.5 py-1 text-[#ffd7ce]">Archive</button>
                          )
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : tab === 'semesters' ? (
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/15 font-technical text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  <th scope="col" className="py-2 pr-3">Code</th>
                  <th scope="col" className="py-2 pr-3">Name</th>
                  <th scope="col" className="py-2 pr-3">Academic Year</th>
                  <th scope="col" className="py-2 pr-3">Dates</th>
                  <th scope="col" className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {(semestersPageQuery.data?.content ?? []).map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 pr-3 font-medium text-white">{s.code}</td>
                    <td className="py-3 pr-3">{s.name}</td>
                    <td className="py-3 pr-3">{s.academicYearName}</td>
                    <td className="py-3 pr-3">{s.startsOn} – {s.endsOn}</td>
                    <td className="py-3">
                      <div className="flex gap-2">
                        {canWrite ? (
                          <button type="button" onClick={() => editSemester(s)} className="rounded-lg border border-white/15 px-2.5 py-1">Edit</button>
                        ) : null}
                        {canArchive ? (
                          confirmArchiveId === s.id ? (
                            <>
                              <button type="button" onClick={() => archiveMutation.mutate(s.id)} className="rounded-lg bg-[#f0836d] px-2.5 py-1 font-semibold text-[#1a0a07]">Confirm archive</button>
                              <button type="button" onClick={() => setConfirmArchiveId(null)} className="rounded-lg border border-white/15 px-2.5 py-1">Cancel</button>
                            </>
                          ) : (
                            <button type="button" onClick={() => setConfirmArchiveId(s.id)} className="rounded-lg border border-[#f0836d]/40 px-2.5 py-1 text-[#ffd7ce]">Archive</button>
                          )
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : tab === 'courses' ? (
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/15 font-technical text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  <th scope="col" className="py-2 pr-3">Code</th>
                  <th scope="col" className="py-2 pr-3">Title</th>
                  <th scope="col" className="py-2 pr-3">Department</th>
                  <th scope="col" className="py-2 pr-3">Credits</th>
                  <th scope="col" className="py-2 pr-3">Prerequisites</th>
                  <th scope="col" className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {(coursesPageQuery.data?.content ?? []).map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 pr-3 font-medium text-white">{c.code}</td>
                    <td className="py-3 pr-3">{c.title}</td>
                    <td className="py-3 pr-3">{c.departmentName}</td>
                    <td className="py-3 pr-3">{c.credits}</td>
                    <td className="py-3 pr-3">{c.prerequisiteIds.length}</td>
                    <td className="py-3">
                      <div className="flex gap-2">
                        {canWrite ? (
                          <button type="button" onClick={() => editCourse(c)} className="rounded-lg border border-white/15 px-2.5 py-1">Edit</button>
                        ) : null}
                        {canArchive ? (
                          confirmArchiveId === c.id ? (
                            <>
                              <button type="button" onClick={() => archiveMutation.mutate(c.id)} className="rounded-lg bg-[#f0836d] px-2.5 py-1 font-semibold text-[#1a0a07]">Confirm archive</button>
                              <button type="button" onClick={() => setConfirmArchiveId(null)} className="rounded-lg border border-white/15 px-2.5 py-1">Cancel</button>
                            </>
                          ) : (
                            <button type="button" onClick={() => setConfirmArchiveId(c.id)} className="rounded-lg border border-[#f0836d]/40 px-2.5 py-1 text-[#ffd7ce]">Archive</button>
                          )
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/15 font-technical text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  <th scope="col" className="py-2 pr-3">Course</th>
                  <th scope="col" className="py-2 pr-3">Section</th>
                  <th scope="col" className="py-2 pr-3">Semester</th>
                  <th scope="col" className="py-2 pr-3">Capacity</th>
                  <th scope="col" className="py-2 pr-3">Professors</th>
                  <th scope="col" className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {(offeringsPageQuery.data?.content ?? []).map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 pr-3 font-medium text-white">{o.courseCode} · {o.courseTitle}</td>
                    <td className="py-3 pr-3">{o.sectionCode}</td>
                    <td className="py-3 pr-3">{o.semesterName}</td>
                    <td className="py-3 pr-3">{o.capacity}</td>
                    <td className="py-3 pr-3">{o.professorIds.length}</td>
                    <td className="py-3">
                      <div className="flex gap-2">
                        {canWrite ? (
                          <button type="button" onClick={() => editOffering(o)} className="rounded-lg border border-white/15 px-2.5 py-1">Edit</button>
                        ) : null}
                        {canArchive ? (
                          confirmArchiveId === o.id ? (
                            <>
                              <button type="button" onClick={() => archiveMutation.mutate(o.id)} className="rounded-lg bg-[#f0836d] px-2.5 py-1 font-semibold text-[#1a0a07]">Confirm archive</button>
                              <button type="button" onClick={() => setConfirmArchiveId(null)} className="rounded-lg border border-white/15 px-2.5 py-1">Cancel</button>
                            </>
                          ) : (
                            <button type="button" onClick={() => setConfirmArchiveId(o.id)} className="rounded-lg border border-[#f0836d]/40 px-2.5 py-1 text-[#ffd7ce]">Archive</button>
                          )
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {totalPages > 1 ? (
            <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
              <span>Page {page + 1} of {totalPages}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 disabled:opacity-40"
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
