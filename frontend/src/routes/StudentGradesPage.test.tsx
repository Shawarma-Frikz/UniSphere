import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import * as studentApi from '../lib/studentApi';
import { StudentGradesPage } from './StudentGradesPage';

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
    fetchMyEnrollments: vi.fn(),
  };
});

function renderGradesPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/student/grades']}>
          <StudentGradesPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('StudentGradesPage', () => {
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

  it('groups enrolled courses by term and reports the missing grade-read API without fabricating grades', async () => {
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
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });

    renderGradesPage();

    expect(
      await screen.findByText('Grade-read API dependency missing'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Fall 2026')).toBeInTheDocument();
    expect(screen.getByText('Data Structures')).toBeInTheDocument();
    expect(screen.getByText('Grade unavailable (API missing)')).toBeInTheDocument();
  });
});
