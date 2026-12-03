import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as adminApi from '../lib/adminApi';
import * as publicApi from '../lib/publicApi';
import { WeeklyTimetableEditor } from './WeeklyTimetableEditor';

vi.mock('../lib/publicApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/publicApi')>(
    '../lib/publicApi',
  );
  return {
    ...actual,
    fetchPublicSemesters: vi.fn(),
    fetchPublicOfferings: vi.fn(),
  };
});

vi.mock('../lib/adminApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/adminApi')>(
    '../lib/adminApi',
  );
  return {
    ...actual,
    fetchAdminUsers: vi.fn(),
    fetchCampusResources: vi.fn(),
    fetchScheduleSeries: vi.fn(),
    fetchScheduleBreaks: vi.fn(),
    saveScheduleSeries: vi.fn(),
    saveScheduleBreak: vi.fn(),
    cancelScheduleSeries: vi.fn(),
    deleteScheduleBreak: vi.fn(),
  };
});

function renderEditor() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <WeeklyTimetableEditor />
    </QueryClientProvider>,
  );
}

describe('WeeklyTimetableEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(publicApi.fetchPublicSemesters).mockResolvedValue({
      content: [
        {
          id: 'sem-1',
          academicYearId: 'year-1',
          academicYearName: '2026/2027',
          code: 'FALL',
          name: 'Fall 2026',
          startsOn: '2026-09-01',
          endsOn: '2026-12-31',
          archivedAt: null,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(publicApi.fetchPublicOfferings).mockResolvedValue({
      content: [
        {
          id: 'off-1',
          courseId: 'course-1',
          courseCode: 'CS301',
          courseTitle: 'Distributed Systems',
          semesterId: 'sem-1',
          semesterName: 'Fall 2026',
          sectionCode: 'A',
          capacity: 30,
          professorIds: ['prof-1'],
          archivedAt: null,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(adminApi.fetchCampusResources).mockResolvedValue({
      content: [
        {
          id: 'room-1',
          code: 'RM-201',
          name: 'Main Auditorium',
          kind: 'ROOM',
          location: 'North Wing',
          capacity: 80,
          status: 'AVAILABLE',
          description: null,
          archivedAt: null,
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(adminApi.fetchAdminUsers).mockResolvedValue({
      content: [
        {
          id: 'prof-1',
          email: 'ada@unisphere.edu',
          displayName: 'Dr. Ada Lovelace',
          status: 'ACTIVE',
          emailVerifiedAt: null,
          roles: ['PROFESSOR'],
          permissions: [],
        },
      ],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    vi.mocked(adminApi.fetchScheduleSeries).mockResolvedValue([
      {
        id: 'series-1',
        offeringId: 'off-1',
        resourceId: 'room-1',
        professorUserId: 'prof-1',
        title: 'Lecture',
        startsOn: '2026-09-01',
        endsOn: '2026-12-31',
        dayOfWeek: 1,
        startsAt: '09:00:00',
        endsAt: '10:00:00',
      },
    ]);
    vi.mocked(adminApi.fetchScheduleBreaks).mockResolvedValue([]);
    vi.mocked(adminApi.saveScheduleSeries).mockImplementation(
      async (payload, id) => ({ id: id ?? 'new-series', ...payload }),
    );
    vi.mocked(adminApi.saveScheduleBreak).mockImplementation(
      async (payload, id) => ({ id: id ?? 'new-break', ...payload }),
    );
  });

  it('moves a recurring class to the dropped weekday and time while preserving its duration', async () => {
    renderEditor();
    const block = await screen.findByRole('button', {
      name: /CS301 with Dr\. Ada Lovelace in RM-201, Monday/i,
    });
    const setData = vi.fn();
    fireEvent.dragStart(block, {
      dataTransfer: {
        setData,
        effectAllowed: '',
      },
    });
    expect(setData).toHaveBeenCalledWith(
      'text/plain',
      'class:series-1',
    );

    const target = screen.getByTestId('timetable-day-2');
    const dropEvent = createEvent.drop(target, {
      dataTransfer: {
        getData: () => 'class:series-1',
      },
    });
    Object.defineProperty(dropEvent, 'clientY', { value: 288 });
    fireEvent(target, dropEvent);

    await waitFor(() => {
      expect(adminApi.saveScheduleSeries).toHaveBeenCalledWith(
        {
          offeringId: 'off-1',
          resourceId: 'room-1',
          professorUserId: 'prof-1',
          title: 'Lecture',
          startsOn: '2026-09-01',
          endsOn: '2026-12-31',
          dayOfWeek: 2,
          startsAt: '11:30',
          endsAt: '12:30',
        },
        'series-1',
      );
    });
  });
});
