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
  MailPlus,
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
  createStaffInvitation,
  fetchAdminUsers,
  resendStaffInvitation,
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
  const canCreateStaff = Boolean(
    isSuperAdmin && user?.permissions.includes('USER_CREATE'),
  );

  const [page, setPage] = useState(0);
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [invitationFeedback, setInvitationFeedback] = useState<string | null>(
    null,
  );
  const [staffEmail, setStaffEmail] = useState('');
  const [staffDisplayName, setStaffDisplayName] = useState('');
  const [staffRole, setStaffRole] = useState<'ADMIN' | 'PROFESSOR'>(
    'PROFESSOR',
  );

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

  const invitationMutation = useMutation({
    mutationFn: createStaffInvitation,
    onSuccess: async (invitation) => {
      setInvitationFeedback(
        `${invitation.role} invitation sent to ${invitation.email}.`,
      );
      setStaffEmail('');
      setStaffDisplayName('');
      setSearchText('');
      setStatusFilter('');
      setRoleFilter(invitation.role);
      setPage(0);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });

  const resendInvitationMutation = useMutation({
    mutationFn: resendStaffInvitation,
    onSuccess: async (_data, userId) => {
      const invitedAccount = usersQuery.data?.content.find(
        (account) => account.id === userId,
      );
      setInvitationFeedback(
        invitedAccount
          ? `Invitation email resent to ${invitedAccount.email}.`
          : 'Invitation email resent.',
      );
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="ADMIN WORKSPACE"
        title="Restoring your session"
        description="Verifying your user-administration permissions."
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
              <p className="font-technical text-[10px] tracking-[0.12em] text-(--accent-mist) uppercase">
                SAFE ACCOUNT SUMMARIES · NO CREDENTIALS EXPOSED
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                User lookup &amp; account status
              </h1>
              <p className="mt-1.5 text-sm text-(--text-secondary)">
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

          {canCreateStaff ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setInvitationFeedback(null);
                invitationMutation.reset();
                invitationMutation.mutate({
                  email: staffEmail.trim(),
                  displayName: staffDisplayName.trim(),
                  role: staffRole,
                });
              }}
              className="mt-5 border-t border-white/10 pt-5"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-medium text-white">
                    Invite an administrator or professor
                  </h2>
                  <p className="mt-1 text-xs text-(--text-secondary)">
                    They’ll receive a one-time setup code and choose their own
                    password. Credentials are never shown to you.
                  </p>
                </div>
                <StatusBadge tone="teal" label="USER_CREATE" />
              </div>
              <div className="grid gap-3 sm:grid-cols-[1fr_1fr_180px_auto]">
                <label className="space-y-1 text-xs text-(--text-secondary)">
                  <span>Full name</span>
                  <input
                    type="text"
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={160}
                    value={staffDisplayName}
                    onChange={(event) => setStaffDisplayName(event.target.value)}
                    className="min-h-10 w-full rounded-md border border-white/15 bg-white/4 px-3 text-sm text-white"
                  />
                </label>
                <label className="space-y-1 text-xs text-(--text-secondary)">
                  <span>Work email</span>
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={320}
                    value={staffEmail}
                    onChange={(event) => setStaffEmail(event.target.value)}
                    className="min-h-10 w-full rounded-md border border-white/15 bg-white/4 px-3 text-sm text-white"
                  />
                </label>
                <label className="space-y-1 text-xs text-(--text-secondary)">
                  <span>Staff role</span>
                  <select
                    value={staffRole}
                    onChange={(event) =>
                      setStaffRole(
                        event.target.value === 'ADMIN' ? 'ADMIN' : 'PROFESSOR',
                      )
                    }
                    className="min-h-10 w-full rounded-md border border-white/15 bg-[#0e1c23] px-3 text-sm text-white"
                  >
                    <option value="PROFESSOR">Professor</option>
                    <option value="ADMIN">Administrator</option>
                  </select>
                </label>
                <button
                  type="submit"
                  disabled={invitationMutation.isPending}
                  className="mt-auto inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-[#176b68] px-4 py-2 text-sm font-semibold text-white hover:bg-[#125956] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <MailPlus aria-hidden="true" className="h-4 w-4" />
                  {invitationMutation.isPending ? 'Sending…' : 'Send invitation'}
                </button>
              </div>
              {invitationMutation.isError ? (
                <p role="alert" className="mt-3 text-xs text-[#803d2a]">
                  {normalizeApiError(invitationMutation.error).message}
                </p>
              ) : null}
            </form>
          ) : null}

        </section>

        <section
          aria-labelledby="user-directory-filters"
          className="glass-panel rounded-2xl p-5 sm:p-6"
        >
          <div className="mb-4">
            <h2
              id="user-directory-filters"
              className="font-display text-lg font-medium text-white"
            >
              Filter user directory
            </h2>
            <p className="mt-1 text-xs text-(--text-secondary)">
              Filters apply to the currently loaded page of accounts.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="search"
              aria-label="Search loaded users"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Filter loaded page by name or email…"
              className="rounded-xl border border-white/15 bg-white/4 px-3 py-2 text-xs text-white placeholder:text-white/40"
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

        {invitationFeedback ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-2xl border border-[#72c6b4]/40 bg-[#0f2b27]/75 p-4 text-sm text-[#d4f7ef]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{invitationFeedback}</span>
          </div>
        ) : null}

        {resendInvitationMutation.isError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#f0836d]/40 bg-[#361613]/75 p-4 text-xs text-[#ffd7ce]"
          >
            {normalizeApiError(resendInvitationMutation.error).message}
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
            <p className="text-xs text-(--text-secondary)">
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
            <p className="text-sm text-(--text-secondary)">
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
                      <p className="mt-0.5 text-(--text-secondary)">
                        {account.email} · Roles: {account.roles.join(', ') || 'None'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        tone={statusTone(account.status)}
                        label={account.status}
                      />
                      {account.status === 'PENDING_VERIFICATION' &&
                      account.roles.some((role) =>
                        ['ADMIN', 'PROFESSOR'].includes(role),
                      ) ? (
                        <>
                          <span className="text-(--text-secondary)">
                            Awaiting invitation acceptance
                          </span>
                          {canCreateStaff ? (
                            <button
                              type="button"
                              disabled={resendInvitationMutation.isPending}
                              onClick={() => {
                                setInvitationFeedback(null);
                                resendInvitationMutation.reset();
                                resendInvitationMutation.mutate(account.id);
                              }}
                              className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs text-white disabled:opacity-50"
                            >
                              Resend invitation
                            </button>
                          ) : null}
                        </>
                      ) : null}
                      {canUpdateStatus && !isSelf ? (
                        <>
                          {(account.status === 'LOCKED' ||
                            account.status === 'DISABLED') ? (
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
