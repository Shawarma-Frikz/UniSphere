import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as authApi from '../lib/authApi';
import * as publicApi from '../lib/publicApi';
import * as studentApi from '../lib/studentApi';
import { EnrollPage } from './EnrollPage';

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
    fetchPublicCourseById: vi.fn(),
    fetchPublicOfferingById: vi.fn(),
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
    enrollInOffering: vi.fn(),
  };
});

function renderEnrollPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/enroll']}>
          <EnrollPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('EnrollPage', () => {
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
    vi.mocked(studentApi.fetchMyEnrollments).mockResolvedValue({
      content: [],
      page: 0,
      size: 50,
      totalElements: 0,
      totalPages: 0,
    });
  });

  it('loads eligible offerings with remaining capacity and submits enrollment', async () => {
    const user = userEvent.setup();

    vi.mocked(studentApi.fetchEligibleOfferings).mockResolvedValue({
      content: [
        {
          id: 'off-1',
          courseId: 'c-101',
          courseCode: 'CS101',
          courseTitle: 'Intro to Programming',
          credits: 3,
          semesterId: 'sem-1',
          semesterName: 'Fall 2026',
          sectionCode: 'A',
          capacity: 30,
          seatsTaken: 12,
        },
      ],
      page: 0,
      size: 6,
      totalElements: 1,
      totalPages: 1,
    });

    vi.mocked(publicApi.fetchPublicCourseById).mockResolvedValue({
      id: 'c-101',
      departmentId: 'dept-cs',
      departmentName: 'Computer Science',
      code: 'CS101',
      title: 'Intro to Programming',
      description: null,
      credits: 3,
      prerequisiteIds: [],
      archivedAt: null,
    });

    vi.mocked(studentApi.enrollInOffering).mockResolvedValue({
      id: 'enr-1',
      offeringId: 'off-1',
      courseId: 'c-101',
      semesterId: 'sem-1',
      courseCode: 'CS101',
      courseTitle: 'Intro to Programming',
      sectionCode: 'A',
      semesterName: 'Fall 2026',
      credits: 3,
      status: 'ENROLLED',
      enrolledAt: '2026-12-02T14:00:00Z',
    });

    renderEnrollPage();

    expect(
      await screen.findByText('Open window · Fall 2026'),
    ).toBeInTheDocument();
    expect(screen.getByText(/18 of 30 seats left/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Enroll' }));

    await waitFor(() => {
      expect(studentApi.enrollInOffering).toHaveBeenCalledWith('off-1');
    });

    expect(
      await screen.findByText(/Enrolled in CS101 — Section A/i),
    ).toBeInTheDocument();
  });

  it('explains server-rejected enrollment errors using the server code and safe detail', async () => {
    const user = userEvent.setup();

    vi.mocked(studentApi.fetchEligibleOfferings).mockResolvedValue({
      content: [
        {
          id: 'off-2',
          courseId: 'c-201',
          courseCode: 'CS201',
          courseTitle: 'Algorithms',
          credits: 4,
          semesterId: 'sem-1',
          semesterName: 'Fall 2026',
          sectionCode: 'B',
          capacity: 25,
          seatsTaken: 24,
        },
      ],
      page: 0,
      size: 6,
      totalElements: 1,
      totalPages: 1,
    });

    vi.mocked(publicApi.fetchPublicCourseById).mockResolvedValue({
      id: 'c-201',
      departmentId: 'dept-cs',
      departmentName: 'Computer Science',
      code: 'CS201',
      title: 'Algorithms',
      description: null,
      credits: 4,
      prerequisiteIds: [],
      archivedAt: null,
    });

    vi.mocked(studentApi.enrollInOffering).mockRejectedValue(
      new ApiClientError({
        status: 422,
        code: 'CREDIT_LIMIT_EXCEEDED',
        message: 'This enrollment would exceed the semester credit limit.',
        requestId: 'req-limit-1',
        isNetworkError: false,
      }),
    );

    renderEnrollPage();

    await screen.findByRole('heading', { level: 3, name: 'Algorithms' });
    await user.click(screen.getByRole('button', { name: 'Enroll' }));

    expect(
      await screen.findByText('Semester credit limit exceeded'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('This enrollment would exceed the semester credit limit.'),
    ).toBeInTheDocument();
    expect(screen.getByText('REQ / req-limit-1')).toBeInTheDocument();
  });
});
