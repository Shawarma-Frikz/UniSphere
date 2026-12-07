import { useState } from 'react';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  ExternalLink,
  LayoutDashboard,
  RefreshCw,
  Settings,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { StatusBadge } from '../components/StatusBadge';
import { AppShell } from '../layouts/AppShell';
import type { WorkspaceNavItem } from '../layouts/AppShell';
import { AuthLayout } from '../layouts/AuthLayout';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchNotificationsPage,
  fetchUnreadNotificationCount,
  markNotificationRead,
  notificationsQueryKeys,
} from '../lib/notificationsApi';
import type { CurrentUserResponse } from '../types/api';

const PAGE_SIZE = 10;

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function resolveOverviewRoute(roles: readonly string[]): string {
  if (roles.includes('SUPER_ADMIN')) return ROUTES.superAdmin;
  if (roles.includes('ADMIN')) return ROUTES.admin;
  if (roles.includes('PROFESSOR')) return ROUTES.professor;
  if (roles.includes('STUDENT')) return ROUTES.student;
  return ROUTES.home;
}

export function resolveNotificationLink(
  entityType: string | null,
  user: CurrentUserResponse,
): { to: string; label: string } | null {
  if (!entityType) return null;
  const normalized = entityType.trim().toUpperCase();
  const roles = new Set(user.roles);
  const permissions = new Set(user.permissions);
  const isAdmin = roles.has('ADMIN') || roles.has('SUPER_ADMIN');

  switch (normalized) {
    case 'COMPLAINT':
      if (roles.has('STUDENT')) {
        return { to: ROUTES.studentComplaints, label: 'View my complaints' };
      }
      if (isAdmin && permissions.has('COMPLAINT_PROCESS')) {
        return { to: ROUTES.adminComplaints, label: 'View complaint queue' };
      }
      return null;

    case 'ENROLLMENT':
      if (roles.has('STUDENT')) {
        return { to: ROUTES.enrollments, label: 'View enrollments' };
      }
      return null;

    case 'RESERVATION':
      if (roles.has('STUDENT')) {
        return { to: ROUTES.studentReservations, label: 'View my reservations' };
      }
      if (roles.has('PROFESSOR')) {
        return {
          to: `${ROUTES.professor}#reservations`,
          label: 'View my reservations',
        };
      }
      if (isAdmin && permissions.has('RESERVATION_REVIEW')) {
        return {
          to: ROUTES.adminReservations,
          label: 'Review reservations',
        };
      }
      return null;

    case 'CLASS_SESSION':
    case 'SCHEDULE':
      if (roles.has('STUDENT')) {
        return { to: ROUTES.studentTimetable, label: 'View timetable' };
      }
      if (roles.has('PROFESSOR')) {
        return {
          to: `${ROUTES.professor}#teaching-schedule`,
          label: 'View teaching schedule',
        };
      }
      if (isAdmin && permissions.has('SCHEDULE_MANAGE')) {
        return { to: ROUTES.adminSchedules, label: 'View schedules' };
      }
      return null;

    case 'ANNOUNCEMENT':
      if (roles.has('STUDENT')) {
        return {
          to: ROUTES.studentCommunications,
          label: 'View course updates',
        };
      }
      if (roles.has('PROFESSOR')) {
        return {
          to: ROUTES.professorCommunications,
          label: 'View course announcements',
        };
      }
      return null;

    case 'COURSE_MATERIAL':
      if (roles.has('STUDENT')) {
        return {
          to: ROUTES.studentCommunications,
          label: 'View course material',
        };
      }
      if (roles.has('PROFESSOR')) {
        return {
          to: ROUTES.professorCommunications,
          label: 'Manage course material',
        };
      }
      return null;

    case 'COURSE':
    case 'CATALOGUE':
      return { to: `${ROUTES.home}#catalogue`, label: 'View course catalogue' };

    default:
      return null;
  }
}

export function NotificationsPage() {
  const { user, isAuthenticated, isRestoring } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(0);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const notificationsQuery = useQuery({
    queryKey: notificationsQueryKeys.list(page, PAGE_SIZE),
    queryFn: ({ signal }) => fetchNotificationsPage(page, PAGE_SIZE, signal),
    enabled: isAuthenticated,
    placeholderData: keepPreviousData,
  });

  const unreadCountQuery = useQuery({
    queryKey: notificationsQueryKeys.unreadCount,
    queryFn: ({ signal }) => fetchUnreadNotificationCount(signal),
    enabled: isAuthenticated,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onMutate: (id) => {
      setPendingId(id);
      setActionError(null);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: notificationsQueryKeys.list(page, PAGE_SIZE),
      });
      void queryClient.invalidateQueries({
        queryKey: notificationsQueryKeys.unreadCount,
      });
    },
    onError: (unknownError) => {
      setActionError(normalizeApiError(unknownError).message);
    },
    onSettled: () => {
      setPendingId(null);
    },
  });

  if (isRestoring) {
    return (
      <AuthLayout
        eyebrow="Notification Centre"
        title="Restoring your session."
        description="Verifying your session cookie before loading your notifications."
      >
        <div role="status" aria-live="polite" className="space-y-3 py-6">
          <StatusBadge tone="neutral" label="Checking session" />
          <p className="text-sm text-(--text-secondary)">
            Please wait while UniSphere restores your active session…
          </p>
        </div>
      </AuthLayout>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <AuthLayout
        eyebrow="401 / Authentication Required"
        title="Sign in to view notifications."
        description="Your private notification feed and read/unread status require an authenticated UniSphere account."
      >
        <div className="space-y-5">
          <StatusBadge
            tone="brass"
            label="Sign in required"
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
          />
          <p className="text-sm leading-relaxed text-(--text-secondary)">
            You are not currently signed in. Sign in to view your notifications.
          </p>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <ActionLink to={ROUTES.login} variant="primary" className="flex-1">
              Sign in to UniSphere
            </ActionLink>
            <ActionLink to={ROUTES.home} variant="secondary">
              Back to home
            </ActionLink>
          </div>
        </div>
      </AuthLayout>
    );
  }

  const overviewRoute = resolveOverviewRoute(user.roles);
  const unreadCount = unreadCountQuery.data?.count;

  const navItems: WorkspaceNavItem[] = [
    {
      label: 'Role Overview',
      href: overviewRoute,
      icon: LayoutDashboard,
    },
    {
      label: 'Notifications',
      href: ROUTES.notifications,
      icon: Bell,
      active: true,
      badge: unreadCount,
    },
    {
      label: 'Profile',
      href: ROUTES.profile,
      icon: UserCheck,
    },
    {
      label: 'Settings',
      href: ROUTES.settings,
      icon: Settings,
    },
  ];

  const data = notificationsQuery.data;
  const totalPages = data?.totalPages ?? 0;

  return (
    <AppShell
      roleLabel="Notification Centre"
      eyebrow="Communication / Inbox"
      title="Notifications"
      subtitle="Personal updates, confirmations, and status changes addressed to your account."
      navItems={navItems}
      headerActions={
        <>
          <Link
            to={ROUTES.settings}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/8 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/16"
          >
            <Settings aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Delivery settings</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              void notificationsQuery.refetch();
              void unreadCountQuery.refetch();
            }}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white bg-white px-3.5 py-2 text-xs font-semibold text-[#081217] hover:bg-[#e5eff2]"
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge
              tone={
                unreadCount === undefined
                  ? 'neutral'
                  : unreadCount > 0
                    ? 'brass'
                    : 'teal'
              }
              label={
                unreadCountQuery.isPending
                  ? 'Checking unread'
                  : unreadCountQuery.isError
                    ? 'Unread count unavailable'
                    : `${unreadCount} unread`
              }
            />
            {data ? (
              <span className="font-technical text-xs text-white/65">
                {data.totalElements} total notification(s)
              </span>
            ) : null}
          </div>

          {totalPages > 1 ? (
            <span className="font-technical text-xs text-white/70">
              Page {page + 1} of {totalPages}
            </span>
          ) : null}
        </div>

        {actionError ? (
          <div
            role="alert"
            className="rounded-xl border border-[#f0836d]/40 bg-[#3a1613]/75 p-4 text-xs text-[#ffd7ce]"
          >
            {actionError}
          </div>
        ) : null}

        {notificationsQuery.isPending ? (
          <div
            role="status"
            aria-live="polite"
            className="glass-panel rounded-2xl p-6"
          >
            <p className="font-technical text-xs tracking-[0.08em] text-white/70 uppercase">
              Loading notifications…
            </p>
            <div className="mt-4 space-y-3">
              <div className="h-20 rounded-xl border border-white/10 bg-white/5" />
              <div className="h-20 rounded-xl border border-white/10 bg-white/5" />
            </div>
          </div>
        ) : notificationsQuery.isError ? (
          <div
            role="alert"
            className="glass-panel rounded-2xl border-[#f0836d]/35 bg-[#361613]/65 p-6 text-xs text-[#ffd7ce]"
          >
            <StatusBadge tone="clay" label="Notifications unavailable" />
            <p className="mt-3 text-sm">
              {normalizeApiError(notificationsQuery.error).message}
            </p>
            <button
              type="button"
              onClick={() => void notificationsQuery.refetch()}
              className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/18"
            >
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : !data || data.content.length === 0 ? (
          <div className="glass-panel rounded-2xl p-8">
            <StatusBadge tone="neutral" label="Inbox empty" />
            <h2 className="font-display mt-4 text-2xl font-medium text-white">
              No notifications yet
            </h2>
            <p className="mt-2 max-w-[520px] text-sm text-(--text-secondary)">
              When enrollments, complaints, reservations, or university
              announcements generate updates for your account, they will appear
              here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <ul className="space-y-3">
              {data.content.map((notification) => {
                const isUnread = notification.readAt === null;
                const isMarkingThis = pendingId === notification.id;
                const relatedLink = resolveNotificationLink(
                  notification.entityType,
                  user,
                );

                return (
                  <li
                    key={notification.id}
                    className={`glass-panel rounded-2xl p-5 transition-colors ${
                      isUnread ? 'border-white/28' : 'opacity-85'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge
                            tone={isUnread ? 'brass' : 'neutral'}
                            label={isUnread ? 'Unread' : 'Read'}
                            icon={
                              isUnread ? undefined : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )
                            }
                          />
                          <span className="font-technical text-[10px] tracking-[0.08em] text-(--accent-mist) uppercase">
                            {notification.category}
                          </span>
                          <span className="font-technical text-[10px] text-white/50">
                            {formatDateTime(notification.createdAt)}
                          </span>
                        </div>

                        <h2 className="font-display text-lg font-medium text-white">
                          {notification.title}
                        </h2>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {relatedLink ? (
                          <Link
                            to={relatedLink.to}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/8 px-3 py-1.5 text-xs font-medium text-(--accent-mist) transition-colors hover:bg-white/16 hover:text-white"
                          >
                            <span>{relatedLink.label}</span>
                            <ExternalLink aria-hidden="true" className="h-3 w-3" />
                          </Link>
                        ) : null}

                        {isUnread ? (
                          <button
                            type="button"
                            onClick={() => markReadMutation.mutate(notification.id)}
                            disabled={isMarkingThis}
                            aria-busy={isMarkingThis}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white bg-white px-3 py-1.5 text-xs font-semibold text-[#081217] transition-colors hover:bg-[#e5eff2] disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            <Check aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>
                              {isMarkingThis ? 'Marking…' : 'Mark as read'}
                            </span>
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <p className="mt-2.5 text-sm leading-relaxed text-(--text-secondary)">
                      {notification.message}
                    </p>
                  </li>
                );
              })}
            </ul>

            {totalPages > 1 ? (
              <nav
                aria-label="Notification pagination"
                className="glass-panel flex items-center justify-between gap-3 rounded-2xl px-5 py-3.5"
              >
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0 || notificationsQuery.isFetching}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/8 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/16 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Previous</span>
                </button>

                <span className="font-technical text-xs text-white/75">
                  Page {page + 1} of {totalPages}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setPage((p) => (p + 1 < totalPages ? p + 1 : p))
                  }
                  disabled={page + 1 >= totalPages || notificationsQuery.isFetching}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/8 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/16 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span>Next</span>
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
              </nav>
            ) : null}
          </div>
        )}
      </div>
    </AppShell>
  );
}
