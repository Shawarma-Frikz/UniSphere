import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import * as studentApi from '../lib/studentApi';
import { StudentAttendancePage } from './StudentAttendancePage';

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
    fetchMyAttendance: vi.fn(),
    fetchMyEnrollments: vi.fn(),
  };
});

function renderAttendancePage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/student/attendance']}>
          <StudentAttendancePage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('StudentAttendancePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'tok-student',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'stu-1',
        email: 'student@unisphere.edu',
        displayName: 'Student User',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['STUDENT'],
        permissions: [],
      },
    });
  });

  it('shows textual summary, table view, and filters by course and term', async () => {
    const user = userEvent.setup();

    vi.mocked(studentApi.fetchMyEnrollments).mockResolvedValue({
      content: [
        {
          id: 'enr-1',
          offeringId: 'off-1',
          courseId: 'c-1',
          semesterId: 'sem-fall',
          courseCode: 'CS201',
          courseTitle: 'Data Structures',
          sectionCode: 'A',
          semesterName: 'Fall 2026',
          credits: 4,
          status: 'ENROLLED',
          enrolledAt: '2026-09-01T10:00:00Z',
        },
        {
          id: 'enr-2',
          offeringId: 'off-2',
          courseId: 'c-2',
          semesterId: 'sem-spring',
          courseCode: 'CS101',
          courseTitle: 'Intro to Programming',
          sectionCode: 'B',
          semesterName: 'Spring 2026',
          credits: 3,
          status: 'COMPLETED',
          enrolledAt: '2026-01-10T10:00:00Z',
        },
      ],
      page: 0,
      size: 100,
      totalElements: 2,
      totalPages: 1,
    });

    vi.mocked(studentApi.fetchMyAttendance).mockResolvedValue({
      content: [
        {
          id: 'att-1',
          sessionId: 's-1',
          studentId: 'stu-1',
          studentName: 'Student User',
          status: 'PRESENT',
          note: null,
          recordedAt: '2026-12-01T10:35:00Z',
          courseCode: 'CS201',
          courseTitle: 'Data Structures',
          sectionCode: 'A',
          startsAt: '2026-12-01T09:00:00Z',
          endsAt: '2026-12-01T10:30:00Z',
        },
        {
          id: 'att-2',
          sessionId: 's-2',
          studentId: 'stu-1',
          studentName: 'Student User',
          status: 'LATE',
          note: 'Arrived 10 min after start',
          recordedAt: '2026-02-01T10:35:00Z',
          courseCode: 'CS101',
          courseTitle: 'Intro to Programming',
          sectionCode: 'B',
          startsAt: '2026-02-01T09:00:00Z',
          endsAt: '2026-02-01T10:30:00Z',
        },
      ],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    });

    renderAttendancePage();

    expect(
      await screen.findByText(
        /Across 2 matching session records: 1 Present, 1 Late, 0 Excused, and 0 Absent\./i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(
      screen.getByText('Arrived 10 min after start'),
    ).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText('Filter attendance by term'),
      'Fall 2026',
    );

    expect(
      screen.getByText(
        /Across 1 matching session record: 1 Present, 0 Late, 0 Excused, and 0 Absent\./i,
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Card list' }));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('Data Structures')).toBeInTheDocument();
  });
});
