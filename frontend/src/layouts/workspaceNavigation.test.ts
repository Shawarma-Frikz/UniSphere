import { describe, expect, it } from 'vitest';
import { getWorkspaceNavigation } from './workspaceNavigation';

const ADMIN_PERMISSIONS = [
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
];

const SUPER_ADMIN_PERMISSIONS = [
  ...ADMIN_PERMISSIONS,
  'USER_ROLE_ASSIGN',
  'ROLE_PERMISSION_ASSIGN',
  'SECURITY_EVENT_READ',
  'AUDIT_EVENT_READ',
  'USER_CREATE',
  'SYSTEM_CONFIGURATION_MANAGE',
];

function labelsFor(
  pathname: string,
  roles: readonly string[],
  permissions: readonly string[] = [],
): string[] {
  return (
    getWorkspaceNavigation(pathname, roles, permissions)?.map(
      (item) => item.label,
    ) ?? []
  );
}

describe('workspace navigation', () => {
  it('keeps every student destination available across student routes', () => {
    const timetableItems = getWorkspaceNavigation('/student/timetable', ['STUDENT']);
    const complaintItems = getWorkspaceNavigation('/student/complaints', ['STUDENT']);

    expect(timetableItems).toEqual(complaintItems);
    expect(labelsFor('/student/attendance', ['STUDENT'])).toEqual([
      'Overview',
      'Course catalogue',
      'Enroll',
      'My courses',
      'Course updates',
      'Timetable',
      'Attendance',
      'Grades',
      'Reservations',
      'Complaints',
    ]);
  });

  it('keeps all professor workflows available from each professor route', () => {
    const items = getWorkspaceNavigation('/professor/attendance', ['PROFESSOR']);

    expect(items?.map((item) => item.href)).toEqual(
      getWorkspaceNavigation('/professor/grades', ['PROFESSOR'])?.map(
        (item) => item.href,
      ),
    );
    expect(labelsFor('/professor/attendance', ['PROFESSOR'])).toContain(
      'Announcements',
    );
  });

  it('uses one stable admin menu without duplicate destinations', () => {
    const items = getWorkspaceNavigation(
      '/admin/users',
      ['ADMIN'],
      ADMIN_PERMISSIONS,
    );

    expect(items).not.toBeNull();
    expect(new Set(items?.map((item) => item.href)).size).toBe(items?.length);
    expect(items?.map((item) => item.href)).toEqual(
      getWorkspaceNavigation(
        '/admin/complaints',
        ['ADMIN'],
        ADMIN_PERMISSIONS,
      )?.map((item) => item.href),
    );
  });

  it('keeps super-admin account and governance links available on admin routes', () => {
    const items = getWorkspaceNavigation(
      '/admin/users',
      ['SUPER_ADMIN'],
      SUPER_ADMIN_PERMISSIONS,
    );

    expect(
      labelsFor('/admin/users', ['SUPER_ADMIN'], SUPER_ADMIN_PERMISSIONS),
    ).toContain('User directory');
    expect(items?.map((item) => item.href)).toContain('/super-admin/roles');
    expect(items?.map((item) => item.href)).toContain('/admin/schedules');
    expect(items?.map((item) => item.href)).toContain('/admin');
  });

  it('shows only admin actions granted to the current account', () => {
    expect(labelsFor('/admin', ['ADMIN'], ['SCHEDULE_MANAGE'])).toEqual([
      'Overview',
      'Schedules',
    ]);
  });

  it('keeps student workflows role-based without exposing staff destinations', () => {
    const labels = labelsFor('/student', ['STUDENT']);
    expect(labels).toContain('Enroll');
    expect(labels).toContain('Complaints');
    expect(labels).not.toContain('Roles & permissions');
    expect(labels).not.toContain('System configuration');
  });

  it('does not duplicate destinations in any role menu', () => {
    const cases = [
      ['/student', ['STUDENT']],
      ['/professor', ['PROFESSOR']],
      ['/admin', ['ADMIN']],
      ['/super-admin', ['SUPER_ADMIN']],
    ] as const;

    for (const [pathname, roles] of cases) {
      const items = getWorkspaceNavigation(pathname, roles);
      expect(items).not.toBeNull();
      expect(new Set(items?.map((item) => item.href)).size).toBe(items?.length);
    }
  });
});
