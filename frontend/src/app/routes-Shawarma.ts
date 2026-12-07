export const ROUTES = {
  home: '/',
  login: '/login',
  register: '/register',
  verifyEmail: '/verify-email',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  acceptInvitation: '/accept-invitation',
  student: '/student',
  studentTimetable: '/student/timetable',
  studentAttendance: '/student/attendance',
  studentCommunications: '/student/communications',
  studentGrades: '/student/grades',
  studentReservations: '/student/reservations',
  studentComplaints: '/student/complaints',
  catalogue: '/catalogue',
  enroll: '/enroll',
  enrollments: '/enrollments',
  professor: '/professor',
  professorCourses: '/professor/courses',
  professorRoster: '/professor/roster',
  professorAttendance: '/professor/attendance',
  professorGrades: '/professor/grades',
  professorCommunications: '/professor/communications',
  admin: '/admin',
  adminOrganization: '/admin/organization',
  adminCatalogue: '/admin/catalogue',
  adminEnrollmentControls: '/admin/enrollment-controls',
  adminSchedules: '/admin/schedules',
  adminResources: '/admin/resources',
  adminReservations: '/admin/reservations',
  adminUsers: '/admin/users',
  adminComplaints: '/admin/complaints',
  superAdmin: '/super-admin',
  superAdminRoles: '/super-admin/roles',
  superAdminSystem: '/super-admin/system',
  superAdminAudit: '/super-admin/audit',
  profile: '/profile',
  settings: '/settings',
  notifications: '/notifications',
  unauthorized: '/unauthorized',
} as const;

export function resolveDashboardRoute(roles?: readonly string[]): {
  to: string;
  label: string;
} {
  if (!roles || roles.length === 0) {
    return { to: ROUTES.home, label: 'Return to UniSphere' };
  }
  if (roles.includes('SUPER_ADMIN')) {
    return { to: ROUTES.superAdmin, label: 'Go to Super-Admin Overview' };
  }
  if (roles.includes('ADMIN')) {
    return { to: ROUTES.admin, label: 'Go to Admin Overview' };
  }
  if (roles.includes('PROFESSOR')) {
    return { to: ROUTES.professor, label: 'Go to Professor Overview' };
  }
  if (roles.includes('STUDENT')) {
    return { to: ROUTES.student, label: 'Go to Student Overview' };
  }
  return { to: ROUTES.home, label: 'Return to UniSphere' };
}
