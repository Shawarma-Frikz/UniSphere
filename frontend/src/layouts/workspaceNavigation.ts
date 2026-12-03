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
}

const STUDENT_NAV: readonly WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.student, icon: LayoutDashboard },
  { label: 'Course catalogue', href: ROUTES.catalogue, icon: Compass },
  { label: 'Enroll', href: ROUTES.enroll, icon: BookOpen },
  { label: 'My courses', href: ROUTES.enrollments, icon: CalendarClock },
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
  { label: 'Organization', href: ROUTES.adminOrganization, icon: Building2 },
  { label: 'Academic catalogue', href: ROUTES.adminCatalogue, icon: BookOpen },
  { label: 'Enrollment controls', href: ROUTES.adminEnrollmentControls, icon: ClipboardCheck },
  { label: 'Schedules', href: ROUTES.adminSchedules, icon: CalendarClock },
  { label: 'Rooms & resources', href: ROUTES.adminResources, icon: Building2 },
  { label: 'Reservations', href: ROUTES.adminReservations, icon: KeyRound },
  { label: 'Complaints', href: ROUTES.adminComplaints, icon: MessageSquareWarning },
  { label: 'Users', href: ROUTES.adminUsers, icon: Users },
];

const SUPER_ADMIN_NAV: readonly WorkspaceNavItem[] = [
  { label: 'Overview', href: ROUTES.superAdmin, icon: LayoutDashboard },
  { label: 'User directory', href: ROUTES.adminUsers, icon: Users },
  { label: 'Roles & permissions', href: ROUTES.superAdminRoles, icon: KeyRound },
  { label: 'System configuration', href: ROUTES.superAdminSystem, icon: Settings2 },
  { label: 'Audit & security', href: ROUTES.superAdminAudit, icon: FileSearch },
  { label: 'Admin operations', href: ROUTES.admin, icon: Activity },
];

function isWithinRoute(pathname: string, route: string): boolean {
  return pathname === route || pathname.startsWith(`${route}/`);
}

export function getWorkspaceNavigation(
  pathname: string,
  roles: readonly string[],
): readonly WorkspaceNavItem[] | null {
  if (isWithinRoute(pathname, ROUTES.superAdmin)) {
    return SUPER_ADMIN_NAV;
  }
  if (isWithinRoute(pathname, ROUTES.professor)) {
    return PROFESSOR_NAV;
  }
  if (
    isWithinRoute(pathname, ROUTES.student) ||
    pathname === ROUTES.enroll ||
    pathname === ROUTES.enrollments
  ) {
    return STUDENT_NAV;
  }
  if (isWithinRoute(pathname, ROUTES.admin)) {
    return roles.includes('SUPER_ADMIN') ? SUPER_ADMIN_NAV : ADMIN_NAV;
  }

  if (roles.includes('SUPER_ADMIN')) return SUPER_ADMIN_NAV;
  if (roles.includes('ADMIN')) return ADMIN_NAV;
  if (roles.includes('PROFESSOR')) return PROFESSOR_NAV;
  if (roles.includes('STUDENT')) return STUDENT_NAV;
  return null;
}
