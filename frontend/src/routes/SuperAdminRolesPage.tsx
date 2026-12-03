import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  FileSearch,
  KeyRound,
  LayoutDashboard,
  RefreshCw,
  Settings2,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { StatusBadge } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { adminQueryKeys, fetchAdminUsers } from '../lib/adminApi';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchAdminPermissions,
  fetchAdminRoles,
  fetchRolePermissions,
  replaceRolePermissions,
  replaceUserRoles,
  superAdminQueryKeys,
} from '../lib/superAdminApi';

const SUPER_ADMIN_NAV: WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.superAdmin, icon: LayoutDashboard },
  {
    label: 'Roles & Permissions',
    href: ROUTES.superAdminRoles,
    icon: KeyRound,
    active: true,
  },
  {
    label: 'System Configuration',
    href: ROUTES.superAdminSystem,
    icon: Settings2,
  },
  {
    label: 'Audit & Security',
    href: ROUTES.superAdminAudit,
    icon: FileSearch,
  },
];

export function SuperAdminRolesPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();

  const isSuperAdmin = Boolean(
    isAuthenticated && user?.roles.includes('SUPER_ADMIN'),
  );
  const canAssignRolePerms = Boolean(
    isSuperAdmin || user?.permissions.includes('ROLE_PERMISSION_ASSIGN'),
  );
  const canAssignUserRoles = Boolean(
    isSuperAdmin || user?.permissions.includes('USER_ROLE_ASSIGN'),
  );
  const canReadUsers = Boolean(
    isSuperAdmin ||
      user?.permissions.includes('USER_READ') ||
      user?.permissions.includes('IDENTITY_READ'),
  );

  const [selectedRole, setSelectedRole] = useState('');
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [confirmRoleSave, setConfirmRoleSave] = useState(false);

  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedUserRoles, setSelectedUserRoles] = useState<string[]>([]);
  const [confirmUserSave, setConfirmUserSave] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const rolesQuery = useQuery({
    queryKey: superAdminQueryKeys.roles,
    queryFn: ({ signal }) => fetchAdminRoles(signal),
    enabled: isSuperAdmin && canAssignRolePerms,
  });

  const permissionsQuery = useQuery({
    queryKey: superAdminQueryKeys.permissions,
    queryFn: ({ signal }) => fetchAdminPermissions(signal),
    enabled: isSuperAdmin && canAssignRolePerms,
  });

  const rolePermissionsQuery = useQuery({
    queryKey: superAdminQueryKeys.rolePermissions(selectedRole),
    queryFn: ({ signal }) => fetchRolePermissions(selectedRole, signal),
    enabled: isSuperAdmin && canAssignRolePerms && Boolean(selectedRole),
  });

  const usersQuery = useQuery({
    queryKey: adminQueryKeys.users(0, 100),
    queryFn: ({ signal }) => fetchAdminUsers(0, 100, signal),
    enabled: isSuperAdmin && canReadUsers,
  });

  const roles = rolesQuery.data ?? [];
  const permissions = permissionsQuery.data ?? [];
  const users = usersQuery.data?.content ?? [];

  useEffect(() => {
    if (!selectedRole && roles.length > 0) {
      setSelectedRole(roles[0]);
    }
  }, [roles, selectedRole]);

  useEffect(() => {
    if (rolePermissionsQuery.data) {
      setSelectedPerms(rolePermissionsQuery.data);
    }
  }, [rolePermissionsQuery.data]);

  useEffect(() => {
    const target = users.find((u) => u.id === selectedUserId);
    if (target) {
      setSelectedUserRoles(target.roles);
    }
  }, [selectedUserId, users]);

  const rolePermMutation = useMutation({
    mutationFn: () => replaceRolePermissions(selectedRole, selectedPerms),
    onSuccess: () => {
      setConfirmRoleSave(false);
      setValidationError(null);
      setFeedback(
        `Replaced permissions for role ${selectedRole} (${selectedPerms.length} selected).`,
      );
      void queryClient.invalidateQueries({ queryKey: ['super-admin'] });
    },
  });

  const userRoleMutation = useMutation({
    mutationFn: () => replaceUserRoles(selectedUserId, selectedUserRoles),
    onSuccess: () => {
      setConfirmUserSave(false);
      setValidationError(null);
      setFeedback('Updated user role assignments.');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="SUPER ADMIN WORKSPACE"
        title="Restoring your session"
        description="Verifying your super-administrator permissions."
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

  if (!user.roles.includes('SUPER_ADMIN')) {
    return <Navigate to={ROUTES.unauthorized} replace />;
  }

  function handleRequestRoleConfirm() {
    setValidationError(null);
    setFeedback(null);
    if (!selectedRole) {
      setValidationError('Select an existing role first.');
      return;
    }
    setConfirmRoleSave(true);
  }

  function handleRequestUserConfirm() {
    setValidationError(null);
    setFeedback(null);
    if (!selectedUserId) {
      setValidationError('Select a user account first.');
      return;
    }
    if (selectedUserRoles.length === 0) {
      setValidationError('Select at least one role for the user.');
      return;
    }
    setConfirmUserSave(true);
  }

  return (
    <AppShell
      roleLabel="SUPER_ADMIN"
      eyebrow="ACCESS GOVERNANCE"
      title="Roles & permissions"
      navItems={SUPER_ADMIN_NAV}
    >
      <div className="space-y-6">
        <section className="glass-panel rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-technical text-[10px] tracking-[0.12em] text-[var(--accent-mist)] uppercase">
                SERVER-DEFINED RBAC CATALOGUE
              </p>
              <h1 className="font-display mt-1 text-2xl font-medium text-white">
                Role &amp; permission governance
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Only roles and permissions returned by the backend API can be
                assigned. Access-changing updates require explicit confirmation.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusBadge
                tone={canAssignRolePerms ? 'teal' : 'brass'}
                label="ROLE_PERMISSION_ASSIGN"
              />
              <StatusBadge
                tone={canAssignUserRoles ? 'teal' : 'brass'}
                label="USER_ROLE_ASSIGN"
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

        {validationError ||
        rolePermMutation.isError ||
        userRoleMutation.isError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#f0836d]/40 bg-[#361613]/75 p-4 text-xs text-[#ffd7ce]"
          >
            {validationError ??
              normalizeApiError(
                rolePermMutation.error ?? userRoleMutation.error,
              ).message}
          </div>
        ) : null}

        <section
          aria-label="Role permission assignment"
          className="glass-panel rounded-2xl p-5 sm:p-6"
        >
          <div className="border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-medium text-white">
              Replace role permissions
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Impact: Replacing permissions for a role immediately updates
              effective access for every user holding that role.
            </p>
          </div>

          {rolesQuery.isLoading ||
          permissionsQuery.isLoading ||
          (!selectedRole && roles.length > 0) ||
          (Boolean(selectedRole) && rolePermissionsQuery.isLoading) ? (
            <p className="mt-4 text-xs text-[var(--text-secondary)]">
              Loading roles and their current permissions…
            </p>
          ) : rolesQuery.isError ||
            permissionsQuery.isError ||
            rolePermissionsQuery.isError ? (
            <div role="alert" className="mt-4 text-xs text-[#ffd7ce]">
              <p>
                {
                  normalizeApiError(
                    rolesQuery.error ??
                      permissionsQuery.error ??
                      rolePermissionsQuery.error,
                  ).message
                }
              </p>
              <button
                type="button"
                onClick={() => {
                  void rolesQuery.refetch();
                  void permissionsQuery.refetch();
                  if (selectedRole) void rolePermissionsQuery.refetch();
                }}
                className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-white"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <label className="block max-w-sm">
                <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Target role
                </span>
                <select
                  aria-label="Select target role"
                  value={selectedRole}
                  onChange={(e) => {
                    setSelectedRole(e.target.value);
                    setSelectedPerms([]);
                    setConfirmRoleSave(false);
                    setValidationError(null);
                  }}
                  className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
                >
                  {roles.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>

              <fieldset>
                <legend className="font-technical mb-2 text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                  Server-registered permissions ({permissions.length})
                </legend>
                <p className="mb-2 text-xs text-[var(--text-secondary)]">
                  Showing the permissions currently assigned to {selectedRole}.
                  Student and professor access to their own learning and teaching
                  workflows is granted by their role.
                </p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {permissions.map((perm) => {
                    const checked = selectedPerms.includes(perm);
                    return (
                      <label
                        key={perm}
                        className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.03] px-3 py-2 text-xs text-white"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setConfirmRoleSave(false);
                            setSelectedPerms((prev) =>
                              checked
                                ? prev.filter((p) => p !== perm)
                                : [...prev, perm],
                            );
                          }}
                        />
                        <span className="font-technical text-[11px]">{perm}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {confirmRoleSave ? (
                <div className="rounded-xl border border-[#e3b56c]/40 bg-[#2a2112]/70 p-4 text-xs text-[#fae2b4]">
                  <p className="font-medium text-white">
                    Confirm replacing permissions on {selectedRole} with{' '}
                    {selectedPerms.length} selected permission
                    {selectedPerms.length === 1 ? '' : 's'}?
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={rolePermMutation.isPending}
                      onClick={() => rolePermMutation.mutate()}
                      className="rounded-lg bg-white px-3.5 py-1.5 font-semibold text-[#0b141a]"
                    >
                      {rolePermMutation.isPending
                        ? 'Updating…'
                        : 'Confirm role permissions update'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRoleSave(false)}
                      className="rounded-lg border border-white/15 px-3.5 py-1.5 text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleRequestRoleConfirm}
                  className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0b141a]"
                >
                  Review &amp; apply role permissions
                </button>
              )}
            </div>
          )}
        </section>

        <section
          aria-label="User role assignment"
          className="glass-panel rounded-2xl p-5 sm:p-6"
        >
          <div className="border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-medium text-white">
              Replace user roles
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Impact: Replacing a user’s roles changes which workspaces and
              operations they can access on next token refresh.
            </p>
          </div>

          <div className="mt-4 space-y-4">
            <label className="block max-w-md">
              <span className="font-technical mb-1 block text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                User account
              </span>
              <select
                aria-label="Select user for role assignment"
                value={selectedUserId}
                onChange={(e) => {
                  setSelectedUserId(e.target.value);
                  setConfirmUserSave(false);
                }}
                className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-xs text-white"
              >
                <option value="">Select user…</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.displayName} ({u.email})
                  </option>
                ))}
              </select>
            </label>

            <fieldset>
              <legend className="font-technical mb-2 text-[10px] tracking-[0.12em] text-[var(--text-secondary)] uppercase">
                Assigned roles
              </legend>
              <div className="flex flex-wrap gap-2">
                {roles.map((r) => {
                  const checked = selectedUserRoles.includes(r);
                  return (
                    <label
                      key={r}
                      className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.03] px-3 py-2 text-xs text-white"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setConfirmUserSave(false);
                          setSelectedUserRoles((prev) =>
                            checked
                              ? prev.filter((item) => item !== r)
                              : [...prev, r],
                          );
                        }}
                      />
                      <span>{r}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {confirmUserSave ? (
              <div className="rounded-xl border border-[#e3b56c]/40 bg-[#2a2112]/70 p-4 text-xs text-[#fae2b4]">
                <p className="font-medium text-white">
                  Confirm assigning [{selectedUserRoles.join(', ')}] to selected
                  user?
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={userRoleMutation.isPending}
                    onClick={() => userRoleMutation.mutate()}
                    className="rounded-lg bg-white px-3.5 py-1.5 font-semibold text-[#0b141a]"
                  >
                    {userRoleMutation.isPending
                      ? 'Saving…'
                      : 'Confirm user roles update'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmUserSave(false)}
                    className="rounded-lg border border-white/15 px-3.5 py-1.5 text-white"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleRequestUserConfirm}
                className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0b141a]"
              >
                Review &amp; apply user roles
              </button>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
