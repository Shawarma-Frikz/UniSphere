import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  KeyRound,
  LayoutDashboard,
  RefreshCw,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { StatusBadge } from '../components/StatusBadge';
import type { StatusTone } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import {
  adminQueryKeys,
  archiveCampusResource,
  createCampusResource,
  fetchCampusResources,
  updateCampusResource,
} from '../lib/adminApi';
import { normalizeApiError } from '../lib/apiClient';
import type { ResourceResponse } from '../types/api';

const PAGE_SIZE = 8;

const ADMIN_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.admin, icon: LayoutDashboard },
  {
    label: 'Faculties & Departments',
    href: ROUTES.adminOrganization,
    icon: Building2,
  },
  { label: 'Academic Catalogue', href: ROUTES.adminCatalogue, icon: BookOpen },
  {
    label: 'Enrollment Controls',
    href: ROUTES.adminEnrollmentControls,
    icon: ClipboardCheck,
  },
  { label: 'Schedules', href: ROUTES.adminSchedules, icon: CalendarClock },
  {
    label: 'Rooms & Resources',
    href: ROUTES.adminResources,
    icon: Building2,
    active: true,
  },
  { label: 'Reservation Queue', href: ROUTES.adminReservations, icon: KeyRound },
];

function resourceTone(status: string): StatusTone {
  switch (status) {
    case 'AVAILABLE':
      return 'teal';
    case 'MAINTENANCE':
      return 'brass';
    case 'RETIRED':
      return 'clay';
    default:
      return 'neutral';
  }
}

export function AdminResourcesPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();

  const isAdmin = Boolean(
    isAuthenticated &&
      (user?.roles.includes('ADMIN') || user?.roles.includes('SUPER_ADMIN')),
  );
  const canManageResources = Boolean(
    user?.permissions.includes('RESOURCE_MANAGE') ||
      user?.roles.includes('SUPER_ADMIN'),
  );

  const [kindFilter, setKindFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(0);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'ROOM' | 'LAB' | 'EQUIPMENT'>('ROOM');
  const [location, setLocation] = useState('');
  const [capacity, setCapacity] = useState('30');
  const [status, setStatus] = useState<'AVAILABLE' | 'MAINTENANCE' | 'RETIRED'>(
    'AVAILABLE',
  );
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);

  const resourcesQuery = useQuery({
    queryKey: adminQueryKeys.resources(page, PAGE_SIZE, kindFilter, statusFilter),
    queryFn: ({ signal }) =>
      fetchCampusResources(page, PAGE_SIZE, signal, kindFilter, statusFilter),
    enabled: isAdmin,
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        code: code.trim(),
        name: name.trim(),
        kind,
        location: location.trim() || null,
        capacity: Number(capacity),
        status,
        description: description.trim() || null,
      };
      if (editingId) {
        return updateCampusResource(editingId, payload);
      }
      return createCampusResource(payload);
    },
    onSuccess: (saved) => {
      setFeedback(
        editingId
          ? `Updated resource ${saved.code} · ${saved.name}.`
          : `Created resource ${saved.code} · ${saved.name}.`,
      );
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => archiveCampusResource(id),
    onSuccess: () => {
      setConfirmArchiveId(null);
      setFeedback('Resource archived.');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'resources'] });
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="ADMIN WORKSPACE"
        title="Restoring your session"
        description="Verifying your resource-management permissions."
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

  function resetForm() {
    setEditingId(null);
    setCode('');
    setName('');
    setKind('ROOM');
    setLocation('');
    setCapacity('30');
    setStatus('AVAILABLE');
    setDescription('');
    setFormError(null);
  }

  function startEdit(r: ResourceResponse) {
    setEditingId(r.id);
    setCode(r.code);
    setName(r.name);
    setKind(r.kind);
    setLocation(r.location ?? '');
    setCapacity(String(r.capacity));
    setStatus(r.status);
    setDescription(r.description ?? '');
    setFormError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFeedback(null);

    if (!code.trim() || !name.trim()) {
      setFormError('Resource code and name are required.');
      return;
    }
    const capNum = Number(capacity);
    if (!Number.isInteger(capNum) || capNum < 1) {
      setFormError('Capacity must be a positive integer.');
      return;
    }

    saveMutation.mutate();
  }

  const normalizedSearch = searchText.trim().toLowerCase();
  const resources = (resourcesQuery.data?.content ?? []).filter((r) => {
    if (!normalizedSearch) return true;
    return (
      r.code.toLowerCase().includes(normalizedSearch) ||
      r.name.toLowerCase().includes(normalizedSearch) ||
      (r.location ?? '').toLowerCase().includes(normalizedSearch)
    );
  });
  const totalPages = resourcesQuery.data?.totalPages ?? 0;

  return (
    <AppShell
      roleLabel={user.roles.includes('SUPER_ADMIN') ? 'SUPER_ADMIN' : 'ADMIN'}
      eyebrow="CAMPUS INVENTORY"
      title="Rooms & resources"
      navItems={ADMIN_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                ROOMS · LABS · EQUIPMENT
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Rooms and resource inventory
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Filter campus resources by kind and availability status, and
                manage capacity or maintenance states safely.
              </p>
            </div>
            <StatusBadge
              tone={canManageResources ? 'teal' : 'brass'}
              label={canManageResources ? 'RESOURCE_MANAGE' : 'Read-only'}
            />
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <select
              aria-label="Filter resources by kind"
              value={kindFilter}
              onChange={(e) => {
                setKindFilter(e.target.value);
                setPage(0);
              }}
              className="rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
            >
              <option value="">All kinds</option>
              <option value="ROOM">Rooms</option>
              <option value="LAB">Labs</option>
              <option value="EQUIPMENT">Equipment</option>
            </select>

            <select
              aria-label="Filter resources by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
              className="rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
            >
              <option value="">All statuses</option>
              <option value="AVAILABLE">Available</option>
              <option value="MAINTENANCE">Maintenance</option>
              <option value="RETIRED">Retired</option>
            </select>

            <input
              type="search"
              aria-label="Filter loaded resources"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Filter loaded page by code or name…"
              className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40"
            />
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

        {canManageResources ? (
          <section className="glass-panel rounded-2xl p-5 sm:p-6">
            <h2 className="font-display border-b border-white/10 pb-3 text-lg font-medium text-white">
              {editingId ? 'Edit resource' : 'Create resource'}
            </h2>
            <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-12">
              <label className="sm:col-span-2">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Code
                </span>
                <input
                  type="text"
                  maxLength={32}
                  aria-label="Resource code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="LAB-101"
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="sm:col-span-4">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Name
                </span>
                <input
                  type="text"
                  maxLength={160}
                  aria-label="Resource name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Robotics Lab"
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="sm:col-span-2">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Kind
                </span>
                <select
                  aria-label="Resource kind"
                  value={kind}
                  onChange={(e) =>
                    setKind(e.target.value as 'ROOM' | 'LAB' | 'EQUIPMENT')
                  }
                  className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
                >
                  <option value="ROOM">ROOM</option>
                  <option value="LAB">LAB</option>
                  <option value="EQUIPMENT">EQUIPMENT</option>
                </select>
              </label>
              <label className="sm:col-span-2">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Capacity
                </span>
                <input
                  type="number"
                  min={1}
                  aria-label="Resource capacity"
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="sm:col-span-2">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Status
                </span>
                <select
                  aria-label="Resource status"
                  value={status}
                  onChange={(e) =>
                    setStatus(
                      e.target.value as 'AVAILABLE' | 'MAINTENANCE' | 'RETIRED',
                    )
                  }
                  className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
                >
                  <option value="AVAILABLE">AVAILABLE</option>
                  <option value="MAINTENANCE">MAINTENANCE</option>
                  <option value="RETIRED">RETIRED</option>
                </select>
              </label>

              <label className="sm:col-span-4">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Location
                </span>
                <input
                  type="text"
                  maxLength={240}
                  aria-label="Resource location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="North Wing, Floor 2"
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="sm:col-span-8">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Description
                </span>
                <input
                  type="text"
                  maxLength={1000}
                  aria-label="Resource description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional equipment or room notes"
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white"
                />
              </label>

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
                  {saveMutation.isPending
                    ? 'Saving…'
                    : editingId
                      ? 'Save resource'
                      : 'Create resource'}
                </button>
                {editingId ? (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs text-white"
                  >
                    Cancel edit
                  </button>
                ) : null}
              </div>
            </form>
          </section>
        ) : null}

        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          {archiveMutation.isError ? (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-[#f0836d]/35 bg-[#361613]/70 p-3 text-xs text-[#ffd7ce]"
            >
              {normalizeApiError(archiveMutation.error).message}
            </div>
          ) : null}

          {resourcesQuery.isLoading ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Loading resources…
            </p>
          ) : resourcesQuery.isError ? (
            <div role="alert" className="text-xs text-[#ffd7ce]">
              <p>{normalizeApiError(resourcesQuery.error).message}</p>
              <button
                type="button"
                onClick={() => resourcesQuery.refetch()}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-white"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : resources.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              No resources match the current filter.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {resources.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs"
                >
                  <div>
                    <p className="font-technical text-[10px] tracking-[0.1em] text-[var(--accent-mist)] uppercase">
                      {r.code} · {r.kind}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-white">
                      {r.name}
                    </p>
                    <p className="mt-0.5 text-[var(--text-secondary)]">
                      Capacity {r.capacity}
                      {r.location ? ` · ${r.location}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone={resourceTone(r.status)} label={r.status} />
                    {canManageResources ? (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(r)}
                          className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-white"
                        >
                          Edit
                        </button>
                        {confirmArchiveId === r.id ? (
                          <>
                            <button
                              type="button"
                              disabled={archiveMutation.isPending}
                              onClick={() => archiveMutation.mutate(r.id)}
                              className="rounded-lg bg-[#f0836d] px-3 py-1.5 text-xs font-semibold text-[#1a0a07]"
                            >
                              Confirm archive
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmArchiveId(null)}
                              className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmArchiveId(r.id)}
                            className="rounded-lg border border-[#f0836d]/40 px-3 py-1.5 text-xs text-[#ffd7ce]"
                          >
                            Archive
                          </button>
                        )}
                      </>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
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
