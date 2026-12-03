import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import * as professorApi from '../lib/professorApi';
import * as courseCommunicationsApi from '../lib/courseCommunicationsApi';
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
    publishOfferingAnnouncement: vi.fn(),
    uploadOfferingMaterial: vi.fn(),
    archiveOfferingMaterial: vi.fn(),
  };
});

vi.mock('../lib/courseCommunicationsApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/courseCommunicationsApi')>(
    '../lib/courseCommunicationsApi',
  );
  return {
    ...actual,
    fetchOfferingMaterials: vi.fn(),
    downloadCourseMaterial: vi.fn(),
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

  it('publishes section announcements for assigned courses and lists existing announcements', async () => {
    const user = userEvent.setup();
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
          offeringId: null,
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(courseCommunicationsApi.fetchOfferingMaterials).mockResolvedValue([]);
    vi.mocked(professorApi.publishOfferingAnnouncement).mockResolvedValue({
      id: 'ann-new',
      title: 'Room changed',
      body: 'Meet in room 12.',
      audienceRoles: ['STUDENT'],
      publisherId: 'prof-1',
      publishedAt: '2026-12-03T08:00:00Z',
      offeringId: 'off-1',
    });

    renderCommsPage();

    expect(await screen.findByText('Distributed Systems')).toBeInTheDocument();
    expect(screen.queryByText('Compiler Design')).not.toBeInTheDocument();
    expect(await screen.findByText('Publish section announcement')).toBeInTheDocument();
    expect(screen.getByText('Share course material')).toBeInTheDocument();
    expect(
      await screen.findByText('Midterm schedule published'),
    ).toBeInTheDocument();
    expect(screen.getByText('PUBLISHED')).toBeInTheDocument();

    await user.type(screen.getAllByLabelText('Title')[0], 'Room changed');
    await user.type(screen.getByLabelText('Message'), 'Meet in room 12.');
    await user.click(screen.getByRole('button', { name: 'Publish announcement' }));
    expect(professorApi.publishOfferingAnnouncement).toHaveBeenCalledWith('off-1', {
      title: 'Room changed',
      body: 'Meet in room 12.',
      sendEmail: false,
    });
    expect(await screen.findByText(/sent to students enrolled in this section/i)).toBeInTheDocument();
  });
});
