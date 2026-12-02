import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as adminApi from '../lib/adminApi';
import * as authApi from '../lib/authApi';
import * as publicApi from '../lib/publicApi';
import { AdminOverviewPage } from './AdminOverviewPage';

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

vi.mock('../lib/publicApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/publicApi')>(
    '../lib/publicApi',
  );
  return {
    ...actual,
    fetchPublicFaculties: vi.fn(),
    fetchPublicCourses: vi.fn(),
    fetchPublicOfferings: vi.fn(),
  };
});

vi.mock('../lib/adminApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/adminApi')>(
    '../lib/adminApi',
  );
  return {
    ...actual,
    fetchAdminEnrollmentWindows: vi.fn(),
    fetchAdminSessions: vi.fn(),
    fetchCampusResources: vi.fn(),
    fetchAdminPendingReservations: vi.fn(),
    fetchAdminComplaints: vi.fn(),
    fetchAdminUsers: vi.fn(),
  };
});

const EMPTY_PAGE = {
  content: [],
  page: 0,
  size: 5,
  totalElements: 0,
  totalPages: 0,
};

function mockAllAdminEmpty() {
  vi.mocked(publicApi.fetchPublicFaculties).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(publicApi.fetchPublicCourses).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(publicApi.fetchPublicOfferings).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(adminApi.fetchAdminEnrollmentWindows).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(adminApi.fetchAdminSessions).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(adminApi.fetchCampusResources).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(adminApi.fetchAdminPendingReservations).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(adminApi.fetchAdminComplaints).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(adminApi.fetchAdminUsers).mockResolvedValue(EMPTY_PAGE);
}

function renderAdminOverview() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin']}>
          <AdminOverviewPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AdminOverviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('prompts unauthenticated visitors to sign in without calling admin endpoints', () => {
    renderAdminOverview();

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /sign in to view the admin overview/i,
      }),
    ).toBeInTheDocument();
    expect(adminApi.fetchAdminEnrollmentWindows).not.toHaveBeenCalled();
  });

  it('shows forbidden view when signed-in user lacks ADMIN or SUPER_ADMIN role', async () => {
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

    renderAdminOverview();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /administrator role required/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Access denied')).toBeInTheDocument();
    expect(adminApi.fetchAdminUsers).not.toHaveBeenCalled();
  });

  it('respects assigned admin permissions and skips unauthorized queues', async () => {
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'admin-jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 'a-1',
        email: 'academic.admin@unisphere.local',
        displayName: 'Academic Admin',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['ADMIN'],
        permissions: ['CATALOGUE_WRITE', 'ENROLLMENT_WINDOW_MANAGE'],
      },
    });
    mockAllAdminEmpty();

    renderAdminOverview();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /welcome, academic admin/i,
      }),
    ).toBeInTheDocument();

    expect(
      await screen.findByText(/no registration windows configured/i),
    ).toBeInTheDocument();
    expect(adminApi.fetchAdminEnrollmentWindows).toHaveBeenCalledTimes(1);

    expect(adminApi.fetchAdminSessions).not.toHaveBeenCalled();
    expect(adminApi.fetchAdminPendingReservations).not.toHaveBeenCalled();
    expect(adminApi.fetchAdminComplaints).not.toHaveBeenCalled();
    expect(adminApi.fetchAdminUsers).not.toHaveBeenCalled();

    expect(screen.getAllByText('Outside assigned scope').length).toBe(4);
  });

  it('renders live administrative data across all permitted sections', async () => {
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'super-jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 'sa-1',
        email: 'super@unisphere.local',
        displayName: 'System Administrator',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['SUPER_ADMIN'],
        permissions: [
          'CATALOGUE_WRITE',
          'ENROLLMENT_WINDOW_MANAGE',
          'SCHEDULE_MANAGE',
          'RESOURCE_MANAGE',
          'RESERVATION_REVIEW',
          'COMPLAINT_PROCESS',
          'USER_READ',
        ],
      },
    });

    vi.mocked(publicApi.fetchPublicFaculties).mockResolvedValue({
      ...EMPTY_PAGE,
      totalElements: 2,
    });
    vi.mocked(publicApi.fetchPublicCourses).mockResolvedValue({
      ...EMPTY_PAGE,
      totalElements: 6,
    });
    vi.mocked(publicApi.fetchPublicOfferings).mockResolvedValue({
      content: [
        {
          id: 'off-1',
          courseId: 'c-1',
          courseCode: 'CS101',
          courseTitle: 'Algorithms',
          semesterId: 'sem-1',
          semesterName: 'Fall 2026',
          sectionCode: 'A',
          capacity: 50,
          professorIds: [],
          archivedAt: null,
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(adminApi.fetchAdminEnrollmentWindows).mockResolvedValue({
      content: [
        {
          id: 'win-1',
          semesterId: 'sem-1',
          opensAt: '2026-12-01T08:00:00Z',
          closesAt: '2026-12-15T20:00:00Z',
          maxCreditsPerStudent: 24,
          cancelledAt: null,
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(adminApi.fetchAdminSessions).mockResolvedValue({
      content: [
        {
          id: 'sess-1',
          offeringId: 'off-1',
          resourceId: 'res-1',
          professorId: 'p-1',
          courseCode: 'CS101',
          courseTitle: 'Algorithms',
          sectionCode: 'A',
          title: 'Sorting & Graphs',
          startsAt: '2026-12-03T09:00:00Z',
          endsAt: '2026-12-03T10:30:00Z',
          resourceCode: 'HALL-1',
          resourceName: 'Main Hall',
          resourceLocation: 'Building A',
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(adminApi.fetchCampusResources).mockResolvedValue({
      content: [
        {
          id: 'res-1',
          code: 'HALL-1',
          name: 'Main Hall',
          kind: 'ROOM',
          location: 'Building A',
          capacity: 120,
          status: 'AVAILABLE',
          description: null,
          archivedAt: null,
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(adminApi.fetchAdminPendingReservations).mockResolvedValue({
      content: [
        {
          id: 'r-1',
          resourceId: 'res-1',
          resourceCode: 'HALL-1',
          resourceName: 'Main Hall',
          requesterId: 's-1',
          purpose: 'Student Robotics Talk',
          startsAt: '2026-12-05T14:00:00Z',
          endsAt: '2026-12-05T16:00:00Z',
          status: 'PENDING',
          reviewedBy: null,
          reviewNote: null,
          createdAt: '2026-12-01T10:00:00Z',
          updatedAt: '2026-12-01T10:00:00Z',
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(adminApi.fetchAdminComplaints).mockResolvedValue({
      content: [
        {
          id: 'cmp-1',
          ticketCode: 'US-2026-99887766',
          ownerId: 's-1',
          category: 'TECHNICAL',
          title: 'Lab Wi-Fi drop',
          description: 'Packet loss in Lab B',
          status: 'OPEN',
          assigneeId: null,
          createdAt: '2026-12-01T10:00:00Z',
          updatedAt: '2026-12-01T10:00:00Z',
          resolvedAt: null,
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(adminApi.fetchAdminUsers).mockResolvedValue({
      content: [
        {
          id: 's-1',
          email: 'student@gmail.com',
          displayName: 'Idris Student',
          status: 'ACTIVE',
          emailVerifiedAt: '2026-12-01T08:00:00Z',
          roles: ['STUDENT'],
          permissions: [],
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });

    renderAdminOverview();

    expect(await screen.findByText('Sorting & Graphs')).toBeInTheDocument();
    expect(screen.getByText('Main Hall')).toBeInTheDocument();
    expect(screen.getByText('US-2026-99887766')).toBeInTheDocument();
    expect(screen.getByText('Idris Student')).toBeInTheDocument();
    expect(screen.getByText('Max 24 credits / student')).toBeInTheDocument();
    expect(screen.getByText(/student robotics talk/i)).toBeInTheDocument();
  });

  it('isolates section API failures with retry controls', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'admin-jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 'a-1',
        email: 'admin@unisphere.local',
        displayName: 'Campus Admin',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['ADMIN'],
        permissions: ['COMPLAINT_PROCESS'],
      },
    });

    mockAllAdminEmpty();
    vi.mocked(adminApi.fetchAdminComplaints)
      .mockRejectedValueOnce(
        new ApiClientError({
          message: 'Complaints service unavailable.',
          status: 503,
          code: 'SERVICE_UNAVAILABLE',
          requestId: 'req-adm-503',
          isNetworkError: false,
        }),
      )
      .mockResolvedValueOnce(EMPTY_PAGE);

    renderAdminOverview();

    expect(
      await screen.findByText('Complaints unavailable'),
    ).toBeInTheDocument();
    expect(screen.getByText('REQ / req-adm-503')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^retry$/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/complaint queue is empty/i),
      ).toBeInTheDocument();
    });
  });
});
