/**
 * @file portalHelpers.ts
 * @description Shared utility helpers for all Ithuteng Extra Lessons portals and role dashboards.
 * Provides collection deduplication, timetable day/time sorting, feedback timestamp parsing,
 * and educator lookup helpers used across Admin, Teacher, Parent, and Learner pages.
 */

import type { DirectoryMember, ParentFeedback, Subject, TimetableSlot } from '../../types/lms';

/**
 * Merges multiple entity arrays by `id`, preferring later entries when duplicates exist.
 */
export function mergeById<T extends { id: string }>(...lists: T[][]): T[] {
  const map = new Map<string, T>();
  for (const list of lists) {
    for (const item of list) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

/**
 * Extracts a numeric epoch millisecond timestamp from a ParentFeedback record for chronological sorting.
 */
export function getFeedbackTimeMs(fb: ParentFeedback): number {
  const c = fb.createdAt as { toMillis?: () => number; seconds?: number } | string | undefined;
  if (c && typeof c === 'object') {
    if (typeof c.toMillis === 'function') return c.toMillis();
    if (typeof c.seconds === 'number') return c.seconds * 1000;
  }
  if (typeof c === 'string') {
    const parsed = Date.parse(c);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const match = fb.id.match(/(\d{10,13})/);
  return match ? Number(match[1]) : 0;
}

/**
 * Resolves the assigned teacher's display name for a given grade and subject.
 */
export function findSubjectTeacher(
  directory: DirectoryMember[],
  grade: string | undefined,
  subjectId: string,
  subj?: Subject
): string {
  const exactTeacher = directory.find(
    (d) =>
      (d.role === 'teacher' || d.role === 'admin') &&
      d.teachingAssignments?.some(
        (a) => a.subjectId === subjectId && (!grade || a.grade === grade)
      )
  );
  if (exactTeacher) return exactTeacher.fullName;

  const teacherUids = subj?.teacherUids ?? [];
  if (teacherUids.length > 0) {
    const fallback = directory.find(
      (d) =>
        teacherUids.includes(d.id) ||
        Boolean(d.authUid && teacherUids.includes(d.authUid))
    );
    if (fallback) return fallback.fullName;
  }
  return 'Assigned Educator';
}

const WEEKDAY_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Returns a sorted copy of timetable slots ordered by weekday (Mon–Sat) then start time.
 */
export function sortTimetableSlots(slots: TimetableSlot[]): TimetableSlot[] {
  return [...slots].sort((a, b) => {
    const dayDiff = WEEKDAY_ORDER.indexOf(a.dayOfWeek) - WEEKDAY_ORDER.indexOf(b.dayOfWeek);
    return dayDiff !== 0 ? dayDiff : a.startTime.localeCompare(b.startTime);
  });
}

/**
 * Finds the directory entry matching the currently signed-in user profile.
 */
export function findMyDirectoryRecord(
  directory: DirectoryMember[],
  uid: string,
  email?: string
): DirectoryMember | null {
  return (
    directory.find(
      (d) =>
        d.authUid === uid ||
        d.id === uid ||
        (email && d.email?.toLowerCase() === email.toLowerCase())
    ) ?? null
  );
}
