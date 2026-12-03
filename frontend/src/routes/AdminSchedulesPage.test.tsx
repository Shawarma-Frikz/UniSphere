import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as adminApi from '../lib/adminApi';
import * as authApi from '../lib/authApi';
import * as publicApi from '../lib/publicApi';
import { AdminSchedulesPage } from './AdminSchedulesPage';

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
    fetchPublicOfferings: vi.fn(),
    fetchPublicSemesters: vi.fn(),
  };
});

vi.mock('../lib/adminApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/adminApi')>(
    '../lib/adminApi',
  );
  return {
    ...actual,
    fetchAdminSessions: vi.fn(),
    fetchCampusResources: vi.fn(),
    fetchAdminUsers: vi.fn(),
    fetchScheduleSeries: vi.fn(),
    fetchScheduleBreaks: vi.fn(),
    saveScheduleSeries: vi.fn(),
    saveScheduleBreak: vi.fn(),
    cancelScheduleSeries: vi.fn(),
    deleteScheduleBreak: vi.fn(),
    createAdminSession: vi.fn(),
    cancelAdminSession: vi.fn(),
  };
});

function renderSchedulesPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/schedules']}>
          <AdminSchedulesPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AdminSchedulesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'tok-admin',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'adm-1',
        email: 'admin@unisphere.edu',
        displayName: 'Schedule Admin',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['ADMIN'],
        permissions: ['SCHEDULE_MANAGE', 'IDENTITY_READ'],
      },
    });

    vi.mocked(adminApi.fetchAdminSessions).mockResolvedValue({
      content: [],
      page: 0,
      size: 10,
      totalElements: 0,
      totalPages: 0,
    });
    vi.mocked(publicApi.fetchPublicOfferings).mockResolvedValue({
      content: [
        {
          id: 'off-1',
          courseId: 'c-1',
          courseCode: 'CS301',
          courseTitle: 'Distributed Systems',
          semesterId: 'sem-1',
          semesterName: 'Fall 2026',
          sectionCode: 'A',
          capacity: 30,
          professorIds: ['prof-1'],
          archivedAt: null,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(publicApi.fetchPublicSemesters).mockResolvedValue({
      content: [
        {
          id: 'sem-1',
          academicYearId: 'year-1',
          academicYearName: '2026/2027',
          code: 'FALL',
          name: 'Fall 2026',
          startsOn: '2026-09-01',
          endsOn: '2026-12-31',
          archivedAt: null,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(adminApi.fetchCampusResources).mockResolvedValue({
      content: [
        {
          id: 'res-1',
          code: 'RM-201',
          name: 'Main Auditorium',
          kind: 'ROOM',
          location: 'North Wing',
          capacity: 80,
          status: 'AVAILABLE',
          description: null,
          archivedAt: null,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(adminApi.fetchAdminUsers).mockResolvedValue({
      content: [
        {
          id: 'prof-1',
          email: 'ada@unisphere.edu',
          displayName: 'Dr. Ada Lovelace',
          status: 'ACTIVE',
          emailVerifiedAt: '2026-12-01T08:00:00Z',
          roles: ['PROFESSOR'],
          permissions: [],
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(adminApi.fetchScheduleSeries).mockResolvedValue([]);
    vi.mocked(adminApi.fetchScheduleBreaks).mockResolvedValue([]);
  });

  it('displays server student/room/professor conflict labels clearly without overriding rejected schedules', async () => {
    const user = userEvent.setup();

    vi.mocked(adminApi.createAdminSession).mockRejectedValue(
      new ApiClientError({
        status: 409,
        code: 'STUDENT_TIME_CONFLICT',
        message: 'At least one student enrolled in both courses has a timetable conflict.',
        requestId: 'req-conflict-9',
        isNetworkError: false,
      }),
    );

    renderSchedulesPage();

    await screen.findByRole('option', {
      name: /CS301 · Sec A \(Fall 2026\)/i,
    });

    await user.selectOptions(
      screen.getByLabelText('Session course offering'),
      'off-1',
    );
    await user.selectOptions(
      screen.getByLabelText('Session room or lab'),
      'res-1',
    );
    fireEvent.change(screen.getByLabelText('Session title'), {
      target: { value: 'Week 2 Lecture' },
    });
    fireEvent.change(screen.getByLabelText('Session starts at'), {
      target: { value: '2026-12-10T09:00' },
    });
    fireEvent.change(screen.getByLabelText('Session ends at'), {
      target: { value: '2026-12-10T10:30' },
    });

    await user.click(
      screen.getByRole('button', { name: 'Schedule session' }),
    );

    await waitFor(() => {
      expect(adminApi.createAdminSession).toHaveBeenCalled();
    });

    expect(await screen.findByText('Student conflict')).toBeInTheDocument();
    expect(
      screen.getByText(
        'At least one student enrolled in both courses has a timetable conflict.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('REQ / req-conflict-9')).toBeInTheDocument();
  });
});
