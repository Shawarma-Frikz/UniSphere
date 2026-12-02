import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import * as studentApi from '../lib/studentApi';
import { StudentReservationsPage } from './StudentReservationsPage';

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
    fetchCampusResources: vi.fn(),
    fetchMyReservations: vi.fn(),
    createReservation: vi.fn(),
    cancelReservation: vi.fn(),
  };
});

function renderReservationsPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/student/reservations']}>
          <StudentReservationsPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('StudentReservationsPage', () => {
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

  it('filters resources, submits a reservation request, shows review outcomes, and allows cancelling eligible requests only', async () => {
    const user = userEvent.setup();

    vi.mocked(studentApi.fetchCampusResources).mockResolvedValue({
      content: [
        {
          id: 'res-1',
          code: 'LAB-204',
          name: 'Robotics Lab',
          kind: 'LAB',
          location: 'Building B',
          capacity: 12,
          status: 'AVAILABLE',
          description: null,
          archivedAt: null,
        },
      ],
      page: 0,
      size: 6,
      totalElements: 1,
      totalPages: 1,
    });

    vi.mocked(studentApi.fetchMyReservations).mockResolvedValue({
      content: [
        {
          id: 'r-pending',
          resourceId: 'res-1',
          resourceCode: 'LAB-204',
          resourceName: 'Robotics Lab',
          requesterId: 'stu-1',
          purpose: 'Team sensor calibration',
          startsAt: '2026-12-10T10:00:00Z',
          endsAt: '2026-12-10T12:00:00Z',
          status: 'PENDING',
          reviewedBy: null,
          reviewNote: null,
          createdAt: '2026-12-02T10:00:00Z',
          updatedAt: '2026-12-02T10:00:00Z',
        },
        {
          id: 'r-rejected',
          resourceId: 'res-2',
          resourceCode: 'RM-101',
          resourceName: 'Seminar Room',
          requesterId: 'stu-1',
          purpose: 'Club meeting',
          startsAt: '2026-12-11T14:00:00Z',
          endsAt: '2026-12-11T15:00:00Z',
          status: 'REJECTED',
          reviewedBy: 'adm-1',
          reviewNote: 'Reserved for faculty workshop.',
          createdAt: '2026-12-01T10:00:00Z',
          updatedAt: '2026-12-02T09:00:00Z',
        },
      ],
      page: 0,
      size: 6,
      totalElements: 2,
      totalPages: 1,
    });

    vi.mocked(studentApi.createReservation).mockResolvedValue({
      id: 'r-new',
      resourceId: 'res-1',
      resourceCode: 'LAB-204',
      resourceName: 'Robotics Lab',
      requesterId: 'stu-1',
      purpose: 'Capstone demo prep',
      startsAt: '2026-12-15T10:00:00.000Z',
      endsAt: '2026-12-15T12:00:00.000Z',
      status: 'PENDING',
      reviewedBy: null,
      reviewNote: null,
      createdAt: '2026-12-02T15:00:00Z',
      updatedAt: '2026-12-02T15:00:00Z',
    });

    vi.mocked(studentApi.cancelReservation).mockResolvedValue();

    renderReservationsPage();

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Robotics Lab' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Reviewer outcome: Reserved for faculty workshop.'),
    ).toBeInTheDocument();

    // Only PENDING/APPROVED requests have a Cancel request button (1 button, not 2)
    const cancelButtons = screen.getAllByRole('button', {
      name: 'Cancel request',
    });
    expect(cancelButtons).toHaveLength(1);

    await user.click(cancelButtons[0]);
    await waitFor(() => {
      expect(studentApi.cancelReservation).toHaveBeenCalledWith('r-pending');
    });

    await user.selectOptions(
      screen.getByLabelText('Filter by resource kind'),
      'LAB',
    );
    await waitFor(() => {
      expect(studentApi.fetchCampusResources).toHaveBeenCalledWith(
        0,
        6,
        'LAB',
        'AVAILABLE',
        expect.any(AbortSignal),
      );
    });

    await user.click(screen.getByRole('button', { name: 'Select' }));
    fireEvent.change(screen.getByLabelText('Reservation start time'), {
      target: { value: '2026-12-15T10:00' },
    });
    fireEvent.change(screen.getByLabelText('Reservation end time'), {
      target: { value: '2026-12-15T12:00' },
    });
    await user.type(
      screen.getByLabelText('Reservation purpose'),
      'Capstone demo prep',
    );
    await user.click(
      screen.getByRole('button', { name: 'Submit reservation request' }),
    );

    await waitFor(() => {
      expect(studentApi.createReservation).toHaveBeenCalled();
    });
    expect(vi.mocked(studentApi.createReservation).mock.calls[0][0]).toEqual(
      expect.objectContaining({
        resourceId: 'res-1',
        purpose: 'Capstone demo prep',
      }),
    );
  });
});
