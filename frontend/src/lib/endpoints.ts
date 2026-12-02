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
} as const;
