import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import * as courseCommunicationsApi from '../lib/courseCommunicationsApi';
import * as studentApi from '../lib/studentApi';
import { StudentCommunicationsPage } from './StudentCommunicationsPage';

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
    fetchAnnouncements: vi.fn(),
  };
});

vi.mock('../lib/courseCommunicationsApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/courseCommunicationsApi')>(
    '../lib/courseCommunicationsApi',
  );
  return {
    ...actual,
    fetchOfferingMaterials: vi.fn(),
    downloadCourseMaterial: vi.fn(),
  };
});

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/student/communications']}>
          <StudentCommunicationsPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('StudentCommunicationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'tok-student',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'student-1',
        email: 'student@unisphere.edu',
        displayName: 'A Student',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['STUDENT'],
        permissions: [],
      },
    });
  });

  it('shows updates and materials only for currently enrolled sections', async () => {
    vi.mocked(studentApi.fetchMyEnrollments).mockResolvedValue({
      content: [
        {
          id: 'enr-1',
          offeringId: 'off-1',
          courseId: 'course-1',
          semesterId: 'sem-1',
          courseCode: 'CS301',
          courseTitle: 'Distributed Systems',
          sectionCode: 'A',
          semesterName: 'Fall 2026',
          credits: 3,
          status: 'ENROLLED',
          enrolledAt: '2026-09-01T08:00:00Z',
        },
        {
          id: 'enr-2',
          offeringId: 'off-withdrawn',
          courseId: 'course-2',
          semesterId: 'sem-1',
          courseCode: 'CS401',
          courseTitle: 'Compiler Design',
          sectionCode: 'B',
          semesterName: 'Fall 2026',
          credits: 3,
          status: 'WITHDRAWN',
          enrolledAt: '2026-09-01T08:00:00Z',
        },
      ],
      page: 0,
      size: 100,
      totalElements: 2,
      totalPages: 1,
    });
    vi.mocked(studentApi.fetchAnnouncements).mockResolvedValue({
      content: [
        {
          id: 'announcement-1',
          title: 'Lab moved',
          body: 'Meet in lab 12.',
          audienceRoles: ['STUDENT'],
          publisherId: 'prof-1',
          publishedAt: '2026-12-02T08:00:00Z',
          offeringId: 'off-1',
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(courseCommunicationsApi.fetchOfferingMaterials).mockResolvedValue([
      {
        id: 'material-1',
        offeringId: 'off-1',
        title: 'Week 4 slides',
        description: '',
        originalFilename: 'week-4.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1200,
        uploaderId: 'prof-1',
        createdAt: '2026-12-02T08:00:00Z',
      },
    ]);

    renderPage();

    expect(await screen.findByText('Lab moved')).toBeInTheDocument();
    expect(screen.getByText('CS301 · Section A · Fall 2026')).toBeInTheDocument();
    expect(await screen.findByText('Week 4 slides')).toBeInTheDocument();
    expect(screen.queryByText('Compiler Design')).not.toBeInTheDocument();
    expect(courseCommunicationsApi.fetchOfferingMaterials).toHaveBeenCalledTimes(1);
    expect(courseCommunicationsApi.fetchOfferingMaterials).toHaveBeenCalledWith(
      'off-1',
      expect.any(AbortSignal),
    );
  });
});
