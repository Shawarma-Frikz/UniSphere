import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as authApi from '../lib/authApi';
import * as professorApi from '../lib/professorApi';
import * as studentApi from '../lib/studentApi';
import { ProfessorOverviewPage } from './ProfessorOverviewPage';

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

vi.mock('../lib/professorApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/professorApi')>(
    '../lib/professorApi',
  );
  return {
    ...actual,
    fetchPublicOfferingsBatch: vi.fn(),
    fetchProfessorTimetable: vi.fn(),
    fetchProfessorReservations: vi.fn(),
    fetchProfessorNotifications: vi.fn(),
    fetchProfessorUnreadCount: vi.fn(),
    fetchProfessorAnnouncements: vi.fn(),
  };
});

vi.mock('../lib/studentApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/studentApi')>(
    '../lib/studentApi',
  );
  return {
    ...actual,
    markNotificationRead: vi.fn(),
  };
});

const EMPTY_PAGE = {
  content: [],
  page: 0,
  size: 10,
  totalElements: 0,
  totalPages: 0,
};

function mockProfessorEndpointsEmpty() {
  vi.mocked(professorApi.fetchPublicOfferingsBatch).mockResolvedValue({
    ...EMPTY_PAGE,
    size: 100,
  });
  vi.mocked(professorApi.fetchProfessorTimetable).mockResolvedValue(EMPTY_PAGE);
  vi.mocked(professorApi.fetchProfessorReservations).mockResolvedValue({
    ...EMPTY_PAGE,
    size: 5,
  });
  vi.mocked(professorApi.fetchProfessorNotifications).mockResolvedValue({
    ...EMPTY_PAGE,
    size: 5,
  });
  vi.mocked(professorApi.fetchProfessorUnreadCount).mockResolvedValue({ count: 0 });
  vi.mocked(professorApi.fetchProfessorAnnouncements).mockResolvedValue({
    ...EMPTY_PAGE,
    size: 4,
  });
}

function renderProfessorOverview() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/professor']}>
          <ProfessorOverviewPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('ProfessorOverviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('prompts unauthenticated visitors to sign in without calling professor endpoints', () => {
    renderProfessorOverview();

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /sign in to view your professor overview/i,
      }),
    ).toBeInTheDocument();
    expect(professorApi.fetchProfessorTimetable).not.toHaveBeenCalled();
  });

  it('shows forbidden view when signed-in user lacks PROFESSOR role', async () => {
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

    renderProfessorOverview();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /professor role required/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Access denied')).toBeInTheDocument();
    expect(professorApi.fetchProfessorTimetable).not.toHaveBeenCalled();
  });

  it('renders only assigned courses, scheduled sessions, attendance tasks, and notifications', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'prof-jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 'prof-1',
        email: 'ada@unisphere.local',
        displayName: 'Prof. Ada Lovelace',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['PROFESSOR'],
        permissions: [],
      },
    });

    vi.mocked(professorApi.fetchPublicOfferingsBatch).mockResolvedValue({
      content: [
        {
          id: 'off-1',
          courseId: 'c-1',
          courseCode: 'CS301',
          courseTitle: 'Distributed Systems',
          semesterId: 'sem-1',
          semesterName: 'Fall 2026',
          sectionCode: 'A',
          capacity: 40,
          professorIds: ['prof-1'],
          archivedAt: null,
        },
        {
          id: 'off-2',
          courseId: 'c-2',
          courseCode: 'MATH999',
          courseTitle: 'Unassigned Topology',
          semesterId: 'sem-1',
          semesterName: 'Fall 2026',
          sectionCode: 'Z',
          capacity: 20,
          professorIds: ['other-prof'],
          archivedAt: null,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 2,
      totalPages: 1,
    });
    vi.mocked(professorApi.fetchProfessorTimetable).mockResolvedValue({
      content: [
        {
          id: 'sess-1',
          offeringId: 'off-1',
          resourceId: 'res-1',
          professorId: 'prof-1',
          courseCode: 'CS301',
          courseTitle: 'Distributed Systems',
          sectionCode: 'A',
          title: 'Consensus & Raft',
          startsAt: '2026-12-03T10:00:00Z',
          endsAt: '2026-12-03T11:30:00Z',
          resourceCode: 'LAB-204',
          resourceName: 'Systems Lab',
          resourceLocation: 'North Wing',
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(professorApi.fetchProfessorReservations).mockResolvedValue({
      ...EMPTY_PAGE,
      size: 5,
    });
    vi.mocked(professorApi.fetchProfessorNotifications).mockResolvedValue({
      content: [
        {
          id: 'n-1',
          category: 'SCHEDULE',
          title: 'Session room confirmed',
          message: 'Systems Lab booked for CS301.',
          entityType: 'CLASS_SESSION',
          entityId: 'sess-1',
          createdAt: '2026-12-02T09:00:00Z',
          readAt: null,
        },
      ],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(professorApi.fetchProfessorUnreadCount).mockResolvedValue({ count: 1 });
    vi.mocked(professorApi.fetchProfessorAnnouncements).mockResolvedValue({
      ...EMPTY_PAGE,
      size: 4,
    });
    vi.mocked(studentApi.markNotificationRead).mockResolvedValue();

    renderProfessorOverview();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /welcome, prof\. ada lovelace/i,
      }),
    ).toBeInTheDocument();

    expect(
      (await screen.findAllByText('Distributed Systems')).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Unassigned Topology')).not.toBeInTheDocument();
    expect(screen.getAllByText('Consensus & Raft').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Roster & attendance')).toBeInTheDocument();
    expect(screen.getByText('Session room confirmed')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /mark read/i }));
    await waitFor(() => {
      expect(studentApi.markNotificationRead).toHaveBeenCalledWith('n-1');
    });
  });

  it('handles an empty teaching schedule and no assigned courses clearly', async () => {
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'prof-jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 'prof-1',
        email: 'ada@unisphere.local',
        displayName: 'Prof. Ada Lovelace',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['PROFESSOR'],
        permissions: [],
      },
    });
    mockProfessorEndpointsEmpty();

    renderProfessorOverview();

    expect(
      await screen.findByText(/your teaching schedule is empty/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/no courses assigned to you yet/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/no attendance tasks pending/i),
    ).toBeInTheDocument();
  });

  it('isolates teaching schedule API errors with retry support', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'prof-jwt',
      tokenType: 'Bearer',
      expiresIn: 600,
      user: {
        id: 'prof-1',
        email: 'ada@unisphere.local',
        displayName: 'Prof. Ada Lovelace',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['PROFESSOR'],
        permissions: [],
      },
    });
    mockProfessorEndpointsEmpty();
    vi.mocked(professorApi.fetchProfessorTimetable)
      .mockRejectedValueOnce(
        new ApiClientError({
          message: 'Timetable endpoint failed.',
          status: 503,
          code: 'SERVICE_UNAVAILABLE',
          requestId: 'req-prof-503',
          isNetworkError: false,
        }),
      )
      .mockResolvedValueOnce(EMPTY_PAGE);

    renderProfessorOverview();

    expect(
      await screen.findByText('Teaching schedule unavailable'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('REQ / req-prof-503').length).toBeGreaterThanOrEqual(1);

    const retryButtons = screen.getAllByRole('button', { name: /^retry$/i });
    await user.click(retryButtons[0]);

    await waitFor(() => {
      expect(
        screen.getByText(/your teaching schedule is empty/i),
      ).toBeInTheDocument();
    });
  });
});
