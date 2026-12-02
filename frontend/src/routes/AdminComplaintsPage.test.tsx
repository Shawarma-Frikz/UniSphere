import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as adminApi from '../lib/adminApi';
import * as authApi from '../lib/authApi';
import { AdminComplaintsPage } from './AdminComplaintsPage';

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
    fetchAdminComplaints: vi.fn(),
    fetchAdminComplaintDetail: vi.fn(),
    fetchAdminUsers: vi.fn(),
    assignAdminComplaint: vi.fn(),
    updateAdminComplaintStatus: vi.fn(),
    addAdminComplaintComment: vi.fn(),
  };
});

function renderComplaintsQueuePage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/admin/complaints']}>
          <AdminComplaintsPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('AdminComplaintsPage', () => {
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
        displayName: 'Complaint Staff',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['ADMIN'],
        permissions: ['COMPLAINT_PROCESS', 'USER_READ'],
      },
    });
    vi.mocked(adminApi.fetchAdminUsers).mockResolvedValue({
      content: [
        {
          id: 'adm-1',
          email: 'admin@unisphere.edu',
          displayName: 'Complaint Staff',
          status: 'ACTIVE',
          emailVerifiedAt: '2026-12-01T08:00:00Z',
          roles: ['ADMIN'],
          permissions: ['COMPLAINT_PROCESS'],
        },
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
      totalElements: 2,
      totalPages: 1,
    });
  });

  it('opens ticket detail, assigns ticket, transitions allowed status, and posts an internal note', async () => {
    const user = userEvent.setup();

    vi.mocked(adminApi.fetchAdminComplaints).mockResolvedValue({
      content: [
        {
          id: 'cmp-1',
          ticketCode: 'US-2026-AAA11111',
          ownerId: 'stu-1',
          category: 'FACILITIES',
          title: 'Projector flickering',
          description: 'HDMI drops intermittently.',
          status: 'OPEN',
          assigneeId: null,
          createdAt: '2026-12-01T09:00:00Z',
          updatedAt: '2026-12-01T09:00:00Z',
          resolvedAt: null,
        },
      ],
      page: 0,
      size: 8,
      totalElements: 1,
      totalPages: 1,
    });

    vi.mocked(adminApi.fetchAdminComplaintDetail).mockResolvedValue({
      complaint: {
        id: 'cmp-1',
        ticketCode: 'US-2026-AAA11111',
        ownerId: 'stu-1',
        category: 'FACILITIES',
        title: 'Projector flickering',
        description: 'HDMI drops intermittently.',
        status: 'OPEN',
        assigneeId: null,
        createdAt: '2026-12-01T09:00:00Z',
        updatedAt: '2026-12-01T09:00:00Z',
        resolvedAt: null,
      },
      comments: [
        {
          id: 'c-1',
          authorId: 'adm-1',
          authorName: 'Complaint Staff',
          visibility: 'INTERNAL',
          body: 'Checking AV spares in storage.',
          createdAt: '2026-12-01T10:00:00Z',
        },
      ],
      history: [],
    });

    vi.mocked(adminApi.assignAdminComplaint).mockResolvedValue({
      id: 'cmp-1',
      ticketCode: 'US-2026-AAA11111',
      ownerId: 'stu-1',
      category: 'FACILITIES',
      title: 'Projector flickering',
      description: 'HDMI drops intermittently.',
      status: 'OPEN',
      assigneeId: 'adm-1',
      createdAt: '2026-12-01T09:00:00Z',
      updatedAt: '2026-12-02T10:00:00Z',
      resolvedAt: null,
    });

    vi.mocked(adminApi.updateAdminComplaintStatus).mockResolvedValue({
      id: 'cmp-1',
      ticketCode: 'US-2026-AAA11111',
      ownerId: 'stu-1',
      category: 'FACILITIES',
      title: 'Projector flickering',
      description: 'HDMI drops intermittently.',
      status: 'IN_PROGRESS',
      assigneeId: 'adm-1',
      createdAt: '2026-12-01T09:00:00Z',
      updatedAt: '2026-12-02T10:05:00Z',
      resolvedAt: null,
    });

    vi.mocked(adminApi.addAdminComplaintComment).mockResolvedValue();

    renderComplaintsQueuePage();

    await user.click(
      await screen.findByRole('button', { name: /Projector flickering/i }),
    );

    expect(
      await screen.findByText('Checking AV spares in storage.'),
    ).toBeInTheDocument();
    expect(screen.getByText('INTERNAL')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Assign to me' }));
    await waitFor(() => {
      expect(adminApi.assignAdminComplaint).toHaveBeenCalledWith(
        'cmp-1',
        'adm-1',
      );
    });

    await user.click(screen.getByRole('button', { name: 'IN_PROGRESS' }));
    await waitFor(() => {
      expect(adminApi.updateAdminComplaintStatus).toHaveBeenCalledWith(
        'cmp-1',
        'IN_PROGRESS',
      );
    });

    await user.click(
      screen.getByRole('checkbox', {
        name: /Internal staff note \(hidden from student\)/i,
      }),
    );
    fireEvent.change(screen.getByLabelText('Staff comment body'), {
      target: { value: 'Replaced HDMI splitter.' },
    });
    await user.click(
      screen.getByRole('button', { name: 'Add internal note' }),
    );

    await waitFor(() => {
      expect(adminApi.addAdminComplaintComment).toHaveBeenCalledWith(
        'cmp-1',
        'Replaced HDMI splitter.',
        true,
      );
    });
  });
});
