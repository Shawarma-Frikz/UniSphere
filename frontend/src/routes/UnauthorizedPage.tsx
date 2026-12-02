import { ArrowRight, ShieldAlert } from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { ROUTES, resolveDashboardRoute } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { StatusBadge } from '../components/StatusBadge';
import { AuthLayout } from '../layouts/AuthLayout';

export function UnauthorizedPage() {
  const { user, isAuthenticated } = useAuth();
  const safeTarget = isAuthenticated && user
    ? resolveDashboardRoute(user.roles)
    : { to: ROUTES.login, label: 'Sign in to UniSphere' };

  return (
    <AuthLayout
      eyebrow="403 / Access Restricted"
      title="You do not have permission to view this page."
      description="UniSphere enforces role and ownership permissions on every workspace route. If you believe you need access, contact a university administrator."
    >
      <div className="space-y-5">
        <StatusBadge
          tone="clay"
          label="403 Forbidden"
          icon={<ShieldAlert className="h-3.5 w-3.5" />}
        />

        <div>
          <h2 className="font-display text-2xl font-medium text-white">
            Permission required
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            {isAuthenticated && user
              ? `You are signed in as ${user.displayName}, but your current role or permission scope does not allow access to this section.`
              : 'This section requires an authenticated account with the appropriate campus role.'}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
          <ActionLink to={safeTarget.to} variant="primary" className="flex-1">
            <span>{safeTarget.label}</span>
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </ActionLink>
          <ActionLink to={ROUTES.home} variant="secondary">
            Public home
          </ActionLink>
        </div>
      </div>
    </AuthLayout>
  );
}
