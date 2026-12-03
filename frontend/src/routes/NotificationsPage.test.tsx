import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as authApi from '../lib/authApi';
import * as notificationsApi from '../lib/notificationsApi';
import { NotificationsPage, resolveNotificationLink } from './NotificationsPage';

vi.mock('../lib/authApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/authApi')>(
    '../lib/authApi',
  );
  return {
    ...actual,
    refreshAuthSession: vi.fn(),
    logoutAuthSession: vi.fn(),
  };
});

vi.mock('../lib/notificationsApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/notificationsApi')>(
    '../lib/notificationsApi',
  );
  return {
    ...actual,
    fetchNotificationsPage: vi.fn(),
    fetchUnreadNotificationCount: vi.fn(),
    markNotificationRead: vi.fn(),
  };
});

function renderNotificationsPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/notifications']}>
          <NotificationsPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('resolveNotificationLink', () => {
  it('links to related records only when the user is authorized to view them', () => {
    const student = {
      id: 's-1',
      email: 's@gmail.com',
      displayName: 'Student',
      status: 'ACTIVE' as const,
      emailVerifiedAt: '2026-12-01T08:00:00Z',
      roles: ['STUDENT'],
      permissions: [],
    };
    const professor = {
      ...student,
      id: 'p-1',
      roles: ['PROFESSOR'],
    };
    const complaintAdmin = {
      ...student,
      id: 'a-1',
      roles: ['ADMIN'],
      permissions: ['COMPLAINT_PROCESS'],
    };

    expect(resolveNotificationLink('COMPLAINT', student)?.to).toBe(
      '/student/complaints',
    );
    expect(resolveNotificationLink('COMPLAINT', complaintAdmin)?.to).toBe(
      '/admin/complaints',
    );
    expect(resolveNotificationLink('COMPLAINT', professor)).toBeNull();
    expect(resolveNotificationLink('ENROLLMENT', student)?.to).toBe(
      '/enrollments',
    );
    expect(resolveNotificationLink('ENROLLMENT', professor)).toBeNull();
    expect(resolveNotificationLink('RESERVATION', student)?.to).toBe(
      '/student/reservations',
    );
    expect(resolveNotificationLink('RESERVATION', professor)?.to).toBe(
      '/professor#reservations',
    );
    expect(resolveNotificationLink('CLASS_SESSION', student)?.to).toBe(
      '/student/timetable',
    );
    expect(resolveNotificationLink('ANNOUNCEMENT', student)?.to).toBe(
      '/student/communications',
    );
    expect(resolveNotificationLink('ANNOUNCEMENT', professor)?.to).toBe(
      '/professor/communications',
    );
    expect(resolveNotificationLink('COURSE_MATERIAL', student)?.to).toBe(
      '/student/communications',
    );
  });
});

describe('NotificationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('prompts unauthenticated visitors to sign in without calling notifications API', () => {
    renderNotificationsPage();

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /sign in to view notifications/i,
      }),
    ).toBeInTheDocument();
    expect(notificationsApi.fetchNotificationsPage).not.toHaveBeenCalled();
  });

  it('shows read/unread text badges, authorized links, pagination, and mark-read action', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'student-jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 's-1',
        email: 'student@gmail.com',
        displayName: 'Idris Student',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['STUDENT'],
        permissions: [],
      },
    });

    vi.mocked(notificationsApi.fetchUnreadNotificationCount).mockResolvedValue({
      count: 1,
    });
    vi.mocked(notificationsApi.fetchNotificationsPage).mockImplementation(
      async (page = 0) =>
        page === 0
          ? {
              content: [
                {
                  id: 'n-1',
                  category: 'COMPLAINT',
                  title: 'Ticket updated',
                  message: 'Your ticket is now in progress.',
                  entityType: 'COMPLAINT',
                  entityId: 'c-1',
                  createdAt: '2026-12-02T10:00:00Z',
                  readAt: null,
                },
                {
                  id: 'n-2',
                  category: 'ENROLLMENT',
                  title: 'Enrollment confirmed',
                  message: 'Enrolled in CS101.',
                  entityType: 'ENROLLMENT',
                  entityId: 'e-1',
                  createdAt: '2026-12-01T10:00:00Z',
                  readAt: '2026-12-01T11:00:00Z',
                },
              ],
              page: 0,
              size: 10,
              totalElements: 12,
              totalPages: 2,
            }
          : {
              content: [
                {
                  id: 'n-3',
                  category: 'ANNOUNCEMENT',
                  title: 'Campus notice',
                  message: 'Library open late.',
                  entityType: 'ANNOUNCEMENT',
                  entityId: 'a-1',
                  createdAt: '2026-11-30T10:00:00Z',
                  readAt: '2026-11-30T12:00:00Z',
                },
              ],
              page: 1,
              size: 10,
              totalElements: 12,
              totalPages: 2,
            },
    );
    vi.mocked(notificationsApi.markNotificationRead).mockResolvedValue();

    renderNotificationsPage();

    expect(await screen.findByText('Ticket updated')).toBeInTheDocument();
    expect(screen.getByText('Unread')).toBeInTheDocument();
    expect(screen.getByText('Read')).toBeInTheDocument();

    expect(
      screen.getByRole('link', { name: /view my complaints/i }),
    ).toHaveAttribute('href', '/student/complaints');
    expect(
      screen.getByRole('link', { name: /view enrollments/i }),
    ).toHaveAttribute('href', '/enrollments');

    await user.click(screen.getByRole('button', { name: /mark as read/i }));
    await waitFor(() => {
      expect(notificationsApi.markNotificationRead).toHaveBeenCalledWith('n-1');
    });

    await user.click(screen.getByRole('button', { name: /^next$/i }));
    expect(await screen.findByText('Campus notice')).toBeInTheDocument();
    expect(notificationsApi.fetchNotificationsPage).toHaveBeenCalledWith(
      1,
      10,
      expect.any(AbortSignal),
    );
  });

  it('renders empty state and retryable error state', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'prof-jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 'p-1',
        email: 'prof@unisphere.local',
        displayName: 'Prof. Ada',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['PROFESSOR'],
        permissions: [],
      },
    });
    vi.mocked(notificationsApi.fetchUnreadNotificationCount).mockResolvedValue({
      count: 0,
    });
    vi.mocked(notificationsApi.fetchNotificationsPage)
      .mockRejectedValueOnce(
        new ApiClientError({
          message: 'Notifications service unreachable.',
          status: 503,
          code: 'SERVICE_UNAVAILABLE',
          isNetworkError: false,
        }),
      )
      .mockResolvedValueOnce({
        content: [],
        page: 0,
        size: 10,
        totalElements: 0,
        totalPages: 0,
      });

    renderNotificationsPage();

    expect(
      await screen.findByText('Notifications unavailable'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^retry$/i }));

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: /no notifications yet/i,
      }),
    ).toBeInTheDocument();
  });
});
