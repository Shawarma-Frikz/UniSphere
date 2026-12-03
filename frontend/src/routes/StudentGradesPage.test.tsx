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
    fetchMyGrades: vi.fn(),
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

  it('renders published course grades, assessment breakdown, and pending courses without fabricating scores', async () => {
    vi.mocked(studentApi.fetchMyGrades).mockResolvedValue({
      totalEnrolledCredits: 7,
      totalGradedCredits: 4,
      totalEarnedCredits: 4,
      cumulativeAverage: 15.2,
      terms: [
        {
          semesterId: 'sem-fall',
          semesterName: 'Fall 2026',
          totalCredits: 7,
          gradedCredits: 4,
          earnedCredits: 4,
          termAverage: 15.2,
          courses: [
            {
              enrollmentId: 'enr-1',
              offeringId: 'off-1',
              courseCode: 'CS201',
              courseTitle: 'Data Structures',
              sectionCode: 'A',
              semesterId: 'sem-fall',
              semesterName: 'Fall 2026',
              credits: 4,
              enrollmentStatus: 'ENROLLED',
              gradeStatus: 'PUBLISHED',
              finalScore: 15.2,
              passed: true,
              note: 'Strong final exam',
              publishedAt: '2026-12-02T10:00:00Z',
              assessments: [
                {
                  assessmentId: 'a-1',
                  title: 'Midterm',
                  weightPercent: 40,
                  score: 14,
                },
                {
                  assessmentId: 'a-2',
                  title: 'Final Exam',
                  weightPercent: 60,
                  score: 16,
                },
              ],
            },
            {
              enrollmentId: 'enr-2',
              offeringId: 'off-2',
              courseCode: 'CS202',
              courseTitle: 'Algorithms',
              sectionCode: 'B',
              semesterId: 'sem-fall',
              semesterName: 'Fall 2026',
              credits: 3,
              enrollmentStatus: 'ENROLLED',
              gradeStatus: 'PENDING',
              finalScore: null,
              passed: null,
              note: null,
              publishedAt: null,
              assessments: [],
            },
          ],
        },
      ],
    });

    renderGradesPage();

    expect(await screen.findByText(/CS201 · Data Structures/)).toBeInTheDocument();
    expect(screen.getAllByText(/15\.20 \/ 20/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Passed/)).toBeInTheDocument();
    expect(screen.getByText(/Midterm \(40%\):/)).toBeInTheDocument();
    expect(screen.getByText(/Strong final exam/)).toBeInTheDocument();
    expect(screen.getByText(/CS202 · Algorithms/)).toBeInTheDocument();
    expect(screen.getByText(/Pending publication/)).toBeInTheDocument();
  });
});
