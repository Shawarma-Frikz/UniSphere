import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as adminApi from '../lib/adminApi';
import * as authApi from '../lib/authApi';
import { AdminReservationsPage } from './AdminReservationsPage';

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
    fetchAdminPendingReservations: vi.fn(),
    fetchAdminUsers: vi.fn(),
    decideAdminReservation: vi.fn(),
  };
});

function renderReservationsQueuePage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/reservations']}>
          <AdminReservationsPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AdminReservationsPage', () => {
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
        displayName: 'Reservation Admin',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['ADMIN'],
        permissions: ['RESERVATION_REVIEW', 'IDENTITY_READ'],
      },
    });
    vi.mocked(adminApi.fetchAdminUsers).mockResolvedValue({
      content: [
        {
          id: 'stu-1',
          email: 'stu@unisphere.edu',
          displayName: 'Alice Student',
          status: 'ACTIVE',
          emailVerifiedAt: '2026-12-01T08:00:00Z',
          roles: ['STUDENT'],
          permissions: [],
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
  });

  it('requires a reason on reject, submits decision, and records confirmed status history', async () => {
    const user = userEvent.setup();

    vi.mocked(adminApi.fetchAdminPendingReservations).mockResolvedValue({
      content: [
        {
          id: 'resv-1',
          resourceId: 'res-1',
          resourceCode: 'LAB-101',
          resourceName: 'Robotics Lab',
          requesterId: 'stu-1',
          purpose: 'Team calibration',
          startsAt: '2026-12-10T10:00:00Z',
          endsAt: '2026-12-10T12:00:00Z',
          status: 'PENDING',
          reviewedBy: null,
          reviewNote: null,
          createdAt: '2026-12-02T09:00:00Z',
          updatedAt: '2026-12-02T09:00:00Z',
        },
      ],
      page: 0,
      size: 8,
      totalElements: 1,
      totalPages: 1,
    });

    vi.mocked(adminApi.decideAdminReservation).mockResolvedValue({
      id: 'resv-1',
      resourceId: 'res-1',
      resourceCode: 'LAB-101',
      resourceName: 'Robotics Lab',
      requesterId: 'stu-1',
      purpose: 'Team calibration',
      startsAt: '2026-12-10T10:00:00Z',
      endsAt: '2026-12-10T12:00:00Z',
      status: 'REJECTED',
      reviewedBy: 'adm-1',
      reviewNote: 'Lab scheduled for maintenance.',
      createdAt: '2026-12-02T09:00:00Z',
      updatedAt: '2026-12-02T16:00:00Z',
    });

    renderReservationsQueuePage();

    expect(await screen.findByText('Team calibration')).toBeInTheDocument();
    expect(screen.getByText(/Requester: Alice Student/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reject' }));
    expect(
      await screen.findByText(/Provide a brief reason in the review note/i),
    ).toBeInTheDocument();
    expect(adminApi.decideAdminReservation).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Review note for LAB-101'), {
      target: { value: 'Lab scheduled for maintenance.' },
    });
    await user.click(screen.getByRole('button', { name: 'Reject' }));

    await waitFor(() => {
      expect(adminApi.decideAdminReservation).toHaveBeenCalledWith('resv-1', {
        decision: 'REJECT',
        note: 'Lab scheduled for maintenance.',
      });
    });

    expect(
      await screen.findByText('Confirmed decisions (status history)'),
    ).toBeInTheDocument();
    expect(screen.getByText('REJECTED')).toBeInTheDocument();
  });
});
