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
  RefreshCw,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { StatusBadge } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import {
  archiveDepartment,
  archiveFaculty,
  createDepartment,
  createFaculty,
  updateDepartment,
  updateFaculty,
} from '../lib/adminApi';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchPublicDepartments,
  fetchPublicFaculties,
  publicQueryKeys,
} from '../lib/publicApi';
import type { Department, Faculty } from '../types/api';

const PAGE_SIZE = 8;

const ADMIN_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.admin, icon: LayoutDashboard },
  {
    label: 'Faculties & Departments',
    href: ROUTES.adminOrganization,
    icon: Building2,
    active: true,
  },
  { label: 'Academic Catalogue', href: ROUTES.adminCatalogue, icon: BookOpen },
];

export function AdminOrganizationPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();

  const isAdmin = Boolean(
    isAuthenticated &&
      (user?.roles.includes('ADMIN') || user?.roles.includes('SUPER_ADMIN')),
  );
  const canWrite = Boolean(user?.permissions.includes('CATALOGUE_WRITE'));
  const canArchive = Boolean(user?.permissions.includes('CATALOGUE_ARCHIVE'));

  const [facultyQuery, setFacultyQuery] = useState('');
  const [facultyPage, setFacultyPage] = useState(0);
  const [deptFacultyFilter, setDeptFacultyFilter] = useState('');
  const [deptQuery, setDeptQuery] = useState('');
  const [deptPage, setDeptPage] = useState(0);

  const [editingFacultyId, setEditingFacultyId] = useState<string | null>(null);
  const [facultyCode, setFacultyCode] = useState('');
  const [facultyName, setFacultyName] = useState('');
  const [facultyDescription, setFacultyDescription] = useState('');
  const [facultyError, setFacultyError] = useState<string | null>(null);
  const [confirmArchiveFacultyId, setConfirmArchiveFacultyId] = useState<
    string | null
  >(null);

  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [deptFacultyId, setDeptFacultyId] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [deptDescription, setDeptDescription] = useState('');
  const [deptError, setDeptError] = useState<string | null>(null);
  const [confirmArchiveDeptId, setConfirmArchiveDeptId] = useState<
    string | null
  >(null);

  const [feedback, setFeedback] = useState<string | null>(null);

  const allFacultiesQuery = useQuery({
    queryKey: publicQueryKeys.faculties(0, 100, ''),
    queryFn: ({ signal }) => fetchPublicFaculties(0, 100, signal, ''),
    enabled: isAdmin,
  });

  const facultiesQuery = useQuery({
    queryKey: publicQueryKeys.faculties(facultyPage, PAGE_SIZE, facultyQuery),
    queryFn: ({ signal }) =>
      fetchPublicFaculties(facultyPage, PAGE_SIZE, signal, facultyQuery),
    enabled: isAdmin,
  });

  const departmentsQuery = useQuery({
    queryKey: publicQueryKeys.departments(
      deptPage,
      PAGE_SIZE,
      deptFacultyFilter,
      deptQuery,
    ),
    queryFn: ({ signal }) =>
      fetchPublicDepartments(
        deptPage,
        PAGE_SIZE,
        deptFacultyFilter,
        deptQuery,
        signal,
      ),
    enabled: isAdmin,
  });

  const saveFacultyMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        code: facultyCode.trim(),
        name: facultyName.trim(),
        description: facultyDescription.trim() || null,
      };
      if (editingFacultyId) {
        await updateFaculty(editingFacultyId, payload);
      } else {
        await createFaculty(payload);
      }
    },
    onSuccess: () => {
      setFeedback(editingFacultyId ? 'Faculty updated.' : 'Faculty created.');
      setEditingFacultyId(null);
      setFacultyCode('');
      setFacultyName('');
      setFacultyDescription('');
      setFacultyError(null);
      void queryClient.invalidateQueries({ queryKey: ['public', 'faculties'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'departments'] });
    },
  });

  const archiveFacultyMutation = useMutation({
    mutationFn: (id: string) => archiveFaculty(id),
    onSuccess: () => {
      setConfirmArchiveFacultyId(null);
      setFeedback('Faculty archived.');
      void queryClient.invalidateQueries({ queryKey: ['public', 'faculties'] });
    },
  });

  const saveDeptMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        facultyId: deptFacultyId,
        code: deptCode.trim(),
        name: deptName.trim(),
        description: deptDescription.trim() || null,
      };
      if (editingDeptId) {
        await updateDepartment(editingDeptId, payload);
      } else {
        await createDepartment(payload);
      }
    },
    onSuccess: () => {
      setFeedback(
        editingDeptId ? 'Department updated.' : 'Department created.',
      );
      setEditingDeptId(null);
      setDeptCode('');
      setDeptName('');
      setDeptDescription('');
      setDeptError(null);
      void queryClient.invalidateQueries({ queryKey: ['public', 'departments'] });
    },
  });

  const archiveDeptMutation = useMutation({
    mutationFn: (id: string) => archiveDepartment(id),
    onSuccess: () => {
      setConfirmArchiveDeptId(null);
      setFeedback('Department archived.');
      void queryClient.invalidateQueries({ queryKey: ['public', 'departments'] });
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="ADMIN WORKSPACE"
        title="Restoring your session"
        description="Verifying your administrative permissions."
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

  if (!isAdmin) {
    return <Navigate to={ROUTES.unauthorized} replace />;
  }

  function startEditFaculty(faculty: Faculty) {
    setEditingFacultyId(faculty.id);
    setFacultyCode(faculty.code);
    setFacultyName(faculty.name);
    setFacultyDescription(faculty.description ?? '');
    setFacultyError(null);
  }

  function startEditDepartment(dept: Department) {
    setEditingDeptId(dept.id);
    setDeptFacultyId(dept.facultyId);
    setDeptCode(dept.code);
    setDeptName(dept.name);
    setDeptDescription(dept.description ?? '');
    setDeptError(null);
  }

  function handleFacultySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFacultyError(null);
    setFeedback(null);
    if (!facultyCode.trim() || !facultyName.trim()) {
      setFacultyError('Faculty code and name are required.');
      return;
    }
    saveFacultyMutation.mutate();
  }

  function handleDeptSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDeptError(null);
    setFeedback(null);
    if (!deptFacultyId) {
      setDeptError('Select a parent faculty.');
      return;
    }
    if (!deptCode.trim() || !deptName.trim()) {
      setDeptError('Department code and name are required.');
      return;
    }
    saveDeptMutation.mutate();
  }

  const faculties = facultiesQuery.data?.content ?? [];
  const allFaculties = allFacultiesQuery.data?.content ?? [];
  const departments = departmentsQuery.data?.content ?? [];

  return (
    <AppShell
      roleLabel={user.roles.includes('SUPER_ADMIN') ? 'SUPER_ADMIN' : 'ADMIN'}
      eyebrow="ORGANIZATION STRUCTURE"
      title="Faculties & departments"
      navItems={ADMIN_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-(--accent-mist) uppercase">
                ACADEMIC HIERARCHY
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Faculties and departments
              </h1>
              <p className="mt-1.5 text-sm text-(--text-secondary)">
                Search, create, edit, and safely archive faculties and child
                departments using the live catalogue APIs.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusBadge
                tone={canWrite ? 'teal' : 'brass'}
                label={canWrite ? 'CATALOGUE_WRITE' : 'Read-only (no write)'}
              />
              <StatusBadge
                tone={canArchive ? 'teal' : 'neutral'}
                label={canArchive ? 'CATALOGUE_ARCHIVE' : 'Archive restricted'}
              />
            </div>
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

        <section
          aria-label="Faculties management"
          className="glass-panel rounded-2xl p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-medium text-white">
              Faculties
            </h2>
            <input
              type="search"
              aria-label="Search faculties"
              value={facultyQuery}
              onChange={(event) => {
                setFacultyQuery(event.target.value);
                setFacultyPage(0);
              }}
              placeholder="Search faculties…"
              className="rounded-xl border border-white/15 bg-white/4 px-3 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-white/35 focus:outline-none"
            />
          </div>

          {canWrite ? (
            <form
              onSubmit={handleFacultySubmit}
              className="mt-4 grid gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 sm:grid-cols-12"
            >
              <label className="sm:col-span-3">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-(--text-secondary) uppercase">
                  Code
                </span>
                <input
                  type="text"
                  maxLength={24}
                  aria-label="Faculty code"
                  value={facultyCode}
                  onChange={(event) => setFacultyCode(event.target.value)}
                  placeholder="ENG"
                  className="w-full rounded-xl border border-white/15 bg-white/4 px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="sm:col-span-4">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-(--text-secondary) uppercase">
                  Name
                </span>
                <input
                  type="text"
                  maxLength={160}
                  aria-label="Faculty name"
                  value={facultyName}
                  onChange={(event) => setFacultyName(event.target.value)}
                  placeholder="Engineering"
                  className="w-full rounded-xl border border-white/15 bg-white/4 px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="sm:col-span-5">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-(--text-secondary) uppercase">
                  Description
                </span>
                <input
                  type="text"
                  maxLength={1000}
                  aria-label="Faculty description"
                  value={facultyDescription}
                  onChange={(event) => setFacultyDescription(event.target.value)}
                  placeholder="Optional description"
                  className="w-full rounded-xl border border-white/15 bg-white/4 px-3 py-2 text-xs text-white"
                />
              </label>

              {facultyError || saveFacultyMutation.isError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-3 text-xs text-[#ffd7ce] sm:col-span-12"
                >
                  {facultyError ??
                    normalizeApiError(saveFacultyMutation.error).message}
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2 sm:col-span-12">
                <button
                  type="submit"
                  disabled={saveFacultyMutation.isPending}
                  className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[#176b68] bg-[#176b68] px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:border-[#125956] hover:bg-[#125956] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#176b68] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saveFacultyMutation.isPending
                    ? 'Saving…'
                    : editingFacultyId
                      ? 'Save faculty'
                      : 'Create faculty'}
                </button>
                {editingFacultyId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFacultyId(null);
                      setFacultyCode('');
                      setFacultyName('');
                      setFacultyDescription('');
                    }}
                    className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs text-white"
                  >
                    Cancel edit
                  </button>
                ) : null}
              </div>
            </form>
          ) : null}

          {archiveFacultyMutation.isError ? (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-3 text-xs text-[#ffd7ce]"
            >
              {normalizeApiError(archiveFacultyMutation.error).message}
            </div>
          ) : null}

          {facultiesQuery.isLoading ? (
            <p className="mt-4 text-xs text-(--text-secondary)">
              Loading faculties…
            </p>
          ) : facultiesQuery.isError ? (
            <div role="alert" className="mt-4 text-xs text-[#ffd7ce]">
              <p>{normalizeApiError(facultiesQuery.error).message}</p>
              <button
                type="button"
                onClick={() => facultiesQuery.refetch()}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-white"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : faculties.length === 0 ? (
            <p className="mt-4 text-xs text-(--text-secondary)">
              No faculties found.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {faculties.map((f) => (
                <li
                  key={f.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-technical text-[10px] tracking-widest text-(--accent-mist) uppercase">
                      {f.code}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-white">
                      {f.name}
                    </p>
                    {f.description ? (
                      <p className="mt-0.5 text-(--text-secondary)">
                        {f.description}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canWrite ? (
                      <button
                        type="button"
                        onClick={() => startEditFaculty(f)}
                        className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-white"
                      >
                        Edit
                      </button>
                    ) : null}
                    {canArchive ? (
                      confirmArchiveFacultyId === f.id ? (
                        <>
                          <button
                            type="button"
                            disabled={archiveFacultyMutation.isPending}
                            onClick={() => archiveFacultyMutation.mutate(f.id)}
                            className="rounded-lg bg-[#f0836d] px-3 py-1.5 text-xs font-semibold text-[#1a0a07]"
                          >
                            Confirm archive
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmArchiveFacultyId(null)}
                            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmArchiveFacultyId(f.id)}
                          className="rounded-lg border border-[#f0836d]/40 px-3 py-1.5 text-xs text-[#ffd7ce]"
                        >
                          Archive
                        </button>
                      )
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {(facultiesQuery.data?.totalPages ?? 0) > 1 ? (
            <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
              <span>
                Page {facultyPage + 1} of {facultiesQuery.data?.totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={facultyPage === 0}
                  onClick={() => setFacultyPage((p) => Math.max(0, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={facultyPage + 1 >= (facultiesQuery.data?.totalPages ?? 0)}
                  onClick={() => setFacultyPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}
        </section>

        <section
          aria-label="Departments management"
          className="glass-panel rounded-2xl p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-medium text-white">
              Departments
            </h2>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter departments by faculty"
                value={deptFacultyFilter}
                onChange={(event) => {
                  setDeptFacultyFilter(event.target.value);
                  setDeptPage(0);
                }}
                className="rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-1.5 text-xs text-white"
              >
                <option value="">All faculties</option>
                {allFaculties.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code} · {f.name}
                  </option>
                ))}
              </select>
              <input
                type="search"
                aria-label="Search departments"
                value={deptQuery}
                onChange={(event) => {
                  setDeptQuery(event.target.value);
                  setDeptPage(0);
                }}
                placeholder="Search departments…"
                className="rounded-xl border border-white/15 bg-white/4 px-3 py-1.5 text-xs text-white placeholder:text-white/40"
              />
            </div>
          </div>

          {canWrite ? (
            <form
              onSubmit={handleDeptSubmit}
              className="mt-4 grid gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 sm:grid-cols-12"
            >
              <label className="sm:col-span-3">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-(--text-secondary) uppercase">
                  Parent Faculty
                </span>
                <select
                  aria-label="Department parent faculty"
                  value={deptFacultyId}
                  onChange={(event) => setDeptFacultyId(event.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
                >
                  <option value="">Select faculty…</option>
                  {allFaculties.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.code} · {f.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-2">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-(--text-secondary) uppercase">
                  Code
                </span>
                <input
                  type="text"
                  maxLength={24}
                  aria-label="Department code"
                  value={deptCode}
                  onChange={(event) => setDeptCode(event.target.value)}
                  placeholder="CS"
                  className="w-full rounded-xl border border-white/15 bg-white/4 px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="sm:col-span-3">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-(--text-secondary) uppercase">
                  Name
                </span>
                <input
                  type="text"
                  maxLength={160}
                  aria-label="Department name"
                  value={deptName}
                  onChange={(event) => setDeptName(event.target.value)}
                  placeholder="Computer Science"
                  className="w-full rounded-xl border border-white/15 bg-white/4 px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="sm:col-span-4">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-(--text-secondary) uppercase">
                  Description
                </span>
                <input
                  type="text"
                  maxLength={1000}
                  aria-label="Department description"
                  value={deptDescription}
                  onChange={(event) => setDeptDescription(event.target.value)}
                  placeholder="Optional description"
                  className="w-full rounded-xl border border-white/15 bg-white/4 px-3 py-2 text-xs text-white"
                />
              </label>

              {deptError || saveDeptMutation.isError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-3 text-xs text-[#ffd7ce] sm:col-span-12"
                >
                  {deptError ?? normalizeApiError(saveDeptMutation.error).message}
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2 sm:col-span-12">
                <button
                  type="submit"
                  disabled={saveDeptMutation.isPending}
                  className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[#176b68] bg-[#176b68] px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:border-[#125956] hover:bg-[#125956] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#176b68] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saveDeptMutation.isPending
                    ? 'Saving…'
                    : editingDeptId
                      ? 'Save department'
                      : 'Create department'}
                </button>
                {editingDeptId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDeptId(null);
                      setDeptCode('');
                      setDeptName('');
                      setDeptDescription('');
                    }}
                    className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs text-white"
                  >
                    Cancel edit
                  </button>
                ) : null}
              </div>
            </form>
          ) : null}

          {archiveDeptMutation.isError ? (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-3 text-xs text-[#ffd7ce]"
            >
              {normalizeApiError(archiveDeptMutation.error).message}
            </div>
          ) : null}

          {departmentsQuery.isLoading ? (
            <p className="mt-4 text-xs text-(--text-secondary)">
              Loading departments…
            </p>
          ) : departmentsQuery.isError ? (
            <div role="alert" className="mt-4 text-xs text-[#ffd7ce]">
              {normalizeApiError(departmentsQuery.error).message}
            </div>
          ) : departments.length === 0 ? (
            <p className="mt-4 text-xs text-(--text-secondary)">
              No departments match the current filter.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {departments.map((d) => (
                <li
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-technical text-[10px] tracking-widest text-(--accent-mist) uppercase">
                      {d.code} · {d.facultyName}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-white">
                      {d.name}
                    </p>
                    {d.description ? (
                      <p className="mt-0.5 text-(--text-secondary)">
                        {d.description}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canWrite ? (
                      <button
                        type="button"
                        onClick={() => startEditDepartment(d)}
                        className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-white"
                      >
                        Edit
                      </button>
                    ) : null}
                    {canArchive ? (
                      confirmArchiveDeptId === d.id ? (
                        <>
                          <button
                            type="button"
                            disabled={archiveDeptMutation.isPending}
                            onClick={() => archiveDeptMutation.mutate(d.id)}
                            className="rounded-lg bg-[#f0836d] px-3 py-1.5 text-xs font-semibold text-[#1a0a07]"
                          >
                            Confirm archive
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmArchiveDeptId(null)}
                            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmArchiveDeptId(d.id)}
                          className="rounded-lg border border-[#f0836d]/40 px-3 py-1.5 text-xs text-[#ffd7ce]"
                        >
                          Archive
                        </button>
                      )
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {(departmentsQuery.data?.totalPages ?? 0) > 1 ? (
            <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
              <span>
                Page {deptPage + 1} of {departmentsQuery.data?.totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={deptPage === 0}
                  onClick={() => setDeptPage((p) => Math.max(0, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={
                    deptPage + 1 >= (departmentsQuery.data?.totalPages ?? 0)
                  }
                  onClick={() => setDeptPage((p) => p + 1)}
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
