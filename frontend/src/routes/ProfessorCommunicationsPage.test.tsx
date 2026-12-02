import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import * as professorApi from '../lib/professorApi';
import { ProfessorCommunicationsPage } from './ProfessorCommunicationsPage';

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
    fetchPublicOfferingsBatch: vi.fn(),
    fetchProfessorAnnouncements: vi.fn(),
  };
});

function renderCommsPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/professor/communications']}>
          <ProfessorCommunicationsPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('ProfessorCommunicationsPage', () => {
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

  it('shows assigned courses, published announcements, and reports missing professor publish/upload endpoints without faking uploads', async () => {
    vi.mocked(professorApi.fetchPublicOfferingsBatch).mockResolvedValue({
      content: [
        {
          id: 'off-1',
          courseId: 'c-1',
          courseCode: 'CS301',
          courseTitle: 'Distributed Systems',
          semesterId: 'sem-1',
          semesterName: 'Fall 2026',
          sectionCode: 'A',
          capacity: 35,
          professorIds: ['prof-1'],
          archivedAt: null,
        },
        {
          id: 'off-other',
          courseId: 'c-2',
          courseCode: 'CS401',
          courseTitle: 'Compiler Design',
          semesterId: 'sem-1',
          semesterName: 'Fall 2026',
          sectionCode: 'B',
          capacity: 30,
          professorIds: ['prof-999'],
          archivedAt: null,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 2,
      totalPages: 1,
    });

    vi.mocked(professorApi.fetchProfessorAnnouncements).mockResolvedValue({
      content: [
        {
          id: 'ann-1',
          title: 'Midterm schedule published',
          body: 'Review room assignments before Friday.',
          audienceRoles: ['PROFESSOR', 'STUDENT'],
          publisherId: 'adm-1',
          publishedAt: '2026-12-02T10:00:00Z',
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
    });

    renderCommsPage();

    expect(
      await screen.findByText(
        /Professor course-announcement & material upload endpoints missing/i,
      ),
    ).toBeInTheDocument();
    expect(await screen.findByText('Distributed Systems')).toBeInTheDocument();
    expect(screen.queryByText('Compiler Design')).not.toBeInTheDocument();
    expect(
      await screen.findByText('Midterm schedule published'),
    ).toBeInTheDocument();
    expect(screen.getByText('PUBLISHED')).toBeInTheDocument();
  });
});
