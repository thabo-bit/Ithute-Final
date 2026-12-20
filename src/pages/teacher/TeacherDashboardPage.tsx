/**
 * @file TeacherDashboardPage.tsx
 * @description Educator Workspace dashboard page for Ithuteng Extra Lessons teachers.
 * Displays assigned classes, learner and group KPIs, published lesson count, pending marking queue,
 * AI learning insights, study groups, and weekly teaching timetable.
 */

import React, { useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { MOTIVATIONAL_QUOTES } from '../../components/Illustrations';
import type { RoleDashboardProps } from '../shared/PortalWorkspaceProps';
import { findMyDirectoryRecord, sortTimetableSlots } from '../shared/portalHelpers';

export function TeacherDashboardPage(props: RoleDashboardProps) {
  const {
    profile,
    subjects,
    directory,
    groups,
    lessons,
    submissions,
    aiReports,
    timetableSlots = [],
    curriculumConfig,
    onNavigate,
  } = props;

  const [quote] = useState(
    () => MOTIVATIONAL_QUOTES[new Date().getDate() % MOTIVATIONAL_QUOTES.length]
  );

  const learners = useMemo(() => directory.filter((d) => d.role === 'learner'), [directory]);
  const sortedTimetable = useMemo(() => sortTimetableSlots(timetableSlots), [timetableSlots]);
  const pendingMarking = useMemo(
    () => submissions.filter((s) => s.status === 'submitted'),
    [submissions]
  );

  const myDir = useMemo(
    () => findMyDirectoryRecord(directory, profile.uid, profile.email),
    [directory, profile.uid, profile.email]
  );

  const myAssignments =
    profile.teachingAssignments && profile.teachingAssignments.length > 0
      ? profile.teachingAssignments
      : myDir?.teachingAssignments ?? [];

  const scopedLearners =
    myAssignments.length > 0
      ? learners.filter((l) =>
          myAssignments.some(
            (a) => l.grade === a.grade && (l.subjectIds ?? []).includes(a.subjectId)
          )
        )
      : learners;

  const scopedSubjectIds = new Set(myAssignments.map((a) => a.subjectId));
  const publishedLessons = lessons.filter(
    (l) => l.isPublished && (scopedSubjectIds.size === 0 || scopedSubjectIds.has(l.subjectId))
  );
  const scopedPendingMarking =
    scopedSubjectIds.size > 0
      ? pendingMarking.filter((sub) => scopedSubjectIds.has(sub.subjectId))
      : pendingMarking;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#25A89A]">
            Educator Workspace · Ithuteng Extra Lessons
            {curriculumConfig?.activeTerm ? ` · ${curriculumConfig.activeTerm}` : ''}
          </p>
          <h1 className="font-display text-2xl font-bold text-[#26334A] mt-1">
            Welcome, {profile.fullName}
          </h1>
          {myAssignments.length > 0 ? (
            <p className="text-xs font-medium text-[#2457A6] mt-1">
              Assigned classes:{' '}
              {myAssignments
                .map(
                  (a) =>
                    `${a.grade} ${
                      a.subjectName ||
                      subjects.find((s) => s.id === a.subjectId)?.name ||
                      a.subjectId
                    }`
                )
                .join(' · ')}
            </p>
          ) : (
            <p className="text-sm text-slate-600 mt-1">“{quote}”</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('subjects')}
            className="px-4 py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-medium hover:bg-[#1D4687] cursor-pointer"
          >
            Upload Lesson
          </button>
          <button
            type="button"
            onClick={() => onNavigate('assessments')}
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-[#26334A] text-sm font-medium hover:bg-slate-50 cursor-pointer"
          >
            Create Assessment
          </button>
          <button
            type="button"
            onClick={() => onNavigate('timetable')}
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-[#26334A] text-sm font-medium hover:bg-slate-50 cursor-pointer"
          >
            Timetable ({timetableSlots.length})
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Assigned Learners</p>
          <p className="font-display text-2xl font-bold text-[#2457A6] mt-1 tabular-nums">
            {scopedLearners.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">My Groups</p>
          <p className="font-display text-2xl font-bold text-[#25A89A] mt-1 tabular-nums">
            {groups.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Published Lessons</p>
          <p className="font-display text-2xl font-bold text-[#26334A] mt-1 tabular-nums">
            {publishedLessons.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Awaiting Marking</p>
          <p className="font-display text-2xl font-bold text-amber-600 mt-1 tabular-nums">
            {scopedPendingMarking.length}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* AI Learning Insights */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#2457A6]" />
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                AI Learning Insights
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ai_center')}
              className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
            >
              Run Deep Analysis
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {aiReports.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                Click “Run Deep Analysis” in Gemini AI Hub to generate data-backed insights for your
                classes.
              </p>
            ) : (
              aiReports.slice(0, 4).map((rep) => (
                <div key={rep.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#26334A]">{rep.targetName}</p>
                    <span className="text-xs font-medium text-amber-700">{rep.statusLabel}</span>
                  </div>
                  <p className="text-xs text-slate-600">{rep.summary}</p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Pending Marking & Groups */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Assignments Awaiting Marking
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('assessments')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                Open Queue
              </button>
            </div>
            {pendingMarking.length === 0 ? (
              <p className="text-sm text-slate-500">All submitted assessments have been marked.</p>
            ) : (
              pendingMarking.map((sub) => (
                <div
                  key={sub.id}
                  className="border-t border-slate-100 pt-3 flex items-center justify-between"
                >
                  <div>
                    <p className="text-sm font-medium text-[#26334A]">{sub.learnerName}</p>
                    <p className="text-xs text-slate-500">{sub.assessmentTitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('assessments')}
                    className="text-xs font-medium text-[#25A89A] hover:underline cursor-pointer"
                  >
                    Mark now
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h2 className="font-display font-semibold text-base text-[#26334A]">My Groups</h2>
            {groups.map((g) => (
              <div
                key={g.id}
                className="border-t border-slate-100 pt-3 flex items-center justify-between"
              >
                <div>
                  <p className="text-sm font-medium text-[#26334A]">{g.name}</p>
                  <p className="text-xs text-slate-500">{g.grade}</p>
                </div>
                <span className="text-xs text-slate-600 tabular-nums">
                  {g.learnerIds?.length ?? 0} learners
                </span>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Weekly Teaching Schedule ({sortedTimetable.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('timetable')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                Open Timetable
              </button>
            </div>
            {sortedTimetable.slice(0, 5).map((slot) => (
              <div
                key={slot.id}
                className="border-t border-slate-100 pt-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#26334A] truncate">
                    {slot.subjectName || slot.subjectId}
                  </p>
                  <p className="text-xs text-slate-500">
                    {slot.dayOfWeek} · {slot.grade} · {slot.roomOrLink || 'Lawley 2'}
                  </p>
                </div>
                <span className="text-xs font-mono text-[#25A89A] tabular-nums shrink-0">
                  {slot.startTime}–{slot.endTime}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
