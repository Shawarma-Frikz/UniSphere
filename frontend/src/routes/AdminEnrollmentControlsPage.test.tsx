import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as adminApi from '../lib/adminApi';
import * as authApi from '../lib/authApi';
import * as publicApi from '../lib/publicApi';
import { AdminEnrollmentControlsPage } from './AdminEnrollmentControlsPage';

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
    fetchPublicSemesters: vi.fn(),
    fetchPublicOfferings: vi.fn(),
  };
});

vi.mock('../lib/adminApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/adminApi')>(
    '../lib/adminApi',
  );
  return {
    ...actual,
    fetchAdminEnrollmentWindows: vi.fn(),
    createEnrollmentWindow: vi.fn(),
    cancelEnrollmentWindow: vi.fn(),
  };
});

function renderControlsPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/enrollment-controls']}>
          <AdminEnrollmentControlsPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AdminEnrollmentControlsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'tok-admin',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'adm-1',
        email: 'admin@unisphere.edu',
        displayName: 'Registrar Admin',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['ADMIN'],
        permissions: ['ENROLLMENT_WINDOW_MANAGE'],
      },
    });

    vi.mocked(publicApi.fetchPublicSemesters).mockResolvedValue({
      content: [
        {
          id: 'sem-1',
          academicYearId: 'ay-1',
          academicYearName: '2026-2027',
          code: 'F26',
          name: 'Fall 2026',
          startsOn: '2026-09-01',
          endsOn: '2026-12-20',
          archivedAt: null,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(publicApi.fetchPublicOfferings).mockResolvedValue({
      content: [
        {
          id: 'off-1',
          courseId: 'c-1',
          courseCode: 'CS101',
          courseTitle: 'Intro',
          semesterId: 'sem-1',
          semesterName: 'Fall 2026',
          sectionCode: 'A',
          capacity: 30,
          professorIds: [],
          archivedAt: null,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
  });

  it('displays existing windows with offering counts, creates a window, and reports conflict errors', async () => {
    const user = userEvent.setup();

    vi.mocked(adminApi.fetchAdminEnrollmentWindows).mockResolvedValue({
      content: [
        {
          id: 'win-1',
          semesterId: 'sem-1',
          opensAt: '2026-08-01T08:00:00Z',
          closesAt: '2026-12-20T23:59:00Z',
          maxCreditsPerStudent: 18,
          cancelledAt: null,
        },
      ],
      page: 0,
      size: 8,
      totalElements: 1,
      totalPages: 1,
    });

    vi.mocked(adminApi.createEnrollmentWindow).mockRejectedValue(
      new ApiClientError({
        status: 409,
        code: 'REGISTRATION_WINDOW_CONFLICT',
        message: 'The semester is missing or already has a registration window.',
        isNetworkError: false,
      }),
    );

    renderControlsPage();

    expect(
      await screen.findByText(/Fall 2026 \(F26\) · 1 active offering/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Credit limit: 18 credits per student'),
    ).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Window semester'), 'sem-1');
    fireEvent.change(screen.getByLabelText('Window opens at'), {
      target: { value: '2026-09-01T08:00' },
    });
    fireEvent.change(screen.getByLabelText('Window closes at'), {
      target: { value: '2026-09-15T18:00' },
    });
    await user.click(screen.getByRole('button', { name: 'Create window' }));

    await waitFor(() => {
      expect(adminApi.createEnrollmentWindow).toHaveBeenCalled();
    });
    expect(
      await screen.findByText(
        'The semester is missing or already has a registration window.',
      ),
    ).toBeInTheDocument();
  });
});
