import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import * as studentApi from '../lib/studentApi';
import { MyEnrollmentsPage } from './MyEnrollmentsPage';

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

function renderMyEnrollmentsPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/enrollments']}>
          <MyEnrollmentsPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('MyEnrollmentsPage', () => {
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

  it('renders current and historical enrollments for the signed-in student with pagination', async () => {
    const user = userEvent.setup();

    vi.mocked(studentApi.fetchMyEnrollments)
      .mockResolvedValueOnce({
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
            enrolledAt: '2026-09-02T10:00:00Z',
          },
          {
            id: 'enr-0',
            offeringId: 'off-0',
            courseId: 'c-0',
            semesterId: 'sem-spring',
            courseCode: 'CS101',
            courseTitle: 'Intro to Programming',
            sectionCode: 'B',
            semesterName: 'Spring 2026',
            credits: 3,
            status: 'COMPLETED',
            enrolledAt: '2026-01-15T10:00:00Z',
          },
        ],
        page: 0,
        size: 10,
        totalElements: 12,
        totalPages: 2,
      })
      .mockResolvedValueOnce({
        content: [],
        page: 1,
        size: 10,
        totalElements: 12,
        totalPages: 2,
      });

    renderMyEnrollmentsPage();

    expect(await screen.findByText('Data Structures')).toBeInTheDocument();
    expect(screen.getByText('Intro to Programming')).toBeInTheDocument();
    expect(screen.getByText('ENROLLED')).toBeInTheDocument();
    expect(screen.getByText('COMPLETED')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Next/i }));

    await waitFor(() => {
      expect(studentApi.fetchMyEnrollments).toHaveBeenLastCalledWith(
        1,
        10,
        expect.any(AbortSignal),
      );
    });
  });
});
