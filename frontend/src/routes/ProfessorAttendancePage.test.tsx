import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as authApi from '../lib/authApi';
import * as professorApi from '../lib/professorApi';
import { ProfessorAttendancePage } from './ProfessorAttendancePage';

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
    fetchProfessorTimetable: vi.fn(),
    fetchSessionRoster: vi.fn(),
    recordSessionAttendance: vi.fn(),
  };
});

function renderAttendancePage(initialEntry = '/professor/attendance') {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <ProfessorAttendancePage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('ProfessorAttendancePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'tok-prof',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'prof-1',
        email: 'prof@unisphere.edu',
        displayName: 'Dr. Ada Lovelace',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['PROFESSOR'],
        permissions: [],
      },
    });
  });

  it('loads the roster, updates statuses/notes, submits attendance, and shows server confirmation', async () => {
    const user = userEvent.setup();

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
          title: 'Consensus Lecture',
          startsAt: '2026-12-04T09:00:00Z',
          endsAt: '2026-12-04T10:30:00Z',
          resourceCode: 'RM-201',
          resourceName: 'Main Auditorium',
          resourceLocation: null,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });

    vi.mocked(professorApi.fetchSessionRoster).mockResolvedValue([
      { id: 'stu-1', displayName: 'Alice Turing' },
      { id: 'stu-2', displayName: 'Bob Shannon' },
    ]);

    vi.mocked(professorApi.recordSessionAttendance).mockResolvedValue();

    renderAttendancePage('/professor/attendance?sessionId=sess-1');

    expect(await screen.findByText('Alice Turing')).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText('Attendance status for Bob Shannon'),
      'LATE',
    );
    fireEvent.change(screen.getByLabelText('Attendance note for Bob Shannon'), {
      target: { value: 'Arrived 10m late' },
    });

    await user.click(screen.getByRole('button', { name: 'Submit attendance' }));

    await waitFor(() => {
      expect(professorApi.recordSessionAttendance).toHaveBeenCalledWith(
        'sess-1',
        {
          records: [
            { studentId: 'stu-1', status: 'PRESENT' },
            { studentId: 'stu-2', status: 'LATE', note: 'Arrived 10m late' },
          ],
        },
      );
    });

    expect(
      await screen.findByText(
        'Attendance confirmed by server for 2 enrolled students.',
      ),
    ).toBeInTheDocument();
  });

  it('blocks editing and displays scope error when session is outside professor assignment scope', async () => {
    vi.mocked(professorApi.fetchProfessorTimetable).mockResolvedValue({
      content: [],
      page: 0,
      size: 100,
      totalElements: 0,
      totalPages: 0,
    });

    vi.mocked(professorApi.fetchSessionRoster).mockRejectedValue(
      new ApiClientError({
        status: 403,
        code: 'PROFESSOR_NOT_ASSIGNED',
        message: 'You may view rosters only for courses assigned to you.',
        requestId: 'req-att-403',
        isNetworkError: false,
      }),
    );

    renderAttendancePage('/professor/attendance?sessionId=sess-other');

    expect(
      await screen.findByText('403 Assignment scope required'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Submit attendance' }),
    ).not.toBeInTheDocument();
  });
});
