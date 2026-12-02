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
import { AdminCataloguePage } from './AdminCataloguePage';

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
    fetchPublicDepartments: vi.fn(),
    fetchPublicAcademicYears: vi.fn(),
    fetchPublicSemesters: vi.fn(),
    fetchPublicCourses: vi.fn(),
    fetchPublicOfferings: vi.fn(),
  };
});

vi.mock('../lib/adminApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/adminApi')>(
    '../lib/adminApi',
  );
  return {
    ...actual,
    fetchAdminUsers: vi.fn(),
    createCourse: vi.fn(),
    createOffering: vi.fn(),
  };
});

function renderCatalogueAdminPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/catalogue']}>
          <AdminCataloguePage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AdminCataloguePage', () => {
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
        permissions: ['CATALOGUE_WRITE', 'CATALOGUE_ARCHIVE', 'IDENTITY_READ'],
      },
    });

    vi.mocked(publicApi.fetchPublicDepartments).mockResolvedValue({
      content: [
        {
          id: 'dept-cs',
          facultyId: 'fac-1',
          facultyName: 'Engineering',
          code: 'CS',
          name: 'Computer Science',
          description: null,
          archivedAt: null,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(publicApi.fetchPublicAcademicYears).mockResolvedValue({
      content: [
        {
          id: 'ay-1',
          name: '2026-2027',
          startsOn: '2026-09-01',
          endsOn: '2027-06-30',
          archivedAt: null,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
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
    vi.mocked(publicApi.fetchPublicCourses).mockResolvedValue({
      content: [
        {
          id: 'c-101',
          departmentId: 'dept-cs',
          departmentName: 'Computer Science',
          code: 'CS101',
          title: 'Intro to Programming',
          description: null,
          credits: 3,
          prerequisiteIds: [],
          archivedAt: null,
        },
      ],
      page: 0,
      size: 8,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(publicApi.fetchPublicOfferings).mockResolvedValue({
      content: [],
      page: 0,
      size: 8,
      totalElements: 0,
      totalPages: 0,
    });
    vi.mocked(adminApi.fetchAdminUsers).mockResolvedValue({
      content: [
        {
          id: 'prof-1',
          email: 'ada@unisphere.edu',
          displayName: 'Dr. Ada Lovelace',
          status: 'ACTIVE',
          emailVerifiedAt: '2026-12-01T08:00:00Z',
          roles: ['PROFESSOR'],
          permissions: [],
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
  });

  it('creates a course with prerequisites and switches to offerings with professor assignments and conflict handling', async () => {
    const user = userEvent.setup();
    vi.mocked(adminApi.createCourse).mockResolvedValue();
    vi.mocked(adminApi.createOffering).mockRejectedValue(
      new ApiClientError({
        status: 409,
        code: 'CATALOGUE_CONFLICT',
        message: 'A matching catalogue record already exists or the change conflicts with related records.',
        isNetworkError: false,
      }),
    );

    renderCatalogueAdminPage();

    expect(
      await screen.findByText('Intro to Programming'),
    ).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText('Course department'),
      'dept-cs',
    );
    fireEvent.change(screen.getByLabelText('Course code'), {
      target: { value: 'CS201' },
    });
    fireEvent.change(screen.getByLabelText('Course title'), {
      target: { value: 'Data Structures' },
    });
    await user.click(screen.getByRole('checkbox', { name: 'CS101' }));
    await user.click(screen.getByRole('button', { name: 'Save record' }));

    await waitFor(() => {
      expect(adminApi.createCourse).toHaveBeenCalledWith({
        departmentId: 'dept-cs',
        code: 'CS201',
        title: 'Data Structures',
        description: null,
        credits: 3,
        prerequisiteIds: ['c-101'],
      });
    });

    await user.click(screen.getByRole('tab', { name: 'Offerings' }));

    await user.selectOptions(screen.getByLabelText('Offering course'), 'c-101');
    await user.selectOptions(
      screen.getByLabelText('Offering semester'),
      'sem-1',
    );
    fireEvent.change(screen.getByLabelText('Offering section'), {
      target: { value: 'A' },
    });
    await user.click(
      screen.getByRole('checkbox', { name: 'Dr. Ada Lovelace' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save record' }));

    expect(
      await screen.findByText(
        /A matching catalogue record already exists or the change conflicts/i,
      ),
    ).toBeInTheDocument();
  });
});
