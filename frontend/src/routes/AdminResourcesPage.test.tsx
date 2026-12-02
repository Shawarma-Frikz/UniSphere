import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as adminApi from '../lib/adminApi';
import * as authApi from '../lib/authApi';
import { AdminResourcesPage } from './AdminResourcesPage';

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

vi.mock('../lib/adminApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/adminApi')>(
    '../lib/adminApi',
  );
  return {
    ...actual,
    fetchCampusResources: vi.fn(),
    createCampusResource: vi.fn(),
    updateCampusResource: vi.fn(),
    archiveCampusResource: vi.fn(),
  };
});

function renderResourcesPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/resources']}>
          <AdminResourcesPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AdminResourcesPage', () => {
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
        displayName: 'Facilities Admin',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['ADMIN'],
        permissions: ['RESOURCE_MANAGE'],
      },
    });
  });

  it('filters resources, creates a resource, and displays reservation conflict errors on archive', async () => {
    const user = userEvent.setup();

    vi.mocked(adminApi.fetchCampusResources).mockResolvedValue({
      content: [
        {
          id: 'res-1',
          code: 'LAB-101',
          name: 'Robotics Lab',
          kind: 'LAB',
          location: 'North Wing',
          capacity: 20,
          status: 'AVAILABLE',
          description: null,
          archivedAt: null,
        },
      ],
      page: 0,
      size: 8,
      totalElements: 1,
      totalPages: 1,
    });

    vi.mocked(adminApi.createCampusResource).mockResolvedValue({
      id: 'res-2',
      code: 'RM-202',
      name: 'Seminar Room',
      kind: 'ROOM',
      location: null,
      capacity: 30,
      status: 'AVAILABLE',
      description: null,
      archivedAt: null,
    });

    vi.mocked(adminApi.archiveCampusResource).mockRejectedValue(
      new ApiClientError({
        status: 409,
        code: 'RESOURCE_IN_USE',
        message: 'A resource with future sessions or active reservations cannot be archived.',
        isNetworkError: false,
      }),
    );

    renderResourcesPage();

    expect(await screen.findByText('Robotics Lab')).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText('Filter resources by kind'),
      'LAB',
    );
    await waitFor(() => {
      expect(adminApi.fetchCampusResources).toHaveBeenCalledWith(
        0,
        8,
        expect.any(AbortSignal),
        'LAB',
        '',
      );
    });

    fireEvent.change(screen.getByLabelText('Resource code'), {
      target: { value: 'RM-202' },
    });
    fireEvent.change(screen.getByLabelText('Resource name'), {
      target: { value: 'Seminar Room' },
    });
    await user.click(screen.getByRole('button', { name: 'Create resource' }));

    await waitFor(() => {
      expect(adminApi.createCampusResource).toHaveBeenCalledWith({
        code: 'RM-202',
        name: 'Seminar Room',
        kind: 'ROOM',
        location: null,
        capacity: 30,
        status: 'AVAILABLE',
        description: null,
      });
    });

    await user.click(screen.getByRole('button', { name: 'Archive' }));
    await user.click(screen.getByRole('button', { name: 'Confirm archive' }));

    expect(
      await screen.findByText(
        'A resource with future sessions or active reservations cannot be archived.',
      ),
    ).toBeInTheDocument();
  });
});
