import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from './AppShell';

vi.mock('../app/AuthContext', () => ({
  useAuth: () => ({
    user: {
      displayName: 'Test administrator',
      email: 'admin@example.test',
      roles: ['SUPER_ADMIN'],
      permissions: [],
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
});
