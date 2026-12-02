import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import * as professorApi from '../lib/professorApi';
import { ProfessorCoursesPage } from './ProfessorCoursesPage';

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
  };
});

function renderCoursesPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/professor/courses']}>
          <ProfessorCoursesPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('ProfessorCoursesPage', () => {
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

  it('shows only offerings assigned to the signed-in professor with next teaching task and roster link', async () => {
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
          capacity: 35,
          professorIds: ['prof-1'],
          archivedAt: null,
        },
        {
          id: 'off-other',
          courseId: 'c-2',
          courseCode: 'CS401',
          courseTitle: 'Compiler Design',
          semesterId: 'sem-1',
          semesterName: 'Fall 2026',
          sectionCode: 'B',
          capacity: 30,
          professorIds: ['prof-999'],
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

    renderCoursesPage();

    expect(await screen.findByText('Distributed Systems')).toBeInTheDocument();
    expect(screen.queryByText('Compiler Design')).not.toBeInTheDocument();
    expect(screen.getByText(/Consensus Lecture/i)).toBeInTheDocument();

    const rosterLink = screen.getByRole('link', { name: /View roster/i });
    expect(rosterLink).toHaveAttribute('href', '/professor/roster?sessionId=sess-1');
  });

  it('renders a clear empty state when no courses are assigned', async () => {
    vi.mocked(professorApi.fetchPublicOfferingsBatch).mockResolvedValue({
      content: [],
      page: 0,
      size: 100,
      totalElements: 0,
      totalPages: 0,
    });
    vi.mocked(professorApi.fetchProfessorTimetable).mockResolvedValue({
      content: [],
      page: 0,
      size: 100,
      totalElements: 0,
      totalPages: 0,
    });

    renderCoursesPage();

    expect(
      await screen.findByText(
        /No courses are currently assigned to your account/i,
      ),
    ).toBeInTheDocument();
  });
});
