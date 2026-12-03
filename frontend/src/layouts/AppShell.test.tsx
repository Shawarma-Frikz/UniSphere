import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from './AppShell';

vi.mock('../app/AuthContext', () => ({
  useAuth: () => ({
    user: {
      displayName: 'Test administrator',
      email: 'admin@example.test',
      roles: ['SUPER_ADMIN'],
      permissions: [
        'USER_READ',
        'ACCOUNT_STATUS_UPDATE',
        'CATALOGUE_WRITE',
        'CATALOGUE_ARCHIVE',
        'ENROLLMENT_WINDOW_MANAGE',
        'RESOURCE_MANAGE',
        'SCHEDULE_MANAGE',
        'RESERVATION_REVIEW',
        'COMPLAINT_PROCESS',
        'ANNOUNCEMENT_MANAGE',
        'GRADE_MANAGE',
        'USER_ROLE_ASSIGN',
        'ROLE_PERMISSION_ASSIGN',
        'SECURITY_EVENT_READ',
        'AUDIT_EVENT_READ',
        'USER_CREATE',
        'SYSTEM_CONFIGURATION_MANAGE',
      ],
      avatarDataUrl: null,
    },
    logout: vi.fn(),
  }),
}));

describe('AppShell navigation', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn((query: string) => ({
        matches: query === '(min-width: 1024px)',
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it('renders the same super-admin destinations and marks the active page', () => {
    render(
      <MemoryRouter initialEntries={['/super-admin/roles']}>
        <AppShell
          roleLabel="SUPER_ADMIN"
          eyebrow="Access control"
          title="Roles"
          navItems={[]}
        >
          <p>Role controls</p>
        </AppShell>
      </MemoryRouter>,
    );

    const navigation = screen.getByRole('navigation', { name: 'Role sections' });
    const links = within(navigation).getAllByRole('link');

    expect(links.map((link) => link.textContent?.trim())).toEqual([
      'Overview',
      'User directory',
      'Roles & permissions',
      'System configuration',
      'Audit & security',
      'Schedules',
      'Admin operations',
    ]);
    expect(
      within(navigation).getByRole('link', { name: 'Roles & permissions' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(navigation).queryByRole('link', { name: /manage roles/i }),
    ).not.toBeInTheDocument();
  });

  it('keeps global notification and settings links in the sidebar footer', () => {
    render(
      <MemoryRouter initialEntries={['/super-admin']}>
        <AppShell
          roleLabel="SUPER_ADMIN"
          eyebrow="Overview"
          title="Super Admin"
          navItems={[]}
        >
          <p>Overview</p>
        </AppShell>
      </MemoryRouter>,
    );

    expect(screen.getAllByRole('link', { name: 'Notification centre' })).toHaveLength(
      1,
    );
    expect(screen.getAllByRole('link', { name: 'Settings' })).toHaveLength(1);
  });

  it('collapses and expands the desktop sidebar without hiding navigation labels', () => {
    render(
      <MemoryRouter initialEntries={['/super-admin/roles']}>
        <AppShell
          roleLabel="SUPER_ADMIN"
          eyebrow="Access control"
          title="Roles"
          navItems={[]}
        >
          <p>Role controls</p>
        </AppShell>
      </MemoryRouter>,
    );

    const navigation = screen.getByRole('navigation', { name: 'Role sections' });
    const sidebar = screen.getByRole('complementary', {
      name: 'Workspace navigation',
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Collapse navigation sidebar' }),
    );

    expect(sidebar).toHaveClass('lg:w-20');
    expect(
      within(navigation).getByRole('link', { name: 'User directory' }),
    ).toHaveAttribute('title', 'User directory');
    expect(
      screen.getByRole('button', { name: 'Expand navigation sidebar' }),
    ).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(
      screen.getByRole('button', { name: 'Expand navigation sidebar' }),
    );

    expect(sidebar).toHaveClass('lg:w-68');
    expect(
      screen.getByRole('button', { name: 'Collapse navigation sidebar' }),
    ).toHaveAttribute('aria-expanded', 'true');
  });
});
