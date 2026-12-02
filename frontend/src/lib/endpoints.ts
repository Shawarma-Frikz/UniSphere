export const API_ENDPOINTS = {
  foundation: '',
  catalogue: {
    faculties: '/catalogue/faculties',
    courses: '/catalogue/courses',
    offerings: '/catalogue/offerings',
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
  },
  users: {
    me: '/users/me',
  },
  enrollments: {
    eligibleOfferings: '/enrollments/eligible-offerings',
    mine: '/enrollments/me',
  },
  scheduling: {
    timetableMe: '/timetable/me',
    attendanceMe: '/attendance/me',
    reservationsMe: '/reservations/me',
  },
  complaints: {
    mine: '/complaints/me',
  },
  communication: {
    notificationsMe: '/notifications/me',
    unreadCount: '/notifications/me/unread-count',
    markNotificationRead: (id: string) => `/notifications/${id}/read`,
    announcements: '/announcements',
  },
} as const;
