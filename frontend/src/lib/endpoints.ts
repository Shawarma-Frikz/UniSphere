export const API_ENDPOINTS = {
  foundation: '',
  catalogue: {
    faculties: '/catalogue/faculties',
    facultyById: (id: string) => `/catalogue/faculties/${id}`,
    departments: '/catalogue/departments',
    departmentById: (id: string) => `/catalogue/departments/${id}`,
    academicYears: '/catalogue/academic-years',
    academicYearById: (id: string) => `/catalogue/academic-years/${id}`,
    semesters: '/catalogue/semesters',
    semesterById: (id: string) => `/catalogue/semesters/${id}`,
    courses: '/catalogue/courses',
    courseById: (id: string) => `/catalogue/courses/${id}`,
    offerings: '/catalogue/offerings',
    offeringById: (id: string) => `/catalogue/offerings/${id}`,
  },
  auth: {
    csrf: '/auth/csrf',
    register: '/auth/register',
    verifyEmail: '/auth/verify-email',
    resendVerification: '/auth/verification/resend',
    login: '/auth/login',
    refresh: '/auth/refresh',
    logout: '/auth/logout',
    passwordResetRequest: '/auth/password-reset/request',
    passwordResetConfirm: '/auth/password-reset/confirm',
    staffInvitationComplete: '/auth/staff-invitation/complete',
  },
  users: {
    me: '/users/me',
  },
  enrollments: {
    eligibleOfferings: '/enrollments/eligible-offerings',
    create: '/enrollments',
    mine: '/enrollments/me',
    confirmations: '/enrollments/notifications/me',
  },
  scheduling: {
    timetableMe: '/timetable/me',
    attendanceMe: '/attendance/me',
    reservations: '/reservations',
    reservationsMe: '/reservations/me',
    cancelReservation: (id: string) => `/reservations/${id}/cancel`,
    sessionRoster: (sessionId: string) => `/sessions/${sessionId}/roster`,
    sessionAttendance: (sessionId: string) => `/sessions/${sessionId}/attendance`,
    sessions: '/sessions',
    sessionById: (id: string) => `/sessions/${id}`,
    resources: '/resources',
  },
  complaints: {
    create: '/complaints',
    mine: '/complaints/me',
    detail: (id: string) => `/complaints/${id}`,
    comments: (id: string) => `/complaints/${id}/comments`,
  },
  communication: {
    notificationsMe: '/notifications/me',
    unreadCount: '/notifications/me/unread-count',
    markNotificationRead: (id: string) => `/notifications/${id}/read`,
    notificationPreferences: '/notifications/preferences',
    announcements: '/announcements',
    professorOfferingAnnouncements: (offeringId: string) =>
      `/professor/offerings/${offeringId}/announcements`,
    professorOfferingAnnouncement: (offeringId: string, announcementId: string) =>
      `/professor/offerings/${offeringId}/announcements/${announcementId}`,
    offeringMaterials: (offeringId: string) => `/offerings/${offeringId}/materials`,
    professorOfferingMaterials: (offeringId: string) =>
      `/professor/offerings/${offeringId}/materials`,
    professorOfferingMaterial: (offeringId: string, materialId: string) =>
      `/professor/offerings/${offeringId}/materials/${materialId}`,
    materialDownload: (materialId: string) =>
      `/course-materials/${materialId}/download`,
  },
  admin: {
    users: '/admin/users',
    staffInvitations: '/admin/users/invitations',
    resendStaffInvitation: (userId: string) =>
      `/admin/users/${userId}/invitation/resend`,
    userStatus: (userId: string) => `/admin/users/${userId}/status`,
    userRoles: (userId: string) => `/admin/users/${userId}/roles`,
    roles: '/admin/roles',
    rolePermissions: (roleName: string) => `/admin/roles/${roleName}/permissions`,
    permissions: '/admin/permissions',
    securityEvents: '/admin/security-events',
    auditEvents: '/admin/audit-events',
    enrollmentWindows: '/admin/enrollment-windows',
    enrollmentWindowById: (id: string) => `/admin/enrollment-windows/${id}`,
    sessions: '/admin/sessions',
    scheduleSeries: '/admin/schedule-series',
    scheduleSeriesById: (id: string) => `/admin/schedule-series/${id}`,
    scheduleBreaks: '/admin/schedule-breaks',
    scheduleBreakById: (id: string) => `/admin/schedule-breaks/${id}`,
    resources: '/admin/resources',
    resourceById: (id: string) => `/admin/resources/${id}`,
    reservations: '/admin/reservations',
    reservationDecision: (id: string) => `/admin/reservations/${id}/decision`,
    complaints: '/admin/complaints',
    complaintAssignment: (id: string) => `/admin/complaints/${id}/assignment`,
    complaintStatus: (id: string) => `/admin/complaints/${id}/status`,
    complaintComments: (id: string) => `/admin/complaints/${id}/comments`,
    gradeUnlock: (offeringId: string, enrollmentId: string) =>
      `/admin/offerings/${offeringId}/enrollments/${enrollmentId}/grade-unlock`,
    systemSettings: '/admin/system-settings',
  },
  system: {
    settings: '/system/settings',
  },
  grading: {
    studentMe: '/grades/me',
    professorOffering: (offeringId: string) =>
      `/professor/offerings/${offeringId}/grades`,
    professorAssessments: (offeringId: string) =>
      `/professor/offerings/${offeringId}/assessments`,
    professorGrades: (offeringId: string) =>
      `/professor/offerings/${offeringId}/grades`,
    professorPublish: (offeringId: string) =>
      `/professor/offerings/${offeringId}/grades/publish`,
  },
  actuator: {
    metrics: '/actuator/metrics',
  },
} as const;
