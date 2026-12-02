import { useState } from 'react';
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
  MessageSquareWarning,
  RefreshCw,
  Users,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { StatusBadge } from '../components/StatusBadge';
import type { StatusTone } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import {
  adminQueryKeys,
  fetchAdminUsers,
  updateAdminUserStatus,
} from '../lib/adminApi';
import { normalizeApiError } from '../lib/apiClient';
import type { AccountStatus } from '../types/api';

const PAGE_SIZE = 10;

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
  { label: 'Rooms & Resources', href: ROUTES.adminResources, icon: Building2 },
  { label: 'Reservation Queue', href: ROUTES.adminReservations, icon: KeyRound },
  {
    label: 'Complaints',
    href: ROUTES.adminComplaints,
    icon: MessageSquareWarning,
  },
  { label: 'Users', href: ROUTES.adminUsers, icon: Users, active: true },
];

function statusTone(status: AccountStatus): StatusTone {
  switch (status) {
    case 'ACTIVE':
      return 'teal';
    case 'PENDING_VERIFICATION':
      return 'brass';
    case 'LOCKED':
    case 'DISABLED':
      return 'clay';
    default:
      return 'neutral';
  }
}

export function AdminUsersPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();

  const isAdmin = Boolean(
    isAuthenticated &&
      (user?.roles.includes('ADMIN') || user?.roles.includes('SUPER_ADMIN')),
  );
  const canReadUsers = Boolean(
    user?.permissions.includes('USER_READ') ||
      user?.permissions.includes('IDENTITY_READ') ||
      user?.roles.includes('SUPER_ADMIN'),
  );
  const canUpdateStatus = Boolean(
    user?.permissions.includes('ACCOUNT_STATUS_UPDATE') ||
      user?.roles.includes('SUPER_ADMIN'),
  );
  const isSuperAdmin = Boolean(user?.roles.includes('SUPER_ADMIN'));

  const [page, setPage] = useState(0);
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: adminQueryKeys.users(page, PAGE_SIZE),
    queryFn: ({ signal }) => fetchAdminUsers(page, PAGE_SIZE, signal),
    enabled: isAdmin && canReadUsers,
  });

  const statusMutation = useMutation({
    mutationFn: ({
      userId,
      status,
    }: {
      userId: string;
      status: AccountStatus;
    }) => updateAdminUserStatus(userId, status),
    onSuccess: (_data, variables) => {
      setFeedback(`Account status updated to ${variables.status}.`);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="ADMIN WORKSPACE"
        title="Restoring your session"
        description="Verifying your user-administration permissions."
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

  if (!canReadUsers) {
    return (
      <AppShell
        roleLabel="ADMIN"
        eyebrow="USER ADMINISTRATION"
        title="User directory"
        navItems={ADMIN_NAV}
      >
        <section className="glass-panel rounded-2xl p-6 text-sm text-[#ffd7ce]">
          <StatusBadge tone="clay" label="USER_READ required" />
          <p className="mt-3">
            Your administrator account does not hold the <code>USER_READ</code>{' '}
            permission required to look up user accounts.
          </p>
        </section>
      </AppShell>
    );
  }

  const normalized = searchText.trim().toLowerCase();
  const visibleUsers = (usersQuery.data?.content ?? []).filter((account) => {
    if (statusFilter && account.status !== statusFilter) return false;
    if (roleFilter && !account.roles.includes(roleFilter)) return false;
    if (!normalized) return true;
    return (
      account.displayName.toLowerCase().includes(normalized) ||
      account.email.toLowerCase().includes(normalized)
    );
  });
  const totalPages = usersQuery.data?.totalPages ?? 0;

  return (
    <AppShell
      roleLabel={isSuperAdmin ? 'SUPER_ADMIN' : 'ADMIN'}
      eyebrow="ACCOUNT DIRECTORY"
      title="User administration"
      navItems={ADMIN_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                SAFE ACCOUNT SUMMARIES · NO CREDENTIALS EXPOSED
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                User lookup &amp; account status
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Review account summaries and manage allowed account statuses. Role
                and permission assignments remain restricted to the Super-Admin
                governance area.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                tone={canUpdateStatus ? 'teal' : 'brass'}
                label={
                  canUpdateStatus ? 'ACCOUNT_STATUS_UPDATE' : 'Read-only lookup'
                }
              />
              {isSuperAdmin ? (
                <ActionLink to={ROUTES.superAdmin} variant="secondary">
                  Super-Admin roles &amp; permissions
                </ActionLink>
              ) : null}
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <input
              type="search"
              aria-label="Search loaded users"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Filter loaded page by name or email…"
              className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-white/40"
            />
            <select
              aria-label="Filter loaded users by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
            >
              <option value="">All statuses (page)</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="PENDING_VERIFICATION">PENDING_VERIFICATION</option>
              <option value="LOCKED">LOCKED</option>
              <option value="DISABLED">DISABLED</option>
            </select>
            <select
              aria-label="Filter loaded users by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
            >
              <option value="">All roles (page)</option>
              <option value="STUDENT">STUDENT</option>
              <option value="PROFESSOR">PROFESSOR</option>
              <option value="ADMIN">ADMIN</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            </select>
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

        {statusMutation.isError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#f0836d]/40 bg-[#361613]/75 p-4 text-xs text-[#ffd7ce]"
          >
            {normalizeApiError(statusMutation.error).message}
          </div>
        ) : null}

        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          {usersQuery.isLoading ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Loading users…
            </p>
          ) : usersQuery.isError ? (
            <div role="alert" className="text-xs text-[#ffd7ce]">
              <p>{normalizeApiError(usersQuery.error).message}</p>
              <button
                type="button"
                onClick={() => usersQuery.refetch()}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-white"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : visibleUsers.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              No user accounts match the current filter.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {visibleUsers.map((account) => {
                const isSelf = account.id === user.id;
                return (
                  <li
                    key={account.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {account.displayName}
                      </p>
                      <p className="mt-0.5 text-[var(--text-secondary)]">
                        {account.email} · Roles: {account.roles.join(', ') || 'None'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        tone={statusTone(account.status)}
                        label={account.status}
                      />
                      {canUpdateStatus && !isSelf ? (
                        <>
                          {account.status !== 'ACTIVE' ? (
                            <button
                              type="button"
                              disabled={statusMutation.isPending}
                              onClick={() =>
                                statusMutation.mutate({
                                  userId: account.id,
                                  status: 'ACTIVE',
                                })
                              }
                              className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs text-white"
                            >
                              Activate
                            </button>
                          ) : null}
                          {account.status !== 'LOCKED' ? (
                            <button
                              type="button"
                              disabled={statusMutation.isPending}
                              onClick={() =>
                                statusMutation.mutate({
                                  userId: account.id,
                                  status: 'LOCKED',
                                })
                              }
                              className="rounded-lg border border-[#e3b56c]/40 px-2.5 py-1 text-xs text-[#fae2b4]"
                            >
                              Lock
                            </button>
                          ) : null}
                          {account.status !== 'DISABLED' ? (
                            <button
                              type="button"
                              disabled={statusMutation.isPending}
                              onClick={() =>
                                statusMutation.mutate({
                                  userId: account.id,
                                  status: 'DISABLED',
                                })
                              }
                              className="rounded-lg border border-[#f0836d]/40 px-2.5 py-1 text-xs text-[#ffd7ce]"
                            >
                              Disable
                            </button>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  </li>
                );
              })}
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
