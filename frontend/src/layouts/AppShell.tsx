import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Home,
  LogOut,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { ROUTES } from '../app/routes';
import { BrandMark } from '../components/BrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { getWorkspaceNavigation } from './workspaceNavigation';
import type { WorkspaceNavItem } from './workspaceNavigation';

export type { WorkspaceNavItem } from './workspaceNavigation';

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
  const { pathname, hash } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const closeMenuButtonRef = useRef<HTMLButtonElement>(null);
  const roleNavigation = getWorkspaceNavigation(
    pathname,
    user?.roles ?? [],
    user?.permissions ?? [],
  );
  const visibleNavItems = roleNavigation ?? navItems;
  const footerItems = [
    { label: 'Notification centre', href: ROUTES.notifications, icon: Bell },
    { label: 'Settings', href: ROUTES.settings, icon: Settings },
    { label: 'Public campus home', href: ROUTES.home, icon: Home },
  ].filter((item) => !visibleNavItems.some((navItem) => navItem.href === item.href));
  const mobileDrawerOpen = mobileOpen && !isDesktop;

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;

    const mediaQuery = window.matchMedia('(min-width: 1024px)');
    const updateViewport = () => {
      setIsDesktop(mediaQuery.matches);
      if (mediaQuery.matches) {
        setMobileOpen(false);
      } else {
        setSidebarCollapsed(false);
      }
    };

    updateViewport();
    mediaQuery.addEventListener('change', updateViewport);
    return () => mediaQuery.removeEventListener('change', updateViewport);
  }, []);

  useEffect(() => {
    if (!mobileDrawerOpen) return;

    const sidebar = sidebarRef.current;
    if (!sidebar) return;

    const focusable = Array.from(
      sidebar.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeMenuButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        return;
      }
      if (event.key !== 'Tab' || focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (!window.matchMedia('(min-width: 1024px)').matches) {
        mobileMenuButtonRef.current?.focus();
      }
    };
  }, [mobileDrawerOpen]);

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
    <div className="workspace-shell min-h-screen bg-(--bg-canvas) text-(--text-primary) lg:flex">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {mobileDrawerOpen ? (
        <div
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
        />
      ) : null}

      <aside
        ref={sidebarRef}
        id="workspace-sidebar"
        aria-label="Workspace navigation"
        aria-hidden={!isDesktop && !mobileOpen}
        aria-modal={mobileDrawerOpen || undefined}
        role={mobileDrawerOpen ? 'dialog' : undefined}
        inert={!isDesktop && !mobileOpen}
        className={`workspace-sidebar fixed inset-y-0 left-0 z-50 flex w-68 shrink-0 flex-col overflow-hidden border-r border-white/12 bg-[#0a1419]/96 p-5 backdrop-blur-xl transition-all duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarCollapsed ? 'lg:w-20 lg:px-3' : 'lg:w-68 lg:px-5'
        } ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            className={`flex shrink-0 gap-2 border-b border-white/10 pb-4 ${
              sidebarCollapsed
                ? 'flex-col items-center'
                : 'items-center justify-between'
            }`}
          >
            <Link
              to={ROUTES.home}
              className="rounded-xl"
              aria-label={sidebarCollapsed ? `UniSphere ${roleLabel} workspace` : undefined}
              title={sidebarCollapsed ? `${roleLabel} workspace` : undefined}
            >
              <BrandMark subtitle={roleLabel} compact={sidebarCollapsed} />
            </Link>
            <button
              type="button"
              aria-label={
                sidebarCollapsed
                  ? 'Expand navigation sidebar'
                  : 'Collapse navigation sidebar'
              }
              aria-expanded={!sidebarCollapsed}
              aria-controls="workspace-sidebar"
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
              title={
                sidebarCollapsed
                  ? 'Expand navigation sidebar'
                  : 'Collapse navigation sidebar'
              }
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 text-white/75 transition-colors hover:bg-white/10 hover:text-white lg:inline-flex"
            >
              {sidebarCollapsed ? (
                <ChevronRight aria-hidden="true" className="h-4 w-4" />
              ) : (
                <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              )}
            </button>
            <button
              ref={closeMenuButtonRef}
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-white/75 hover:bg-white/10 hover:text-white lg:hidden"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>

          <nav
            aria-label="Role sections"
            className="mt-5 min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain pr-1"
          >
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isHash = item.href.startsWith('#');
              const isActive = isHash
                ? hash === item.href
                : item.href.split('#')[0] === pathname &&
                  (!item.href.includes('#') || item.href.endsWith(hash));
              const isCurrent = isActive || (!roleNavigation && item.active);
              const baseClass = `flex min-h-10 items-center rounded-xl py-2 text-sm font-medium transition-colors ${
                sidebarCollapsed
                  ? 'justify-center px-2'
                  : 'justify-between gap-2 px-3'
              } ${
                isCurrent
                  ? 'border border-white/20 bg-white/12 text-white'
                  : 'border border-transparent text-white/70 hover:bg-white/6 hover:text-white'
              }`;

              const content = (
                <>
                  <span
                    className={`inline-flex items-center ${
                      sidebarCollapsed ? 'justify-center' : 'gap-2.5'
                    }`}
                  >
                    <Icon
                      aria-hidden="true"
                      className={`h-4 w-4 ${
                        isCurrent ? 'text-(--accent-amber)' : 'text-white/55'
                      }`}
                    />
                    <span className={sidebarCollapsed ? 'sr-only' : undefined}>
                      {item.label}
                    </span>
                  </span>
                  {!sidebarCollapsed && item.badge !== undefined ? (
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
                    aria-current={isCurrent ? 'page' : undefined}
                    className={baseClass}
                    title={sidebarCollapsed ? item.label : undefined}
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
                  aria-current={isCurrent ? 'page' : undefined}
                  className={baseClass}
                  title={sidebarCollapsed ? item.label : undefined}
                >
                  {content}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="shrink-0 space-y-3 border-t border-white/10 pt-4">
          <div className="space-y-1">
            {footerItems.map(({ label, href, icon: Icon }) => {
              const isCurrent = pathname === href;
              return (
                <Link
                  key={href}
                  to={href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={`flex min-h-9 items-center rounded-xl py-1.5 text-xs font-medium transition-colors ${
                    sidebarCollapsed
                      ? 'justify-center px-2'
                      : 'gap-2 px-3'
                  } ${
                    isCurrent
                      ? 'bg-white/12 text-white'
                      : 'text-white/75 hover:bg-white/8 hover:text-white'
                  }`}
                  title={sidebarCollapsed ? label : undefined}
                >
                  <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                  <span className={sidebarCollapsed ? 'sr-only' : undefined}>
                    {label}
                  </span>
                </Link>
              );
            })}
          </div>

          {user ? (
            <Link
              to={ROUTES.profile}
              onClick={() => setMobileOpen(false)}
              aria-current={pathname === ROUTES.profile ? 'page' : undefined}
              aria-label={
                sidebarCollapsed
                  ? `Manage profile for ${user.displayName}`
                  : undefined
              }
              title={
                sidebarCollapsed ? `Manage profile: ${user.displayName}` : undefined
              }
              className={`glass-card-inset block rounded-xl transition-colors hover:border-white/30 ${
                sidebarCollapsed ? 'p-2' : 'p-3'
              }`}
            >
              {sidebarCollapsed ? (
                user.avatarDataUrl ? (
                  <img
                    src={user.avatarDataUrl}
                    alt=""
                    className="h-9 w-9 shrink-0 rounded-xl border border-white/20 object-cover"
                  />
                ) : (
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 font-semibold text-white">
                    {user.displayName.trim().slice(0, 1).toUpperCase() || 'U'}
                  </span>
                )
              ) : (
                <>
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
                        className="font-technical rounded-full border border-white/15 bg-white/8 px-2 py-0.5 text-[10px] text-(--accent-mist)"
                      >
                        {role}
                      </span>
                    ))}
                  </div>
                  <span className="font-technical mt-2 block text-[10px] tracking-[0.08em] text-(--accent-amber) uppercase">
                    Manage profile →
                  </span>
                </>
              )}
            </Link>
          ) : null}

          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            aria-label={signingOut ? 'Signing out' : 'Sign out'}
            title={sidebarCollapsed ? 'Sign out' : undefined}
            className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/8 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/16 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
            <span className={sidebarCollapsed ? 'sr-only' : undefined}>
              {signingOut ? 'Signing out…' : 'Sign out'}
            </span>
          </button>
        </div>
      </aside>

      <div
        inert={!isDesktop && mobileOpen}
        className="flex min-w-0 flex-1 flex-col"
      >
        <header className="workspace-header sticky top-0 z-30 border-b border-white/10 bg-[#081217]/95 px-4 py-4 backdrop-blur-md sm:px-8">
          <div className="mx-auto flex max-w-300 flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <button
                ref={mobileMenuButtonRef}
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
                <p className="font-technical text-[10px] tracking-[0.14em] text-(--accent-mist) uppercase">
                  {eyebrow}
                </p>
                <h1 className="font-display mt-0.5 text-2xl font-light tracking-tight text-(--text-primary) sm:text-3xl">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="mt-0.5 text-xs text-(--text-secondary)">
                    {subtitle}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {headerActions}
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main
          id="main-content"
          className="workspace-main mx-auto w-full max-w-300 flex-1 px-4 py-6 sm:px-8 sm:py-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
