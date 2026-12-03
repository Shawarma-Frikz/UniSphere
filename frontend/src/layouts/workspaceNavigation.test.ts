import { describe, expect, it } from 'vitest';
import { getWorkspaceNavigation } from './workspaceNavigation';

function labelsFor(pathname: string, roles: readonly string[]): string[] {
  return getWorkspaceNavigation(pathname, roles)?.map((item) => item.label) ?? [];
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
    const items = getWorkspaceNavigation('/admin/users', ['ADMIN']);

    expect(items).not.toBeNull();
    expect(new Set(items?.map((item) => item.href)).size).toBe(items?.length);
    expect(items?.map((item) => item.href)).toEqual(
      getWorkspaceNavigation('/admin/complaints', ['ADMIN'])?.map(
        (item) => item.href,
      ),
    );
  });

  it('keeps super-admin account and governance links available on admin routes', () => {
    const items = getWorkspaceNavigation('/admin/users', ['SUPER_ADMIN']);

    expect(labelsFor('/admin/users', ['SUPER_ADMIN'])).toContain('User directory');
    expect(items?.map((item) => item.href)).toContain('/super-admin/roles');
    expect(items?.map((item) => item.href)).toContain('/admin');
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
