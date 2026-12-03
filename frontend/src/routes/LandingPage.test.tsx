import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import { ApiClientError } from '../lib/apiClient';
import * as publicApi from '../lib/publicApi';
import { LandingPage } from './LandingPage';

vi.mock('../lib/publicApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/publicApi')>(
    '../lib/publicApi',
  );
  return {
    ...actual,
    fetchFoundationStatus: vi.fn(),
    fetchPublicFaculties: vi.fn(),
    fetchPublicCourses: vi.fn(),
    fetchPublicOfferings: vi.fn(),
  };
});

function renderLandingPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('LandingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders editorial hero, registration/sign-in actions, and live catalogue data', async () => {
    vi.mocked(publicApi.fetchFoundationStatus).mockResolvedValue({
      application: 'UniSphere',
      status: 'ready',
      latencyMs: 12,
    });
    vi.mocked(publicApi.fetchPublicFaculties).mockResolvedValue({
      content: [
        {
          id: 'f-1',
          code: 'ENG',
          name: 'Faculty of Engineering',
          description: null,
          archivedAt: null,
        },
      ],
      page: 0,
      size: 6,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(publicApi.fetchPublicCourses).mockResolvedValue({
      content: [
        {
          id: 'c-1',
          departmentId: 'd-1',
          departmentName: 'Computer Science',
          code: 'CS201',
          title: 'Database Systems',
          description: null,
          credits: 4,
          prerequisiteIds: [],
          archivedAt: null,
        },
      ],
      page: 0,
      size: 6,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(publicApi.fetchPublicOfferings).mockResolvedValue({
      content: [],
      page: 0,
      size: 1,
      totalElements: 2,
      totalPages: 2,
    });

    const { container } = renderLandingPage();

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /campus life,\s*connected/i,
      }),
    ).toBeInTheDocument();
    const heroVideo = container.querySelector('.landing-hero-video');
    expect(heroVideo).toHaveProperty('autoplay', true);
    expect(heroVideo).toHaveProperty('muted', true);
    expect(heroVideo).toHaveProperty('loop', true);
    expect(heroVideo).toHaveProperty('playsInline', true);
    expect(heroVideo?.querySelector('source')).toHaveAttribute(
      'src',
      '/videos/welcome-to-cambridge.mp4',
    );

    expect(
      screen.getByText(/unisphere connects students, professors, and university administrators/i),
    ).toBeInTheDocument();

    const registerLinks = screen.getAllByRole('link', {
      name: /register|create student account/i,
    });
    expect(registerLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of registerLinks) {
      expect(link).toHaveAttribute('href', '/register');
    }

    const signInLinks = screen.getAllByRole('link', { name: /sign in/i });
    expect(signInLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of signInLinks) {
      expect(link).toHaveAttribute('href', '/login');
    }

    expect(await screen.findByText('Service ready')).toBeInTheDocument();
    expect(screen.getByText(/\/api\/v1 · 12 ms/i)).toBeInTheDocument();
    expect(await screen.findByText('Database Systems')).toBeInTheDocument();
    expect(screen.getByText('CS201')).toBeInTheDocument();
    expect(screen.getByText('Faculty of Engineering')).toBeInTheDocument();
  });

  it('allows switching portal quick-role preview and workflow tabs', async () => {
    const user = userEvent.setup();

    vi.mocked(publicApi.fetchFoundationStatus).mockResolvedValue({
      application: 'UniSphere',
      status: 'ready',
      latencyMs: 8,
    });
    const emptyPage = {
      content: [],
      page: 0,
      size: 6,
      totalElements: 0,
      totalPages: 0,
    };
    vi.mocked(publicApi.fetchPublicFaculties).mockResolvedValue(emptyPage);
    vi.mocked(publicApi.fetchPublicCourses).mockResolvedValue(emptyPage);
    vi.mocked(publicApi.fetchPublicOfferings).mockResolvedValue({
      ...emptyPage,
      size: 1,
    });

    renderLandingPage();

    const quickAdminButton = screen.getByRole('button', { name: 'Administrator' });
    await user.click(quickAdminButton);
    expect(quickAdminButton).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('link', { name: /sign in as administrator/i }),
    ).toHaveAttribute('href', '/login');

    const professorTab = screen.getByRole('tab', { name: 'Professor' });
    await user.click(professorTab);
    expect(professorTab).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByText(/assignment-scoped teaching, rosters, and attendance/i),
    ).toBeInTheDocument();

    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Administrator' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('queries public courses when filtering the live catalogue index', async () => {
    const user = userEvent.setup();

    vi.mocked(publicApi.fetchFoundationStatus).mockResolvedValue({
      application: 'UniSphere',
      status: 'ready',
      latencyMs: 5,
    });
    vi.mocked(publicApi.fetchPublicFaculties).mockResolvedValue({
      content: [],
      page: 0,
      size: 6,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(publicApi.fetchPublicOfferings).mockResolvedValue({
      content: [],
      page: 0,
      size: 1,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(publicApi.fetchPublicCourses).mockImplementation(
      async (_page, _size, q = '') => ({
        content:
          q === 'CS301'
            ? [
                {
                  id: 'c-2',
                  departmentId: 'd-1',
                  departmentName: 'Computer Science',
                  code: 'CS301',
                  title: 'Distributed Systems',
                  description: null,
                  credits: 3,
                  prerequisiteIds: [],
                  archivedAt: null,
                },
              ]
            : [],
        page: 0,
        size: 6,
        totalElements: q === 'CS301' ? 1 : 0,
        totalPages: q === 'CS301' ? 1 : 0,
      }),
    );

    renderLandingPage();

    const searchBox = screen.getByLabelText(/filter courses by title or code/i);
    await user.type(searchBox, 'CS301');

    expect(await screen.findByText('Distributed Systems')).toBeInTheDocument();
    expect(publicApi.fetchPublicCourses).toHaveBeenCalledWith(
      0,
      6,
      'CS301',
      expect.any(AbortSignal),
    );
  });

  it('renders an honest empty state when no public catalogue records exist yet', async () => {
    vi.mocked(publicApi.fetchFoundationStatus).mockResolvedValue({
      application: 'UniSphere',
      status: 'ready',
      latencyMs: 9,
    });
    const emptyPage = {
      content: [],
      page: 0,
      size: 6,
      totalElements: 0,
      totalPages: 0,
    };
    vi.mocked(publicApi.fetchPublicFaculties).mockResolvedValue(emptyPage);
    vi.mocked(publicApi.fetchPublicCourses).mockResolvedValue(emptyPage);
    vi.mocked(publicApi.fetchPublicOfferings).mockResolvedValue({
      ...emptyPage,
      size: 1,
    });

    renderLandingPage();

    expect(
      await screen.findByRole('heading', {
        level: 3,
        name: /no public courses or faculties are published yet/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Catalogue empty')).toBeInTheDocument();
  });

  it('shows accessible error states and retries when the backend is unreachable', async () => {
    const user = userEvent.setup();
    const networkError = new ApiClientError({
      message: 'The UniSphere API could not be reached.',
      status: null,
      code: 'NETWORK_UNAVAILABLE',
      isNetworkError: true,
    });

    vi.mocked(publicApi.fetchFoundationStatus)
      .mockRejectedValueOnce(networkError)
      .mockResolvedValueOnce({
        application: 'UniSphere',
        status: 'ready',
        latencyMs: 14,
      });
    vi.mocked(publicApi.fetchPublicFaculties).mockRejectedValue(networkError);
    vi.mocked(publicApi.fetchPublicCourses).mockRejectedValue(networkError);
    vi.mocked(publicApi.fetchPublicOfferings).mockRejectedValue(networkError);

    renderLandingPage();

    expect(await screen.findByText('API offline')).toBeInTheDocument();
    expect(await screen.findByText('Catalogue unavailable')).toBeInTheDocument();

    const retryStatusButton = screen.getByRole('button', { name: /^retry$/i });
    await user.click(retryStatusButton);

    await waitFor(() => {
      expect(screen.getByText('Service ready')).toBeInTheDocument();
    });
  });

  it('shows loading state while public queries are pending', () => {
    const pending = new Promise<never>(() => {});
    vi.mocked(publicApi.fetchFoundationStatus).mockReturnValue(pending);
    vi.mocked(publicApi.fetchPublicFaculties).mockReturnValue(pending);
    vi.mocked(publicApi.fetchPublicCourses).mockReturnValue(pending);
    vi.mocked(publicApi.fetchPublicOfferings).mockReturnValue(pending);

    renderLandingPage();

    expect(screen.getByText('Checking API service')).toBeInTheDocument();
    expect(
      screen.getByText(/loading public academic catalogue/i),
    ).toBeInTheDocument();
  });
});
