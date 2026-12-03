import { useState } from 'react';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Bell, Home, LogOut, Menu, Settings, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { BrandMark } from '../components/BrandMark';

export interface WorkspaceNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  active?: boolean;
  badge?: string | number;
}

export interface AppShellProps {
  roleLabel: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  navItems: readonly WorkspaceNavItem[];
  headerActions?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  roleLabel,
  eyebrow,
  title,
  subtitle,
  navItems,
  headerActions,
  children,
}: AppShellProps) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:flex">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {mobileOpen ? (
        <div
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
        />
      ) : null}

      <aside
        id="workspace-sidebar"
        aria-label="Workspace navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-68 shrink-0 flex-col justify-between border-r border-white/12 bg-[#0a1419]/96 p-5 backdrop-blur-xl transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-4">
            <Link to={ROUTES.home} className="rounded-xl">
              <BrandMark subtitle={roleLabel} />
            </Link>
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-white/75 hover:bg-white/10 hover:text-white lg:hidden"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>

          <nav aria-label="Role sections" className="mt-5 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isHash = item.href.startsWith('#');
              const baseClass = `flex min-h-10 items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                item.active
                  ? 'border border-white/20 bg-white/12 text-white'
                  : 'border border-transparent text-white/70 hover:bg-white/6 hover:text-white'
              }`;

              const content = (
                <>
                  <span className="inline-flex items-center gap-2.5">
                    <Icon
                      aria-hidden="true"
                      className={`h-4 w-4 ${
                        item.active ? 'text-[var(--accent-amber)]' : 'text-white/55'
                      }`}
                    />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined ? (
                    <span className="font-technical rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] text-white/90">
                      {item.badge}
                    </span>
                  ) : null}
                </>
              );

              if (isHash) {
                return (
                  <a
                    key={item.href + item.label}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={baseClass}
                  >
                    {content}
                  </a>
                );
              }

              return (
                <Link
                  key={item.href + item.label}
                  to={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={baseClass}
                >
                  {content}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-4">
          <div className="space-y-1">
            <Link
              to={ROUTES.notifications}
              onClick={() => setMobileOpen(false)}
              className="flex min-h-9 items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium text-white/75 transition-colors hover:bg-white/8 hover:text-white"
            >
              <Bell aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Notification centre</span>
            </Link>
            <Link
              to={ROUTES.settings}
              onClick={() => setMobileOpen(false)}
              className="flex min-h-9 items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium text-white/75 transition-colors hover:bg-white/8 hover:text-white"
            >
              <Settings aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Settings</span>
            </Link>
            <Link
              to={ROUTES.home}
              onClick={() => setMobileOpen(false)}
              className="flex min-h-9 items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium text-white/70 transition-colors hover:bg-white/8 hover:text-white"
            >
              <Home aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Public campus home</span>
            </Link>
          </div>

          {user ? (
            <Link
              to={ROUTES.profile}
              onClick={() => setMobileOpen(false)}
              className="glass-card-inset block rounded-xl p-3 transition-colors hover:border-white/30"
            >
              <div className="flex items-center gap-2.5">
                {user.avatarDataUrl ? (
                  <img
                    src={user.avatarDataUrl}
                    alt=""
                    className="h-9 w-9 shrink-0 rounded-xl border border-white/20 object-cover"
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">
                    {user.displayName}
                  </p>
                  <p className="truncate text-xs text-white/60">{user.email}</p>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {user.roles.map((role) => (
                  <span
                    key={role}
                    className="font-technical rounded-full border border-white/15 bg-white/8 px-2 py-0.5 text-[10px] text-[var(--accent-mist)]"
                  >
                    {role}
                  </span>
                ))}
              </div>
              <span className="font-technical mt-2 block text-[10px] tracking-[0.08em] text-[var(--accent-amber)] uppercase">
                Manage profile →
              </span>
            </Link>
          ) : null}

          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/8 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/16 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#081217]/88 px-4 py-4 backdrop-blur-md sm:px-8">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <button
                type="button"
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                aria-controls="workspace-sidebar"
                onClick={() => setMobileOpen(true)}
                className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/8 text-white hover:bg-white/16 lg:hidden"
              >
                <Menu aria-hidden="true" className="h-4 w-4" />
              </button>
              <div>
                <p className="font-technical text-[10px] tracking-[0.14em] text-[var(--accent-mist)] uppercase">
                  {eyebrow}
                </p>
                <h1 className="font-display mt-0.5 text-2xl font-light tracking-[-0.025em] text-white sm:text-3xl">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {subtitle}
                  </p>
                ) : null}
              </div>
            </div>

            {headerActions ? (
              <div className="flex flex-wrap items-center gap-2.5">
                {headerActions}
              </div>
            ) : null}
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-8 sm:py-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
