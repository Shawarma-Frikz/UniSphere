import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Clock3, Coffee, RefreshCw } from 'lucide-react';
import {
  adminQueryKeys,
  cancelScheduleSeries,
  deleteScheduleBreak,
  fetchCampusResources,
  fetchScheduleBreaks,
  fetchScheduleSeries,
  fetchAdminUsers,
  saveScheduleBreak,
  saveScheduleSeries,
} from '../lib/adminApi';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchPublicOfferings,
  fetchPublicSemesters,
  publicQueryKeys,
} from '../lib/publicApi';
import type {
  ScheduleBreakRequest,
  ScheduleBreakResponse,
  ScheduleSeriesRequest,
  ScheduleSeriesResponse,
  Semester,
} from '../types/api';

const DAYS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 7, label: 'Sunday' },
];
const GRID_START_MINUTES = 7 * 60;
const GRID_END_MINUTES = 21 * 60;
const SLOT_MINUTES = 30;
const SLOT_HEIGHT = 32;

function minutes(time: string): number {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
}

function timeFromMinutes(value: number): string {
  const bounded = Math.max(
    GRID_START_MINUTES,
    Math.min(GRID_END_MINUTES, value),
  );
  return `${String(Math.floor(bounded / 60)).padStart(2, '0')}:${String(bounded % 60).padStart(2, '0')}`;
}

function displayTime(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(`2000-01-01T${value}`));
}

function dayName(value: number): string {
  return DAYS.find((day) => day.value === value)?.label ?? 'Day';
}

function semesterLabel(semester: Semester): string {
  return `${semester.name} · ${semester.startsOn} – ${semester.endsOn}`;
}

function startOfCurrentSemester(semesters: Semester[]): string {
  const today = new Date().toISOString().slice(0, 10);
  return (
    semesters.find(
      (semester) => semester.startsOn <= today && semester.endsOn >= today,
    )?.id ??
    semesters[0]?.id ??
    ''
  );
}

type DraggedBlock =
  | { kind: 'class'; id: string }
  | { kind: 'break'; id: string };

function parseDraggedBlock(value: string): DraggedBlock | null {
  const separator = value.indexOf(':');
  if (separator <= 0) return null;
  const kind = value.slice(0, separator);
  const id = value.slice(separator + 1);
  if (!id || (kind !== 'class' && kind !== 'break')) return null;
  return { kind, id };
}

export function WeeklyTimetableEditor() {
  const queryClient = useQueryClient();
  const [semesterId, setSemesterId] = useState('');
  const [editingSeriesId, setEditingSeriesId] = useState<string | null>(null);
  const [editingBreakId, setEditingBreakId] = useState<string | null>(null);
  const [classDraft, setClassDraft] = useState<ScheduleSeriesRequest | null>(
    null,
  );
  const [breakDraft, setBreakDraft] = useState<ScheduleBreakRequest | null>(
    null,
  );
  const [editorError, setEditorError] = useState<unknown | null>(null);

  const semestersQuery = useQuery({
    queryKey: publicQueryKeys.semesters(0, 100),
    queryFn: ({ signal }) => fetchPublicSemesters(0, 100, signal),
  });
  const semesters = semestersQuery.data?.content ?? [];
  useEffect(() => {
    if (!semesterId && semesters.length > 0) {
      setSemesterId(startOfCurrentSemester(semesters));
    }
  }, [semesterId, semesters]);

  const selectedSemester = semesters.find((semester) => semester.id === semesterId);
  const offeringsQuery = useQuery({
    queryKey: publicQueryKeys.offerings(0, 100, '', '', semesterId),
    queryFn: ({ signal }) =>
      fetchPublicOfferings(0, 100, signal, { semesterId }),
    enabled: Boolean(semesterId),
  });
  const resourcesQuery = useQuery({
    queryKey: adminQueryKeys.resources(0, 100),
    queryFn: ({ signal }) => fetchCampusResources(0, 100, signal),
  });
  const usersQuery = useQuery({
    queryKey: adminQueryKeys.users(0, 100),
    queryFn: ({ signal }) => fetchAdminUsers(0, 100, signal),
  });
  const seriesQuery = useQuery({
    queryKey: adminQueryKeys.scheduleSeries(semesterId),
    queryFn: ({ signal }) => fetchScheduleSeries(semesterId, signal),
    enabled: Boolean(semesterId),
  });
  const breaksQuery = useQuery({
    queryKey: adminQueryKeys.scheduleBreaks(semesterId),
    queryFn: ({ signal }) => fetchScheduleBreaks(semesterId, signal),
    enabled: Boolean(semesterId),
  });

  const offerings = offeringsQuery.data?.content ?? [];
  const resources = (resourcesQuery.data?.content ?? []).filter(
    (resource) =>
      (resource.kind === 'ROOM' || resource.kind === 'LAB') &&
      resource.status === 'AVAILABLE',
  );
  const users = usersQuery.data?.content ?? [];
  const series = seriesQuery.data ?? [];
  const breaks = breaksQuery.data ?? [];
  const offeringById = useMemo(
    () => new Map(offerings.map((offering) => [offering.id, offering])),
    [offerings],
  );
  const resourceById = useMemo(
    () => new Map(resources.map((resource) => [resource.id, resource])),
    [resources],
  );
  const userById = useMemo(
    () => new Map(users.map((user) => [user.id, user.displayName])),
    [users],
  );

  const refreshSchedule = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'schedule-series'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'schedule-breaks'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'sessions'] });
  };
  const saveClassMutation = useMutation({
    mutationFn: ({
      payload,
      id,
    }: {
      payload: ScheduleSeriesRequest;
      id?: string;
    }) => saveScheduleSeries(payload, id),
    onSuccess: () => {
      setClassDraft(null);
      setEditingSeriesId(null);
      setEditorError(null);
      refreshSchedule();
    },
    onError: (error) => setEditorError(error),
  });
  const cancelClassMutation = useMutation({
    mutationFn: cancelScheduleSeries,
    onSuccess: () => {
      setClassDraft(null);
      setEditingSeriesId(null);
      refreshSchedule();
    },
    onError: (error) => setEditorError(error),
  });
  const saveBreakMutation = useMutation({
    mutationFn: ({
      payload,
      id,
    }: {
      payload: ScheduleBreakRequest;
      id?: string;
    }) => saveScheduleBreak(payload, id),
    onSuccess: () => {
      setBreakDraft(null);
      setEditingBreakId(null);
      setEditorError(null);
      refreshSchedule();
    },
    onError: (error) => setEditorError(error),
  });
  const deleteBreakMutation = useMutation({
    mutationFn: deleteScheduleBreak,
    onSuccess: () => {
      setBreakDraft(null);
      setEditingBreakId(null);
      refreshSchedule();
    },
    onError: (error) => setEditorError(error),
  });

  function newClassDraft(dayOfWeek = 1, startsAt = '09:00') {
    if (!selectedSemester) return;
    setBreakDraft(null);
    setEditingBreakId(null);
    setEditingSeriesId(null);
    setClassDraft({
      offeringId: '',
      resourceId: '',
      professorUserId: '',
      title: 'Class session',
      startsOn: selectedSemester.startsOn,
      endsOn: selectedSemester.endsOn,
      dayOfWeek,
      startsAt,
      endsAt: timeFromMinutes(minutes(startsAt) + 60),
    });
    setEditorError(null);
  }

  function editSeries(item: ScheduleSeriesResponse) {
    const { id, ...payload } = item;
    setBreakDraft(null);
    setEditingBreakId(null);
    setClassDraft(payload);
    setEditingSeriesId(id);
    setEditorError(null);
  }

  function newBreakDraft(dayOfWeek = 1, startsAt = '12:00') {
    if (!selectedSemester) return;
    setClassDraft(null);
    setEditingSeriesId(null);
    setBreakDraft({
      semesterId,
      title: 'Break',
      startsOn: selectedSemester.startsOn,
      endsOn: selectedSemester.endsOn,
      dayOfWeek,
      startsAt,
      endsAt: timeFromMinutes(minutes(startsAt) + 30),
    });
    setEditingBreakId(null);
    setEditorError(null);
  }

  function editBreak(item: ScheduleBreakResponse) {
    const { id, ...payload } = item;
    setClassDraft(null);
    setEditingSeriesId(null);
    setBreakDraft(payload);
    setEditingBreakId(id);
    setEditorError(null);
  }

  function moveBlock(
    dragged: DraggedBlock,
    targetDay: number,
    targetTime: string,
  ) {
    if (dragged.kind === 'class') {
      const current = series.find((item) => item.id === dragged.id);
      if (!current) return;
      const duration = minutes(current.endsAt) - minutes(current.startsAt);
      const start = minutes(targetTime);
      const startsAt = timeFromMinutes(
        Math.min(start, GRID_END_MINUTES - duration),
      );
      const { id, ...payload } = current;
      saveClassMutation.mutate({
        id,
        payload: {
          ...payload,
          dayOfWeek: targetDay,
          startsAt,
          endsAt: timeFromMinutes(minutes(startsAt) + duration),
        },
      });
    } else {
      const current = breaks.find((item) => item.id === dragged.id);
      if (!current) return;
      const duration = minutes(current.endsAt) - minutes(current.startsAt);
      const start = timeFromMinutes(
        Math.min(minutes(targetTime), GRID_END_MINUTES - duration),
      );
      const { id, ...payload } = current;
      saveBreakMutation.mutate({
        id,
        payload: {
          ...payload,
          dayOfWeek: targetDay,
          startsAt: start,
          endsAt: timeFromMinutes(minutes(start) + duration),
        },
      });
    }
  }

  const loading =
    semestersQuery.isLoading ||
    (Boolean(semesterId) &&
      (offeringsQuery.isLoading ||
        resourcesQuery.isLoading ||
        usersQuery.isLoading ||
        seriesQuery.isLoading ||
        breaksQuery.isLoading));
  const failedQuery = ([
    ['semester list', semestersQuery.error],
    ['course offerings', offeringsQuery.error],
    ['rooms and labs', resourcesQuery.error],
    ['instructors', usersQuery.error],
    ['weekly classes', seriesQuery.error],
    ['breaks', breaksQuery.error],
  ] as const).find(([, error]) => error);
  const loadError = failedQuery?.[1] ?? null;
  const displayedError = editorError ?? loadError;
  const normalizedError = displayedError
    ? normalizeApiError(displayedError)
    : null;

  return (
    <section className="glass-panel space-y-5 rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-technical text-[10px] tracking-[0.12em] text-(--accent-mist) uppercase">
            SEMESTER · COURSE · ROOM · INSTRUCTOR
          </p>
          <h2 className="font-display mt-1 text-2xl font-medium text-white">
            Weekly timetable
          </h2>
          <p className="mt-1 text-sm text-(--text-secondary)">
            Add recurring classes and break blocks, then drag them to another day
            or time. Every weekly occurrence is checked for room, instructor,
            student, reservation, and break conflicts.
          </p>
        </div>
        <label className="min-w-60">
          <span className="font-technical mb-1 block text-[10px] tracking-widest text-(--text-secondary) uppercase">
            Semester
          </span>
          <select
            aria-label="Timetable semester"
            value={semesterId}
            onChange={(event) => {
              setSemesterId(event.target.value);
              setClassDraft(null);
              setBreakDraft(null);
              setEditingSeriesId(null);
              setEditingBreakId(null);
              setEditingBreakId(null);
            }}
            className="w-full rounded-xl border border-white/15 bg-[#0e1c23] px-3 py-2 text-sm text-white"
          >
            <option value="">Select a semester…</option>
            {semesters.map((semester) => (
              <option key={semester.id} value={semester.id}>
                {semesterLabel(semester)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {displayedError ? (
        <div role="alert" className="rounded-xl border border-[#f0836d]/40 bg-[#361613]/75 p-3 text-sm text-[#ffd7ce]">
          <p className="font-semibold">
            {editorError
              ? 'The schedule change could not be saved.'
              : `Could not load ${String(failedQuery?.[0] ?? 'schedule data')}.`}
          </p>
          <p className="mt-1">{normalizedError?.message}</p>
          {normalizedError?.requestId ? (
            <p className="mt-1 font-technical text-xs text-[#ffd7ce]/75">
              Support reference: {normalizedError.requestId}
            </p>
          ) : null}
          {editorError ? (
            <p className="mt-1 text-xs text-[#ffd7ce]/80">
              Your entries are still here. Correct anything needed and try again.
            </p>
          ) : null}
        </div>
      ) : null}
      {loading ? (
        <p className="text-sm text-(--text-secondary)">Loading timetable…</p>
      ) : null}
      {!loading && !loadError && !semesterId ? (
        <div className="rounded-xl border border-white/10 bg-white/3 p-4 text-sm text-(--text-secondary)">
          Create a semester in the Academic Catalogue before scheduling classes.
        </div>
      ) : null}

      {selectedSemester ? (
        <>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => newClassDraft()}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#0b141a]"
            >
              <CalendarClock className="h-4 w-4" aria-hidden="true" />
              Add weekly class
            </button>
            <button
              type="button"
              onClick={() => newBreakDraft()}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-4 py-2 text-sm font-medium text-white hover:bg-white/10"
            >
              <Coffee className="h-4 w-4" aria-hidden="true" />
              Add break
            </button>
          </div>

          {classDraft ? (
            <form
              className="grid gap-3 rounded-xl border border-white/15 bg-black/20 p-4 sm:grid-cols-2 lg:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!classDraft.offeringId || !classDraft.resourceId || !classDraft.professorUserId) {
                  setEditorError('Choose a course, an available room or lab, and an assigned instructor.');
                  return;
                }
                saveClassMutation.mutate({
                  payload: classDraft,
                  id: editingSeriesId ?? undefined,
                });
              }}
            >
              <h3 className="font-display text-lg text-white sm:col-span-2 lg:col-span-4">
                {editingSeriesId ? 'Edit weekly class' : 'New weekly class'}
              </h3>
              <label className="text-xs text-(--text-secondary)">
                Course and section
                <select
                  aria-label="Weekly class offering"
                  value={classDraft.offeringId}
                  onChange={(event) => {
                    const offering = offerings.find(
                      (item) => item.id === event.target.value,
                    );
                    setClassDraft({
                      ...classDraft,
                      offeringId: event.target.value,
                      professorUserId: offering?.professorIds[0] ?? '',
                    });
                  }}
                  required
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0e1c23] px-3 py-2 text-white"
                >
                  <option value="">Select offering…</option>
                  {offerings.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.courseCode} · {item.courseTitle} · Sec {item.sectionCode}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-(--text-secondary)">
                Room or lab
                <select
                  aria-label="Weekly class room"
                  value={classDraft.resourceId}
                  onChange={(event) =>
                    setClassDraft({ ...classDraft, resourceId: event.target.value })
                  }
                  required
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0e1c23] px-3 py-2 text-white"
                >
                  <option value="">Select available room/lab…</option>
                  {resources.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.code} · {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-(--text-secondary)">
                Instructor
                <select
                  aria-label="Weekly class instructor"
                  value={classDraft.professorUserId}
                  onChange={(event) =>
                    setClassDraft({
                      ...classDraft,
                      professorUserId: event.target.value,
                    })
                  }
                  required
                  disabled={!classDraft.offeringId}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0e1c23] px-3 py-2 text-white"
                >
                  <option value="">Select instructor…</option>
                  {(offeringById.get(classDraft.offeringId)?.professorIds ?? []).map(
                    (id) => (
                      <option key={id} value={id}>
                        {userById.get(id) ?? id}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label className="text-xs text-(--text-secondary)">
                Session title
                <input
                  aria-label="Weekly class title"
                  value={classDraft.title}
                  onChange={(event) =>
                    setClassDraft({ ...classDraft, title: event.target.value })
                  }
                  required
                  maxLength={160}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-white/4 px-3 py-2 text-white"
                />
              </label>
              <label className="text-xs text-(--text-secondary)">
                Day
                <select
                  aria-label="Weekly class day"
                  value={classDraft.dayOfWeek}
                  onChange={(event) =>
                    setClassDraft({
                      ...classDraft,
                      dayOfWeek: Number(event.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0e1c23] px-3 py-2 text-white"
                >
                  {DAYS.map((day) => (
                    <option key={day.value} value={day.value}>
                      {day.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-(--text-secondary)">
                Starts
                <input
                  aria-label="Weekly class starts"
                  type="time"
                  step={1800}
                  value={classDraft.startsAt}
                  onChange={(event) =>
                    setClassDraft({ ...classDraft, startsAt: event.target.value })
                  }
                  required
                  className="mt-1 w-full rounded-lg border border-white/15 bg-white/4 px-3 py-2 text-white"
                />
              </label>
              <label className="text-xs text-(--text-secondary)">
                Ends
                <input
                  aria-label="Weekly class ends"
                  type="time"
                  step={1800}
                  value={classDraft.endsAt}
                  onChange={(event) =>
                    setClassDraft({ ...classDraft, endsAt: event.target.value })
                  }
                  required
                  className="mt-1 w-full rounded-lg border border-white/15 bg-white/4 px-3 py-2 text-white"
                />
              </label>
              <p className="text-xs text-(--text-secondary) sm:col-span-2 lg:col-span-4">
                Repeats every {dayName(classDraft.dayOfWeek)} from{' '}
                {classDraft.startsOn} through {classDraft.endsOn}.
              </p>
              <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
                <button
                  type="submit"
                  disabled={saveClassMutation.isPending}
                  className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#0b141a] disabled:opacity-50"
                >
                  {saveClassMutation.isPending
                    ? 'Saving…'
                    : editingSeriesId
                      ? 'Save class'
                      : 'Schedule every week'}
                </button>
                {editingSeriesId ? (
                  <button
                    type="button"
                    disabled={cancelClassMutation.isPending}
                    onClick={() => cancelClassMutation.mutate(editingSeriesId)}
                    className="rounded-lg border border-[#f0836d]/40 px-4 py-2 text-sm text-[#ffd7ce]"
                  >
                    Cancel this series
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setClassDraft(null);
                    setEditingSeriesId(null);
                    setEditorError(null);
                  }}
                  className="rounded-lg border border-white/15 px-4 py-2 text-sm text-white"
                >
                  Close
                </button>
              </div>
            </form>
          ) : null}

          {breakDraft ? (
            <form
              className="grid gap-3 rounded-xl border border-amber-300/20 bg-amber-400/4 p-4 sm:grid-cols-2 lg:grid-cols-5"
              onSubmit={(event) => {
                event.preventDefault();
                saveBreakMutation.mutate({
                  payload: breakDraft,
                  id: editingBreakId ?? undefined,
                });
              }}
            >
              <h3 className="font-display text-lg text-white sm:col-span-2 lg:col-span-5">
                {editingBreakId ? 'Edit weekly break' : 'Add a weekly break'}
              </h3>
              <label className="text-xs text-(--text-secondary)">
                Break name
                <input
                  aria-label="Break title"
                  value={breakDraft.title}
                  onChange={(event) =>
                    setBreakDraft({ ...breakDraft, title: event.target.value })
                  }
                  required
                  maxLength={120}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-white/4 px-3 py-2 text-white"
                />
              </label>
              <label className="text-xs text-(--text-secondary)">
                Day
                <select
                  aria-label="Break day"
                  value={breakDraft.dayOfWeek}
                  onChange={(event) =>
                    setBreakDraft({
                      ...breakDraft,
                      dayOfWeek: Number(event.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0e1c23] px-3 py-2 text-white"
                >
                  {DAYS.map((day) => (
                    <option key={day.value} value={day.value}>
                      {day.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-(--text-secondary)">
                Starts
                <input
                  aria-label="Break starts"
                  type="time"
                  step={1800}
                  value={breakDraft.startsAt}
                  onChange={(event) =>
                    setBreakDraft({ ...breakDraft, startsAt: event.target.value })
                  }
                  required
                  className="mt-1 w-full rounded-lg border border-white/15 bg-white/4 px-3 py-2 text-white"
                />
              </label>
              <label className="text-xs text-(--text-secondary)">
                Ends
                <input
                  aria-label="Break ends"
                  type="time"
                  step={1800}
                  value={breakDraft.endsAt}
                  onChange={(event) =>
                    setBreakDraft({ ...breakDraft, endsAt: event.target.value })
                  }
                  required
                  className="mt-1 w-full rounded-lg border border-white/15 bg-white/4 px-3 py-2 text-white"
                />
              </label>
              <div className="flex items-end gap-2">
                <button
                  type="submit"
                  disabled={saveBreakMutation.isPending}
                  className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#0b141a] disabled:opacity-50"
                >
                  {editingBreakId ? 'Save break' : 'Add break'}
                </button>
                {editingBreakId ? (
                  <button
                    type="button"
                    disabled={deleteBreakMutation.isPending}
                    onClick={() => deleteBreakMutation.mutate(editingBreakId)}
                    className="rounded-lg border border-[#f0836d]/40 px-4 py-2 text-sm text-[#ffd7ce]"
                  >
                    Remove break
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setBreakDraft(null);
                    setEditingBreakId(null);
                  }}
                  className="rounded-lg border border-white/15 px-4 py-2 text-sm text-white"
                >
                  Close
                </button>
              </div>
              <p className="text-xs text-(--text-secondary) sm:col-span-2 lg:col-span-5">
                Repeats every {dayName(breakDraft.dayOfWeek)} from{' '}
                {breakDraft.startsOn} through {breakDraft.endsOn}.
              </p>
            </form>
          ) : null}

          <div className="overflow-x-auto rounded-xl border border-white/10">
            <div className="min-w-270">
              <div className="grid grid-cols-[64px_repeat(7,minmax(130px,1fr))] border-b border-white/10 bg-black/15">
                <div className="p-3 text-xs text-white/40">TIME</div>
                {DAYS.map((day) => (
                  <div
                    key={day.value}
                    className="border-l border-white/10 px-2 py-3 text-center text-xs font-semibold text-white"
                  >
                    {day.label}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-[64px_repeat(7,minmax(130px,1fr))]">
                <div className="relative" style={{ height: `${((GRID_END_MINUTES - GRID_START_MINUTES) / SLOT_MINUTES) * SLOT_HEIGHT}px` }}>
                  {Array.from(
                    { length: (GRID_END_MINUTES - GRID_START_MINUTES) / 60 + 1 },
                    (_, index) => {
                      const hour = GRID_START_MINUTES + index * 60;
                      return (
                        <span
                          key={hour}
                          className="absolute right-2 -translate-y-1/2 text-[10px] text-white/50"
                          style={{ top: `${index * 2 * SLOT_HEIGHT}px` }}
                        >
                          {String(Math.floor(hour / 60)).padStart(2, '0')}:00
                        </span>
                      );
                    },
                  )}
                </div>
                {DAYS.map((day) => {
                  const daySeries = series.filter(
                    (item) => item.dayOfWeek === day.value,
                  );
                  const dayBreaks = breaks.filter(
                    (item) => item.dayOfWeek === day.value,
                  );
                  return (
                    <div
                      key={day.value}
                      data-testid={`timetable-day-${day.value}`}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        const raw = event.dataTransfer.getData('text/plain');
                        if (!raw) return;
                        const dragged = parseDraggedBlock(raw);
                        if (!dragged) return;
                        const rect = event.currentTarget.getBoundingClientRect();
                        const clientY = Number(event.clientY);
                        const slot = Math.max(
                          0,
                          Math.min(
                            (GRID_END_MINUTES - GRID_START_MINUTES) / SLOT_MINUTES - 1,
                            Math.floor(
                              ((Number.isFinite(clientY) ? clientY : rect.top) -
                                rect.top) /
                                SLOT_HEIGHT,
                            ),
                          ),
                        );
                        moveBlock(
                          dragged,
                          day.value,
                          timeFromMinutes(
                            GRID_START_MINUTES + slot * SLOT_MINUTES,
                          ),
                        );
                      }}
                      className="relative border-l border-white/10"
                      style={{
                        height: `${((GRID_END_MINUTES - GRID_START_MINUTES) / SLOT_MINUTES) * SLOT_HEIGHT}px`,
                        backgroundImage:
                          'linear-gradient(to bottom, rgba(255,255,255,.09) 1px, transparent 1px)',
                        backgroundSize: `100% ${SLOT_HEIGHT}px`,
                      }}
                    >
                      {daySeries.map((item) => {
                        const offering = offeringById.get(item.offeringId);
                        const resource = resourceById.get(item.resourceId);
                        const top =
                          ((minutes(item.startsAt) - GRID_START_MINUTES) /
                            SLOT_MINUTES) *
                          SLOT_HEIGHT;
                        const height =
                          ((minutes(item.endsAt) - minutes(item.startsAt)) /
                            SLOT_MINUTES) *
                          SLOT_HEIGHT;
                        const compact = height < 56;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            draggable
                            onDragStart={(event) => {
                              event.dataTransfer.setData(
                                'text/plain',
                                `class:${item.id}`,
                              );
                              event.dataTransfer.effectAllowed = 'move';
                            }}
                            onClick={() => editSeries(item)}
                            aria-label={`${offering?.courseCode ?? 'Class'} with ${userById.get(item.professorUserId) ?? 'instructor'} in ${resource?.code ?? 'room'}, ${day.label} ${displayTime(item.startsAt)} to ${displayTime(item.endsAt)}`}
                            className={`timetable-event absolute left-1 right-1 z-10 overflow-hidden rounded-lg border border-teal-200/30 bg-[#17645d]/95 text-left text-white shadow-lg hover:bg-[#1b766c] ${compact ? 'px-1 py-0' : 'p-2'}`}
                            style={{ top: `${top}px`, height: `${height}px` }}
                            title={`${item.startsOn} through ${item.endsOn} · ${displayTime(item.startsAt)}–${displayTime(item.endsAt)}`}
                          >
                            <span className={`block truncate font-bold ${compact ? 'text-[10px] leading-3' : 'text-[11px]'}`}>
                              {offering?.courseCode ?? 'Course'} · Sec{' '}
                              {offering?.sectionCode ?? ''}
                            </span>
                            {!compact ? (
                              <span className="block truncate text-[10px] text-white/85">
                                {item.title}
                              </span>
                            ) : null}
                            <span className={`block truncate text-[9px] text-white/75 ${compact ? 'leading-3' : 'mt-1'}`}>
                              {displayTime(item.startsAt)}–{displayTime(item.endsAt)}
                            </span>
                            {!compact ? (
                              <span className="block truncate text-[9px] text-white/70">
                                {userById.get(item.professorUserId) ?? 'Instructor'} ·{' '}
                                {resource?.code ?? 'Room / lab'}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                      {dayBreaks.map((item) => {
                        const top =
                          ((minutes(item.startsAt) - GRID_START_MINUTES) /
                            SLOT_MINUTES) *
                          SLOT_HEIGHT;
                        const height =
                          ((minutes(item.endsAt) - minutes(item.startsAt)) /
                            SLOT_MINUTES) *
                          SLOT_HEIGHT;
                        const compact = height < 40;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            draggable
                            onDragStart={(event) => {
                              event.dataTransfer.setData(
                                'text/plain',
                                `break:${item.id}`,
                              );
                              event.dataTransfer.effectAllowed = 'move';
                            }}
                            onClick={() => editBreak(item)}
                            aria-label={`${item.title}, ${day.label} ${displayTime(item.startsAt)} to ${displayTime(item.endsAt)}`}
                            className={`timetable-event absolute left-1 right-1 z-20 overflow-hidden rounded-lg border border-amber-200/30 bg-[#75521e]/95 text-left text-white shadow-lg hover:bg-[#896127] ${compact ? 'px-1 py-0' : 'p-2'}`}
                            style={{ top: `${top}px`, height: `${height}px` }}
                            title={`${item.startsOn} through ${item.endsOn} · ${displayTime(item.startsAt)}–${displayTime(item.endsAt)}`}
                          >
                            <span className={`flex items-center gap-1 truncate font-bold ${compact ? 'text-[9px] leading-3' : 'text-[11px]'}`}>
                              {!compact ? <Coffee className="h-3 w-3 shrink-0" aria-hidden="true" /> : null}
                              {item.title}
                            </span>
                            {!compact ? (
                              <span className="block truncate text-[9px] text-white/75">
                                {displayTime(item.startsAt)}–{displayTime(item.endsAt)}
                              </span>
                            ) : null}
                            <span className="sr-only">
                              {item.startsOn} through {item.endsOn}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-(--text-secondary)">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-[#17645d]" />
              Weekly class
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-[#75521e]" />
              Break block
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
              Drag a block to change its day/time; click to edit details.
            </span>
            <button
              type="button"
              onClick={() => {
                void semestersQuery.refetch();
                if (semesterId) {
                  void seriesQuery.refetch();
                  void breaksQuery.refetch();
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-white hover:bg-white/10"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Refresh
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}
