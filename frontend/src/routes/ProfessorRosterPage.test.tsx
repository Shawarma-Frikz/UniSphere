import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as authApi from '../lib/authApi';
import * as professorApi from '../lib/professorApi';
import { ProfessorRosterPage } from './ProfessorRosterPage';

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

vi.mock('../lib/professorApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/professorApi')>(
    '../lib/professorApi',
  );
  return {
    ...actual,
    fetchProfessorTimetable: vi.fn(),
    fetchSessionRoster: vi.fn(),
  };
});

function renderRosterPage(initialEntry = '/professor/roster') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <ProfessorRosterPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('ProfessorRosterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'tok-prof',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'prof-1',
        email: 'prof@unisphere.edu',
        displayName: 'Dr. Ada Lovelace',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['PROFESSOR'],
        permissions: [],
      },
    });
  });

  it('loads the roster for an assigned session showing only teaching-needed student fields', async () => {
    vi.mocked(professorApi.fetchProfessorTimetable).mockResolvedValue({
      content: [
        {
          id: 'sess-1',
          offeringId: 'off-1',
          resourceId: 'res-1',
          professorId: 'prof-1',
          courseCode: 'CS301',
          courseTitle: 'Distributed Systems',
          sectionCode: 'A',
          title: 'Consensus Lecture',
          startsAt: '2026-12-04T09:00:00Z',
          endsAt: '2026-12-04T10:30:00Z',
          resourceCode: 'RM-201',
          resourceName: 'Main Auditorium',
          resourceLocation: null,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });

    vi.mocked(professorApi.fetchSessionRoster).mockResolvedValue([
      { id: 'stu-101', displayName: 'Alice Turing' },
      { id: 'stu-102', displayName: 'Bob Shannon' },
    ]);

    renderRosterPage('/professor/roster?sessionId=sess-1');

    expect(await screen.findByText('Alice Turing')).toBeInTheDocument();
    expect(screen.getByText('stu-101')).toBeInTheDocument();
    expect(screen.getByText('Bob Shannon')).toBeInTheDocument();
    expect(screen.getByText('2 enrolled')).toBeInTheDocument();
  });

  it('handles 403 forbidden assignment scope clearly when requesting an unassigned session roster', async () => {
    vi.mocked(professorApi.fetchProfessorTimetable).mockResolvedValue({
      content: [],
      page: 0,
      size: 100,
      totalElements: 0,
      totalPages: 0,
    });

    vi.mocked(professorApi.fetchSessionRoster).mockRejectedValue(
      new ApiClientError({
        status: 403,
        code: 'PROFESSOR_NOT_ASSIGNED',
        message: 'You may view rosters only for courses assigned to you.',
        requestId: 'req-scope-403',
        isNetworkError: false,
      }),
    );

    renderRosterPage('/professor/roster?sessionId=sess-unassigned');

    expect(
      await screen.findByText('403 Assignment scope required'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('You may view rosters only for courses assigned to you.'),
    ).toBeInTheDocument();
    expect(screen.getByText('REQ / req-scope-403')).toBeInTheDocument();
  });
});
