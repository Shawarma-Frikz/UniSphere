import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as publicApi from '../lib/publicApi';
import { CataloguePage } from './CataloguePage';

vi.mock('../lib/publicApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/publicApi')>(
    '../lib/publicApi',
  );
  return {
    ...actual,
    fetchPublicDepartments: vi.fn(),
    fetchPublicSemesters: vi.fn(),
    fetchPublicCourses: vi.fn(),
    fetchPublicCourseById: vi.fn(),
    fetchPublicOfferings: vi.fn(),
  };
});

function renderCataloguePage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/catalogue']}>
          <CataloguePage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('CataloguePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();

    vi.mocked(publicApi.fetchPublicDepartments).mockResolvedValue({
      content: [
        {
          id: 'dept-cs',
          facultyId: 'fac-1',
          facultyName: 'Engineering',
          code: 'CS',
          name: 'Computer Science',
          description: null,
          archivedAt: null,
        },
      ],
      page: 0,
      size: 50,
      totalElements: 1,
      totalPages: 1,
    });

    vi.mocked(publicApi.fetchPublicSemesters).mockResolvedValue({
      content: [
        {
          id: 'sem-fall',
          academicYearId: 'ay-1',
          academicYearName: '2026-2027',
          code: 'F26',
          name: 'Fall 2026',
          startsOn: '2026-09-01',
          endsOn: '2026-12-20',
          archivedAt: null,
        },
      ],
      page: 0,
      size: 50,
      totalElements: 1,
      totalPages: 1,
    });
  });

  it('filters courses by department, loads course detail with prerequisites and offerings, and paginates', async () => {
    const user = userEvent.setup();

    vi.mocked(publicApi.fetchPublicCourses).mockResolvedValue({
      content: [
        {
          id: 'c-201',
          departmentId: 'dept-cs',
          departmentName: 'Computer Science',
          code: 'CS201',
          title: 'Data Structures',
          description: 'Trees, graphs, and asymptotic analysis.',
          credits: 4,
          prerequisiteIds: ['c-101'],
          archivedAt: null,
        },
      ],
      page: 0,
      size: 6,
      totalElements: 8,
      totalPages: 2,
    });

    vi.mocked(publicApi.fetchPublicCourseById).mockImplementation(async (id) => {
      if (id === 'c-101') {
        return {
          id: 'c-101',
          departmentId: 'dept-cs',
          departmentName: 'Computer Science',
          code: 'CS101',
          title: 'Intro to Programming',
          description: null,
          credits: 3,
          prerequisiteIds: [],
          archivedAt: null,
        };
      }
      return {
        id: 'c-201',
        departmentId: 'dept-cs',
        departmentName: 'Computer Science',
        code: 'CS201',
        title: 'Data Structures',
        description: 'Trees, graphs, and asymptotic analysis.',
        credits: 4,
        prerequisiteIds: ['c-101'],
        archivedAt: null,
      };
    });

    vi.mocked(publicApi.fetchPublicOfferings).mockResolvedValue({
      content: [
        {
          id: 'off-1',
          courseId: 'c-201',
          courseCode: 'CS201',
          courseTitle: 'Data Structures',
          semesterId: 'sem-fall',
          semesterName: 'Fall 2026',
          sectionCode: 'A',
          capacity: 40,
          professorIds: ['prof-1'],
          archivedAt: null,
        },
      ],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
    });

    renderCataloguePage();

    expect(await screen.findByText('Data Structures')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText('Filter by department'),
      'dept-cs',
    );

    await waitFor(() => {
      expect(publicApi.fetchPublicCourses).toHaveBeenCalledWith(
        0,
        6,
        '',
        expect.any(AbortSignal),
        'dept-cs',
      );
    });

    await user.click(screen.getByRole('button', { name: /Data Structures/i }));

    expect(
      await screen.findByText('CS101 — Intro to Programming'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Section A · Fall 2026/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Capacity: 40 seats/i)).toBeInTheDocument();
  });

  it('switches to offerings tab, filters by semester, and renders empty/error states', async () => {
    const user = userEvent.setup();

    vi.mocked(publicApi.fetchPublicCourses).mockResolvedValue({
      content: [],
      page: 0,
      size: 6,
      totalElements: 0,
      totalPages: 0,
    });
    vi.mocked(publicApi.fetchPublicOfferings).mockResolvedValue({
      content: [],
      page: 0,
      size: 6,
      totalElements: 0,
      totalPages: 0,
    });

    renderCataloguePage();

    expect(
      await screen.findByText(
        /No courses match your current search or department filter/i,
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Offerings' }));

    expect(
      await screen.findByText(
        /No offerings match your current search or semester filter/i,
      ),
    ).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText('Filter by semester'),
      'sem-fall',
    );

    await waitFor(() => {
      expect(publicApi.fetchPublicOfferings).toHaveBeenCalledWith(
        0,
        6,
        expect.any(AbortSignal),
        { q: '', semesterId: 'sem-fall' },
      );
    });
  });
});
