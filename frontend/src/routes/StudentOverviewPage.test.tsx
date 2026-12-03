import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as authApi from '../lib/authApi';
import * as studentApi from '../lib/studentApi';
import { StudentOverviewPage } from './StudentOverviewPage';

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

vi.mock('../lib/studentApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/studentApi')>(
    '../lib/studentApi',
  );
  return {
    ...actual,
    fetchEligibleOfferings: vi.fn(),
    fetchMyEnrollments: vi.fn(),
    fetchMyTimetable: vi.fn(),
    fetchMyAttendance: vi.fn(),
    fetchMyReservations: vi.fn(),
    fetchMyComplaints: vi.fn(),
    fetchMyNotifications: vi.fn(),
    fetchUnreadNotificationCount: vi.fn(),
    fetchAnnouncements: vi.fn(),
    markNotificationRead: vi.fn(),
  };
});

const EMPTY_PAGE = {
  content: [],
  page: 0,
  size: 5,
  totalElements: 0,
  totalPages: 0,
};

function mockAllStudentEndpointsEmpty() {
  vi.mocked(studentApi.fetchEligibleOfferings).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(studentApi.fetchMyEnrollments).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(studentApi.fetchMyTimetable).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(studentApi.fetchMyAttendance).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(studentApi.fetchMyReservations).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(studentApi.fetchMyComplaints).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(studentApi.fetchMyNotifications).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(studentApi.fetchUnreadNotificationCount).mockResolvedValue({ count: 0 });
  vi.mocked(studentApi.fetchAnnouncements).mockResolvedValue({ ...EMPTY_PAGE, size: 4 });
}

function renderStudentOverview() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/student']}>
          <StudentOverviewPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('StudentOverviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('prompts unauthenticated visitors to sign in without calling student endpoints', () => {
    renderStudentOverview();

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /sign in to view your student overview/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /sign in to unisphere/i }),
    ).toHaveAttribute('href', '/login');
    expect(studentApi.fetchMyEnrollments).not.toHaveBeenCalled();
  });

  it('shows forbidden view when signed-in user lacks STUDENT role', async () => {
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

    renderStudentOverview();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /student role required/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Access denied')).toBeInTheDocument();
    expect(studentApi.fetchMyEnrollments).not.toHaveBeenCalled();
  });

  it('renders live student data across sections and marks unread notifications read', async () => {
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

    vi.mocked(studentApi.fetchEligibleOfferings).mockResolvedValue({
      content: [
        {
          id: 'o-2',
          courseId: 'c-2',
          courseCode: 'CS202',
          courseTitle: 'Operating Systems',
          credits: 4,
          semesterId: 'sem-1',
          semesterName: 'Fall 2026',
          sectionCode: 'A',
          capacity: 30,
          seatsTaken: 14,
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(studentApi.fetchMyEnrollments).mockResolvedValue({
      content: [
        {
          id: 'e-1',
          offeringId: 'o-1',
          courseId: 'c-1',
          semesterId: 'sem-1',
          courseCode: 'CS101',
          courseTitle: 'Algorithms',
          sectionCode: 'B',
          semesterName: 'Fall 2026',
          credits: 3,
          status: 'ENROLLED',
          enrolledAt: '2026-12-01T09:00:00Z',
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(studentApi.fetchMyTimetable).mockResolvedValue({
      content: [
        {
          id: 'sess-1',
          offeringId: 'o-1',
          resourceId: 'res-1',
          professorId: 'p-1',
          courseCode: 'CS101',
          courseTitle: 'Algorithms',
          sectionCode: 'B',
          title: 'Lecture 01',
          startsAt: '2026-12-03T09:00:00Z',
          endsAt: '2026-12-03T10:30:00Z',
          resourceCode: 'ROOM-101',
          resourceName: 'Main Amphitheatre',
          resourceLocation: 'Building A',
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(studentApi.fetchMyAttendance).mockResolvedValue({
      content: [
        {
          id: 'att-1',
          sessionId: 'sess-1',
          studentId: 's-1',
          studentName: null,
          status: 'PRESENT',
          note: null,
          recordedAt: '2026-12-01T10:00:00Z',
          courseCode: 'CS101',
          courseTitle: 'Algorithms',
          sectionCode: 'B',
          startsAt: '2026-12-01T09:00:00Z',
          endsAt: '2026-12-01T10:30:00Z',
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(studentApi.fetchMyReservations).mockResolvedValue({
      content: [
        {
          id: 'r-1',
          resourceId: 'res-2',
          resourceCode: 'LAB-3',
          resourceName: 'Systems Lab',
          requesterId: 's-1',
          purpose: 'Project work',
          startsAt: '2026-12-04T14:00:00Z',
          endsAt: '2026-12-04T16:00:00Z',
          status: 'PENDING',
          reviewedBy: null,
          reviewNote: null,
          createdAt: '2026-12-01T12:00:00Z',
          updatedAt: '2026-12-01T12:00:00Z',
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(studentApi.fetchMyComplaints).mockResolvedValue({
      content: [
        {
          id: 'cmp-1',
          ticketCode: 'US-2026-ABC12345',
          ownerId: 's-1',
          category: 'FACILITIES',
          title: 'Projector flickering',
          description: 'Room 101 projector',
          status: 'OPEN',
          assigneeId: null,
          createdAt: '2026-12-01T11:00:00Z',
          updatedAt: '2026-12-01T11:00:00Z',
          resolvedAt: null,
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(studentApi.fetchMyNotifications).mockResolvedValue({
      content: [
        {
          id: 'notif-1',
          category: 'ENROLLMENT',
          title: 'Enrollment confirmed',
          message: 'You are enrolled in CS101.',
          entityType: 'ENROLLMENT',
          entityId: 'e-1',
          createdAt: '2026-12-01T09:00:00Z',
          readAt: null,
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(studentApi.fetchUnreadNotificationCount).mockResolvedValue({ count: 1 });
    vi.mocked(studentApi.fetchAnnouncements).mockResolvedValue({
      content: [
        {
          id: 'ann-1',
          title: 'Winter Library Hours',
          body: 'Extended study hours start Monday.',
          audienceRoles: ['STUDENT'],
          publisherId: 'a-1',
          publishedAt: '2026-12-01T08:00:00Z',
          offeringId: null,
        },
      ],
      page: 0,
      size: 4,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(studentApi.markNotificationRead).mockResolvedValue();

    renderStudentOverview();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /welcome, idris student/i,
      }),
    ).toBeInTheDocument();

    expect(await screen.findByText('Operating Systems')).toBeInTheDocument();
    expect(screen.getByText('14/30')).toBeInTheDocument();
    expect(screen.getByText('Lecture 01')).toBeInTheDocument();
    expect(screen.getByText('PRESENT')).toBeInTheDocument();
    expect(screen.getByText('US-2026-ABC12345')).toBeInTheDocument();
    expect(screen.getByText('Systems Lab')).toBeInTheDocument();
    expect(screen.getByText('Winter Library Hours')).toBeInTheDocument();
    expect(screen.getByText('Enrollment confirmed')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /mark read/i }));
    await waitFor(() => {
      expect(studentApi.markNotificationRead).toHaveBeenCalledWith('notif-1');
    });
  });

  it('renders helpful empty states when the student has no records yet', async () => {
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'student-jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 's-1',
        email: 'new@gmail.com',
        displayName: 'New Student',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-02T08:00:00Z',
        roles: ['STUDENT'],
        permissions: [],
      },
    });
    mockAllStudentEndpointsEmpty();

    renderStudentOverview();

    expect(
      await screen.findByText(/no class sessions scheduled yet/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/no eligible offerings available right now/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/no course enrollments yet/i)).toBeInTheDocument();
    expect(screen.getByText(/no attendance records yet/i)).toBeInTheDocument();
    expect(screen.getByText(/no notifications yet/i)).toBeInTheDocument();
    expect(screen.getByText(/no complaints submitted/i)).toBeInTheDocument();
    expect(screen.getByText(/no resource reservations/i)).toBeInTheDocument();
  });

  it('isolates section API failures with retry controls while keeping other sections usable', async () => {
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

    mockAllStudentEndpointsEmpty();
    vi.mocked(studentApi.fetchMyTimetable)
      .mockRejectedValueOnce(
        new ApiClientError({
          message: 'Timetable service temporarily unreachable.',
          status: 503,
          code: 'SERVICE_UNAVAILABLE',
          requestId: 'req-tt-503',
          isNetworkError: false,
        }),
      )
      .mockResolvedValueOnce(EMPTY_PAGE);

    renderStudentOverview();

    expect(
      await screen.findByText('Timetable unavailable'),
    ).toBeInTheDocument();
    expect(screen.getByText('REQ / req-tt-503')).toBeInTheDocument();
    expect(screen.getByText(/no course enrollments yet/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^retry$/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/no class sessions scheduled yet/i),
      ).toBeInTheDocument();
    });
  });
});
