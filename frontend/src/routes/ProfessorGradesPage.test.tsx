import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import * as professorApi from '../lib/professorApi';
import { ProfessorGradesPage } from './ProfessorGradesPage';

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
    fetchOfferingGradebook: vi.fn(),
    saveOfferingAssessments: vi.fn(),
    saveOfferingDraftGrades: vi.fn(),
    publishOfferingGrades: vi.fn(),
  };
});

function renderGradesPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/professor/grades']}>
          <ProfessorGradesPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('ProfessorGradesPage', () => {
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

  it('loads assigned offering gradebook, saves draft grades, and publishes finalized grades', async () => {
    const user = userEvent.setup();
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
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });

    const initialGradebook = {
      offeringId: 'off-1',
      courseCode: 'CS301',
      courseTitle: 'Distributed Systems',
      sectionCode: 'A',
      semesterName: 'Fall 2026',
      totalWeightPercent: 100,
      assessments: [
        {
          id: 'a-1',
          offeringId: 'off-1',
          title: 'Final Exam',
          weightPercent: 100,
          position: 0,
        },
      ],
      students: [
        {
          enrollmentId: 'enr-1',
          studentUserId: 'stu-1',
          studentDisplayName: 'Ada Student',
          enrollmentStatus: 'ENROLLED',
          gradeStatus: 'UNGRADED',
          finalScore: null,
          passed: null,
          note: null,
          publishedAt: null,
          updatedAt: null,
          scores: [
            {
              assessmentId: 'a-1',
              title: 'Final Exam',
              weightPercent: 100,
              score: null,
            },
          ],
        },
      ],
    };

    vi.mocked(professorApi.fetchOfferingGradebook).mockResolvedValue(
      initialGradebook,
    );
    vi.mocked(professorApi.saveOfferingDraftGrades).mockResolvedValue({
      ...initialGradebook,
      students: [
        {
          ...initialGradebook.students[0],
          gradeStatus: 'DRAFT',
          finalScore: 15.5,
          passed: true,
          scores: [
            {
              assessmentId: 'a-1',
              title: 'Final Exam',
              weightPercent: 100,
              score: 15.5,
            },
          ],
        },
      ],
    });
    vi.mocked(professorApi.publishOfferingGrades).mockResolvedValue({
      ...initialGradebook,
      students: [
        {
          ...initialGradebook.students[0],
          gradeStatus: 'PUBLISHED',
          finalScore: 15.5,
          passed: true,
          publishedAt: '2026-12-03T09:00:00Z',
          scores: [
            {
              assessmentId: 'a-1',
              title: 'Final Exam',
              weightPercent: 100,
              score: 15.5,
            },
          ],
        },
      ],
    });

    renderGradesPage();

    const scoreInput = await screen.findByLabelText(/ada student final exam/i);
    await user.type(scoreInput, '15.5');
    await user.click(screen.getByRole('button', { name: /save drafts/i }));

    await waitFor(() => {
      expect(professorApi.saveOfferingDraftGrades).toHaveBeenCalledWith(
        'off-1',
        {
          grades: [
            {
              enrollmentId: 'enr-1',
              scores: [{ assessmentId: 'a-1', score: 15.5 }],
              note: null,
            },
          ],
        },
      );
    });
    expect(
      await screen.findByText(/draft grades saved/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /publish grades/i }));
    await waitFor(() => {
      expect(professorApi.publishOfferingGrades).toHaveBeenCalledWith('off-1');
    });
    expect(
      await screen.findByText(/grades published to students and locked/i),
    ).toBeInTheDocument();
  });
});
