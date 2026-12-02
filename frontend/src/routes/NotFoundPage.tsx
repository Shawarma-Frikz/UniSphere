import { useState } from 'react';
import { ArrowRight, Compass, RefreshCw } from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { ROUTES, resolveDashboardRoute } from '../app/routes';
import { ActionLink } from '../components/ActionLink';
import { StatusBadge } from '../components/StatusBadge';
import { AuthLayout } from '../layouts/AuthLayout';

const HALLWAY_NOTES = [
  'You wandered past the twilight library into an unscheduled wing.',
  'Even the registrar could not find this room on any semester timetable.',
  'Good news: taking a wrong turn in the fog does not count as an absence.',
  'This door is locked for the semester — let us guide you back to campus.',
] as const;

export function NotFoundPage() {
  const { user, isAuthenticated } = useAuth();
  const [noteIndex, setNoteIndex] = useState(0);
  const [dialAngle, setDialAngle] = useState(32);

  const dashboardTarget =
    isAuthenticated && user ? resolveDashboardRoute(user.roles) : null;

  function spinCompass() {
    setNoteIndex((prev) => (prev + 1) % HALLWAY_NOTES.length);
    setDialAngle((prev) => (prev + 95) % 360);
  }

  return (
    <AuthLayout
      eyebrow="404 / Off the Campus Map"
      title="This room does not exist."
      description="The link may have moved, or the address was mistyped. Use the links below to head back to the main campus."
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          <StatusBadge
            tone="brass"
            label="Room 404"
            icon={<Compass className="h-3.5 w-3.5" />}
          />
          <span className="font-technical text-[11px] text-white/60 uppercase">
            Unmapped Route
          </span>
        </div>

        <div className="glass-card-inset rounded-2xl p-5">
          <div className="flex items-center justify-between gap-4">
            <span className="font-display text-5xl font-light tracking-[-0.04em] text-white">
              404
            </span>
            <div
              aria-hidden="true"
              className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-white/20 bg-white/8 transition-transform duration-300"
              style={{ transform: `rotate(${dialAngle}deg)` }}
            >
              <Compass className="h-7 w-7 text-[var(--accent-amber)]" />
            </div>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
            {HALLWAY_NOTES[noteIndex]}
          </p>

          <button
            type="button"
            onClick={spinCompass}
            className="mt-4 inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/8 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/16"
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 text-[var(--accent-mist)]" />
            <span>Check another hallway</span>
          </button>
        </div>

        <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
          {dashboardTarget ? (
            <>
              <ActionLink to={dashboardTarget.to} variant="primary" className="flex-1">
                <span>{dashboardTarget.label}</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </ActionLink>
              <ActionLink to={ROUTES.home} variant="secondary">
                Public landing
              </ActionLink>
            </>
          ) : (
            <>
              <ActionLink to={ROUTES.home} variant="primary" className="flex-1">
                <span>Return to landing page</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </ActionLink>
              <ActionLink to={ROUTES.login} variant="secondary">
                Sign in
              </ActionLink>
            </>
          )}
        </div>
      </div>
    </AuthLayout>
  );
}
