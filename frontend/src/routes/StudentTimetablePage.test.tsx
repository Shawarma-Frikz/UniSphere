import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import * as studentApi from '../lib/studentApi';
import { StudentTimetablePage } from './StudentTimetablePage';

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
    fetchMyTimetable: vi.fn(),
  };
});

function renderTimetablePage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/student/timetable']}>
          <StudentTimetablePage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('StudentTimetablePage', () => {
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

  it('renders day-grouped schedule view and switches to accessible table list view', async () => {
    const user = userEvent.setup();

    vi.mocked(studentApi.fetchMyTimetable).mockResolvedValue({
      content: [
        {
          id: 'sess-1',
          offeringId: 'off-1',
          resourceId: 'res-1',
          professorId: 'prof-111',
          courseCode: 'CS201',
          courseTitle: 'Data Structures',
          sectionCode: 'A',
          title: 'Lecture 1',
          startsAt: '2026-12-03T09:00:00Z',
          endsAt: '2026-12-03T10:30:00Z',
          resourceCode: 'B102',
          resourceName: 'Main Hall',
          resourceLocation: 'North Wing',
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });

    renderTimetablePage();

    expect(
      await screen.findByText(/Data Structures — Lecture 1/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/B102 · Main Hall \(North Wing\)/i)).toBeInTheDocument();
    expect(screen.getByText('Instructor ID: prof-111')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Accessible list' }));

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Room' })).toBeInTheDocument();
    expect(screen.getByText('prof-111')).toBeInTheDocument();
  });

  it('renders a clear empty state when no sessions are scheduled', async () => {
    vi.mocked(studentApi.fetchMyTimetable).mockResolvedValue({
      content: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
    });

    renderTimetablePage();

    expect(
      await screen.findByText(
        /No class sessions are scheduled on your timetable yet/i,
      ),
    ).toBeInTheDocument();
  });
});
