import {
  Activity,
  BookOpen,
  Building2,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  Compass,
  FileSearch,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  MapPin,
  Megaphone,
  MessageSquareWarning,
  Settings2,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ROUTES } from '../app/routes';

export interface WorkspaceNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  active?: boolean;
  badge?: string | number;
  requiresAnyPermission?: readonly string[];
}

const STUDENT_NAV: readonly WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.student, icon: LayoutDashboard },
  { label: 'Course catalogue', href: ROUTES.catalogue, icon: Compass },
  { label: 'Enroll', href: ROUTES.enroll, icon: BookOpen },
  { label: 'My courses', href: ROUTES.enrollments, icon: CalendarClock },
  { label: 'Course updates', href: ROUTES.studentCommunications, icon: Megaphone },
  { label: 'Timetable', href: ROUTES.studentTimetable, icon: CalendarClock },
  { label: 'Attendance', href: ROUTES.studentAttendance, icon: ClipboardList },
  { label: 'Grades', href: ROUTES.studentGrades, icon: GraduationCap },
  { label: 'Reservations', href: ROUTES.studentReservations, icon: MapPin },
  { label: 'Complaints', href: ROUTES.studentComplaints, icon: MessageSquareWarning },
];

const PROFESSOR_NAV: readonly WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.professor, icon: LayoutDashboard },
  { label: 'Assigned courses', href: ROUTES.professorCourses, icon: BookOpen },
  { label: 'Course roster', href: ROUTES.professorRoster, icon: Users },
  { label: 'Attendance', href: ROUTES.professorAttendance, icon: ClipboardCheck },
  { label: 'Grade entry', href: ROUTES.professorGrades, icon: GraduationCap },
  { label: 'Announcements', href: ROUTES.professorCommunications, icon: MessageSquareWarning },
];

const ADMIN_NAV: readonly WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.admin, icon: LayoutDashboard },
  {
    label: 'Organization',
    href: ROUTES.adminOrganization,
    icon: Building2,
    requiresAnyPermission: ['CATALOGUE_WRITE', 'CATALOGUE_ARCHIVE'],
  },
  {
    label: 'Academic catalogue',
    href: ROUTES.adminCatalogue,
    icon: BookOpen,
    requiresAnyPermission: ['CATALOGUE_WRITE', 'CATALOGUE_ARCHIVE'],
  },
  {
    label: 'Enrollment controls',
    href: ROUTES.adminEnrollmentControls,
    icon: ClipboardCheck,
    requiresAnyPermission: ['ENROLLMENT_WINDOW_MANAGE'],
  },
  {
    label: 'Schedules',
    href: ROUTES.adminSchedules,
    icon: CalendarClock,
    requiresAnyPermission: ['SCHEDULE_MANAGE'],
  },
  {
    label: 'Rooms & resources',
    href: ROUTES.adminResources,
    icon: Building2,
    requiresAnyPermission: ['RESOURCE_MANAGE'],
  },
  {
    label: 'Reservations',
    href: ROUTES.adminReservations,
    icon: KeyRound,
    requiresAnyPermission: ['RESERVATION_REVIEW'],
  },
  {
    label: 'Complaints',
    href: ROUTES.adminComplaints,
    icon: MessageSquareWarning,
    requiresAnyPermission: ['COMPLAINT_PROCESS'],
  },
  {
    label: 'Users',
    href: ROUTES.adminUsers,
    icon: Users,
    requiresAnyPermission: ['USER_READ'],
  },
];

const SUPER_ADMIN_NAV: readonly WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.superAdmin, icon: LayoutDashboard },
  {
    label: 'User directory',
    href: ROUTES.adminUsers,
    icon: Users,
    requiresAnyPermission: ['USER_READ', 'USER_CREATE'],
  },
  {
    label: 'Roles & permissions',
    href: ROUTES.superAdminRoles,
    icon: KeyRound,
    requiresAnyPermission: ['ROLE_PERMISSION_ASSIGN'],
  },
  {
    label: 'System configuration',
    href: ROUTES.superAdminSystem,
    icon: Settings2,
    requiresAnyPermission: ['SYSTEM_CONFIGURATION_MANAGE'],
  },
  {
    label: 'Audit & security',
    href: ROUTES.superAdminAudit,
    icon: FileSearch,
    requiresAnyPermission: ['AUDIT_EVENT_READ', 'SECURITY_EVENT_READ'],
  },
  {
    label: 'Schedules',
    href: ROUTES.adminSchedules,
    icon: CalendarClock,
    requiresAnyPermission: ['SCHEDULE_MANAGE'],
  },
  {
    label: 'Admin operations',
    href: ROUTES.admin,
    icon: Activity,
    requiresAnyPermission: [
      'CATALOGUE_WRITE',
      'CATALOGUE_ARCHIVE',
      'ENROLLMENT_WINDOW_MANAGE',
      'SCHEDULE_MANAGE',
      'RESOURCE_MANAGE',
      'RESERVATION_REVIEW',
      'COMPLAINT_PROCESS',
      'GRADE_MANAGE',
      'ANNOUNCEMENT_MANAGE',
    ],
  },
];

function isWithinRoute(pathname: string, route: string): boolean {
  return pathname === route || pathname.startsWith(`${route}/`);
}

function filterByPermission(
  items: readonly WorkspaceNavItem[],
  permissions: readonly string[],
): readonly WorkspaceNavItem[] {
  const grantedPermissions = new Set(permissions);
  return items.filter(
    (item) =>
      !item.requiresAnyPermission ||
      item.requiresAnyPermission.some((permission) =>
        grantedPermissions.has(permission),
      ),
  );
}

export function getWorkspaceNavigation(
  pathname: string,
  roles: readonly string[],
  permissions: readonly string[] = [],
): readonly WorkspaceNavItem[] | null {
  if (isWithinRoute(pathname, ROUTES.superAdmin)) {
    return filterByPermission(SUPER_ADMIN_NAV, permissions);
  }
  if (isWithinRoute(pathname, ROUTES.professor)) {
    return filterByPermission(PROFESSOR_NAV, permissions);
  }
  if (
    isWithinRoute(pathname, ROUTES.student) ||
    pathname === ROUTES.enroll ||
    pathname === ROUTES.enrollments
  ) {
    return filterByPermission(STUDENT_NAV, permissions);
  }
  if (isWithinRoute(pathname, ROUTES.admin)) {
    return filterByPermission(
      roles.includes('SUPER_ADMIN') ? SUPER_ADMIN_NAV : ADMIN_NAV,
      permissions,
    );
  }

  if (roles.includes('SUPER_ADMIN')) {
    return filterByPermission(SUPER_ADMIN_NAV, permissions);
  }
  if (roles.includes('ADMIN')) return filterByPermission(ADMIN_NAV, permissions);
  if (roles.includes('PROFESSOR')) {
    return filterByPermission(PROFESSOR_NAV, permissions);
  }
  if (roles.includes('STUDENT')) return filterByPermission(STUDENT_NAV, permissions);
  return null;
}
