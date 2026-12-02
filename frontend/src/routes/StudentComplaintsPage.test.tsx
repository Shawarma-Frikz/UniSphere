import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import * as studentApi from '../lib/studentApi';
import { StudentComplaintsPage } from './StudentComplaintsPage';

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
    fetchMyComplaints: vi.fn(),
    createComplaint: vi.fn(),
    fetchComplaintDetail: vi.fn(),
    addComplaintComment: vi.fn(),
  };
});

function renderComplaintsPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/student/complaints']}>
          <StudentComplaintsPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('StudentComplaintsPage', () => {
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

  it('creates a categorized complaint, opens ticket detail with status history and staff replies, and posts a reply', async () => {
    const user = userEvent.setup();

    vi.mocked(studentApi.fetchMyComplaints).mockResolvedValue({
      content: [
        {
          id: 'cmp-1',
          ticketCode: 'US-2026-AAA11111',
          ownerId: 'stu-1',
          category: 'FACILITIES',
          title: 'Projector flickering in B102',
          description: 'HDMI port disconnects every 5 minutes.',
          status: 'WAITING_FOR_STUDENT',
          assigneeId: 'adm-1',
          createdAt: '2026-12-01T09:00:00Z',
          updatedAt: '2026-12-02T09:00:00Z',
          resolvedAt: null,
        },
      ],
      page: 0,
      size: 6,
      totalElements: 1,
      totalPages: 1,
    });

    vi.mocked(studentApi.fetchComplaintDetail).mockResolvedValue({
      complaint: {
        id: 'cmp-1',
        ticketCode: 'US-2026-AAA11111',
        ownerId: 'stu-1',
        category: 'FACILITIES',
        title: 'Projector flickering in B102',
        description: 'HDMI port disconnects every 5 minutes.',
        status: 'WAITING_FOR_STUDENT',
        assigneeId: 'adm-1',
        createdAt: '2026-12-01T09:00:00Z',
        updatedAt: '2026-12-02T09:00:00Z',
        resolvedAt: null,
      },
      history: [
        {
          id: 'h-1',
          actorId: 'adm-1',
          fromStatus: 'OPEN',
          toStatus: 'WAITING_FOR_STUDENT',
          createdAt: '2026-12-02T09:00:00Z',
        },
      ],
      comments: [
        {
          id: 'c-1',
          authorId: 'adm-1',
          authorName: 'Campus Facilities',
          visibility: 'PUBLIC',
          body: 'Please confirm which podium cable you tested.',
          createdAt: '2026-12-02T09:05:00Z',
        },
      ],
    });

    vi.mocked(studentApi.createComplaint).mockResolvedValue({
      id: 'cmp-2',
      ticketCode: 'US-2026-BBB22222',
      ownerId: 'stu-1',
      category: 'TECHNICAL',
      title: 'Wi-Fi drop in library',
      description: 'Second floor quiet wing loses signal.',
      status: 'OPEN',
      assigneeId: null,
      createdAt: '2026-12-02T15:00:00Z',
      updatedAt: '2026-12-02T15:00:00Z',
      resolvedAt: null,
    });

    vi.mocked(studentApi.addComplaintComment).mockResolvedValue();

    renderComplaintsPage();

    expect(
      await screen.findByText('Projector flickering in B102'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/File uploads are not supported by the current API/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /Projector flickering in B102/i }),
    );

    expect(
      await screen.findByText('OPEN → WAITING_FOR_STUDENT'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Please confirm which podium cable you tested.'),
    ).toBeInTheDocument();
    expect(screen.getByText('(Staff reply)')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Reply to complaint'), {
      target: { value: 'Tested the left podium HDMI cable.' },
    });
    await user.click(screen.getByRole('button', { name: 'Post reply' }));

    await waitFor(() => {
      expect(studentApi.addComplaintComment).toHaveBeenCalledWith(
        'cmp-1',
        'Tested the left podium HDMI cable.',
      );
    });

    await user.selectOptions(
      screen.getByLabelText('Complaint category'),
      'TECHNICAL',
    );
    fireEvent.change(screen.getByLabelText('Complaint title'), {
      target: { value: 'Wi-Fi drop in library' },
    });
    fireEvent.change(screen.getByLabelText('Complaint description'), {
      target: { value: 'Second floor quiet wing loses signal.' },
    });
    await user.click(screen.getByRole('button', { name: 'Submit complaint' }));

    await waitFor(() => {
      expect(studentApi.createComplaint).toHaveBeenCalled();
    });
    expect(vi.mocked(studentApi.createComplaint).mock.calls[0][0]).toEqual({
      category: 'TECHNICAL',
      title: 'Wi-Fi drop in library',
      description: 'Second floor quiet wing loses signal.',
    });
  });
});
