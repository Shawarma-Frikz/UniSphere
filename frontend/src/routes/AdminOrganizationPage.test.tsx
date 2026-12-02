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
import { AdminOrganizationPage } from './AdminOrganizationPage';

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
    fetchPublicFaculties: vi.fn(),
    fetchPublicDepartments: vi.fn(),
  };
});

vi.mock('../lib/adminApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/adminApi')>(
    '../lib/adminApi',
  );
  return {
    ...actual,
    createFaculty: vi.fn(),
    archiveFaculty: vi.fn(),
  };
});

function renderOrganizationPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/organization']}>
          <AdminOrganizationPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AdminOrganizationPage', () => {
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
        permissions: ['CATALOGUE_WRITE', 'CATALOGUE_ARCHIVE'],
      },
    });
  });

  it('filters departments by faculty, creates a faculty, confirms archive, and shows relationship conflict errors', async () => {
    const user = userEvent.setup();

    vi.mocked(publicApi.fetchPublicFaculties).mockResolvedValue({
      content: [
        {
          id: 'fac-1',
          code: 'ENG',
          name: 'Engineering',
          description: null,
          archivedAt: null,
        },
      ],
      page: 0,
      size: 8,
      totalElements: 1,
      totalPages: 1,
    });

    vi.mocked(publicApi.fetchPublicDepartments).mockResolvedValue({
      content: [
        {
          id: 'dept-1',
          facultyId: 'fac-1',
          facultyName: 'Engineering',
          code: 'CS',
          name: 'Computer Science',
          description: null,
          archivedAt: null,
        },
      ],
      page: 0,
      size: 8,
      totalElements: 1,
      totalPages: 1,
    });

    vi.mocked(adminApi.createFaculty).mockResolvedValue();
    vi.mocked(adminApi.archiveFaculty).mockRejectedValue(
      new ApiClientError({
        status: 409,
        code: 'ACTIVE_CHILD_RECORDS',
        message: 'Archive active child records before archiving this catalogue record.',
        requestId: 'req-child-1',
        isNetworkError: false,
      }),
    );

    renderOrganizationPage();

    expect(await screen.findByText('Computer Science')).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText('Filter departments by faculty'),
      'fac-1',
    );
    await waitFor(() => {
      expect(publicApi.fetchPublicDepartments).toHaveBeenCalledWith(
        0,
        8,
        'fac-1',
        '',
        expect.any(AbortSignal),
      );
    });

    fireEvent.change(screen.getByLabelText('Faculty code'), {
      target: { value: 'SCI' },
    });
    fireEvent.change(screen.getByLabelText('Faculty name'), {
      target: { value: 'Science' },
    });
    await user.click(screen.getByRole('button', { name: 'Create faculty' }));

    await waitFor(() => {
      expect(adminApi.createFaculty).toHaveBeenCalledWith({
        code: 'SCI',
        name: 'Science',
        description: null,
      });
    });

    const archiveButtons = screen.getAllByRole('button', { name: 'Archive' });
    await user.click(archiveButtons[0]);
    expect(adminApi.archiveFaculty).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Confirm archive' }));

    expect(
      await screen.findByText(
        'Archive active child records before archiving this catalogue record.',
      ),
    ).toBeInTheDocument();
  });
});
