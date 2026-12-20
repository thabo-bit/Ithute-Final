/**
 * @file AdminDashboardPage.tsx
 * @description Administrator Control Centre dashboard page for Ithuteng Extra Lessons.
 * Displays centre-wide KPIs (learners, teachers, parents, study groups, outstanding fees),
 * academic health alerts, parent performance feedback, study task assignment & homework tracker,
 * audit activity logs, announcements, weekly schedule overview, and upcoming calendar activities.
 */

import React, { useMemo, useState } from 'react';
import {
  Users,
  BookOpen,
  ClipboardCheck,
  Wallet,
  Sparkles,
  CheckCircle2,
  Plus,
  Trash2,
  MessageSquareHeart,
} from 'lucide-react';
import type { ParentFeedback } from '../../types/lms';
import type { RoleDashboardProps } from '../shared/PortalWorkspaceProps';
import { getFeedbackTimeMs, sortTimetableSlots } from '../shared/portalHelpers';

export function AdminDashboardPage(props: RoleDashboardProps) {
  const {
    profile,
    subjects,
    directory,
    groups,
    submissions,
    events,
    announcements,
    fees,
    studyPlan,
    auditLogs,
    parentFeedback = [],
    timetableSlots = [],
    curriculumConfig,
    onNavigate,
    onAddStudyTask,
    onToggleStudyTask,
    onDeleteStudyTask,
  } = props;

  const [taskTitle, setTaskTitle] = useState('');
  const [taskSubject, setTaskSubject] = useState(subjects[0]?.id ?? '');
  const [taskDate] = useState('2026-12-18');
  const [adminTaskLearnerFilter, setAdminTaskLearnerFilter] = useState<string>('ALL');
  const [adminAssignLearnerUid, setAdminAssignLearnerUid] = useState<string>('');

  const learners = useMemo(() => directory.filter((d) => d.role === 'learner'), [directory]);
  const teachers = useMemo(() => directory.filter((d) => d.role === 'teacher'), [directory]);
  const parents = useMemo(() => directory.filter((d) => d.role === 'parent'), [directory]);

  const sortedEvents = useMemo(
    () => [...events].sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [events]
  );

  const sortedTimetable = useMemo(() => sortTimetableSlots(timetableSlots), [timetableSlots]);

  const totalOutstandingZar = useMemo(
    () => fees.filter((f) => f.status !== 'paid').reduce((sum, f) => sum + f.amountZar, 0),
    [fees]
  );

  const avgScore = useMemo(() => {
    const graded = submissions.filter((s) => typeof s.percentage === 'number');
    if (graded.length === 0) return 0;
    return Math.round(graded.reduce((acc, s) => acc + (s.percentage ?? 0), 0) / graded.length);
  }, [submissions]);

  const pinnedAnnouncements = useMemo(() => announcements.slice(0, 3), [announcements]);
  const attentionLearners = submissions.filter((s) => (s.percentage ?? 100) < 50);

  return (
    <div className="space-y-6">
      {/* Welcome Hero */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#25A89A]">
            Ithuteng Extra Lessons · 1029 Kokotela ANC, Lawley 2
            {curriculumConfig?.activeTerm ? ` · ${curriculumConfig.activeTerm}` : ''}
          </p>
          <h1 className="font-display text-2xl font-bold text-[#26334A] mt-1">
            Administrator Control Centre
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Oversee Grade R–12 CAPS subjects, user provisioning, timetables, fees, and Gemini AI
            governance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('curriculum')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-[#26334A] text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-[#25A89A]" />
            <span>CAPS Curriculum ({subjects.length})</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('people')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-medium hover:bg-[#1D4687] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Manage Users & Groups</span>
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Learners', value: learners.length, icon: Users, color: '#2457A6' },
          { label: 'Teachers', value: teachers.length, icon: BookOpen, color: '#25A89A' },
          { label: 'Active Parents', value: parents.length, icon: Users, color: '#3B6FD8' },
          { label: 'Study Groups', value: groups.length, icon: ClipboardCheck, color: '#D97706' },
          {
            label: 'Outstanding Fees',
            value: `R${totalOutstandingZar.toLocaleString()}`,
            icon: Wallet,
            color: '#DC2626',
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{stat.label}</span>
                <Icon className="w-4 h-4" style={{ color: stat.color }} />
              </div>
              <p className="font-display text-2xl font-bold text-[#26334A] mt-2 tabular-nums">
                {stat.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Overall Performance & Attention */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display font-semibold text-base text-[#26334A]">
                  Platform Academic Health
                </h2>
                <p className="text-xs text-slate-500">
                  Average assessment score:{' '}
                  <span className="font-semibold text-[#2457A6] tabular-nums">{avgScore}%</span> ·{' '}
                  {submissions.length} total submissions
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('ai_center')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Open Gemini AI Hub</span>
              </button>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <h3 className="text-xs font-semibold text-slate-500 mb-3">
                Learners Requiring Additional Support (&lt; 50%)
              </h3>
              {attentionLearners.length === 0 ? (
                <p className="text-sm text-slate-500">
                  All recorded learners are performing above 50%.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {attentionLearners.map((s) => (
                    <div key={s.id} className="py-2.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-[#26334A]">{s.learnerName}</p>
                        <p className="text-xs text-slate-500">{s.assessmentTitle}</p>
                      </div>
                      <span className="text-sm font-semibold text-amber-700 tabular-nums">
                        {s.percentage ?? 0}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Parent Feedback & Performance Concerns */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquareHeart className="w-5 h-5 text-[#25A89A]" />
                <div>
                  <h2 className="font-display font-semibold text-base text-[#26334A]">
                    Parent Performance Feedback ({parentFeedback.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Direct alerts from parents about their child&apos;s academic progress.
                  </p>
                </div>
              </div>
              {(() => {
                const urgentCount = parentFeedback.filter(
                  (f) =>
                    f.satisfaction === 'needs_improvement' ||
                    f.satisfaction === 'speak_to_teacher'
                ).length;
                return urgentCount > 0 ? (
                  <span className="px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold shrink-0 tabular-nums">
                    {urgentCount} Attention Needed
                  </span>
                ) : null;
              })()}
            </div>
            {parentFeedback.length === 0 ? (
              <p className="text-sm text-slate-500">
                No parent satisfaction feedback submitted yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto pr-1">
                {[...parentFeedback]
                  .sort((a, b) => getFeedbackTimeMs(b) - getFeedbackTimeMs(a))
                  .slice(0, 10)
                  .map((fb) => {
                    const isUrgent =
                      fb.satisfaction === 'needs_improvement' ||
                      fb.satisfaction === 'speak_to_teacher';
                    const satLabels: Record<ParentFeedback['satisfaction'], string> = {
                      very_happy: 'Very Happy',
                      satisfied: 'Satisfied',
                      needs_improvement: 'Not Happy · Needs Improvement',
                      speak_to_teacher: 'Urgent · Speak to Teacher',
                    };
                    const timeMs = getFeedbackTimeMs(fb);
                    return (
                      <div key={fb.id} className="py-3 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#26334A]">
                            {fb.parentName || 'Parent'} → {fb.childName || 'Learner'}
                          </p>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                              isUrgent
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {satLabels[fb.satisfaction] || fb.satisfaction}
                          </span>
                        </div>
                        {fb.comment && (
                          <p className="text-xs text-slate-600 bg-[#F6F8FC] rounded-lg px-3 py-2">
                            “{fb.comment}”
                          </p>
                        )}
                        {timeMs > 0 && (
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {new Date(timeMs).toLocaleString()}
                          </p>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Students' Study Tasks & Homework Tracker */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-semibold text-base text-[#26334A]">
                  Students&rsquo; Study Tasks &amp; Homework ({studyPlan.length})
                </h2>
                <p className="text-xs text-slate-500">
                  {studyPlan.filter((t) => !t.completed).length} active tasks ·{' '}
                  {studyPlan.filter((t) => t.completed).length} completed across Foundation to FET
                </p>
              </div>
              <select
                value={adminTaskLearnerFilter}
                onChange={(e) => setAdminTaskLearnerFilter(e.target.value)}
                aria-label="Filter tasks by learner"
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white text-[#26334A]"
              >
                <option value="ALL">All Learners ({studyPlan.length})</option>
                {learners.map((l) => (
                  <option key={l.id} value={l.authUid || l.id}>
                    {l.fullName} ({l.grade})
                  </option>
                ))}
              </select>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const resolvedSubject =
                  taskSubject || subjects.find((s) => s.status === 'active')?.id || '';
                if (!taskTitle.trim() || !resolvedSubject) return;
                await onAddStudyTask(
                  taskTitle.trim(),
                  resolvedSubject,
                  taskDate,
                  adminAssignLearnerUid || learners[0]?.authUid || learners[0]?.id || profile.uid
                );
                setTaskTitle('');
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2"
            >
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Assign a study task to a learner..."
                className="sm:col-span-5 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:border-[#2457A6]"
              />
              <select
                value={adminAssignLearnerUid || learners[0]?.authUid || learners[0]?.id || ''}
                onChange={(e) => setAdminAssignLearnerUid(e.target.value)}
                aria-label="Assign task to learner"
                className="sm:col-span-3 rounded-xl border border-slate-200 px-2.5 py-2 text-xs bg-white"
              >
                {learners.length === 0 ? (
                  <option value={profile.uid}>Centre Task</option>
                ) : (
                  learners.map((l) => (
                    <option key={l.id} value={l.authUid || l.id}>
                      {l.fullName.split(' ')[0]} ({l.grade})
                    </option>
                  ))
                )}
              </select>
              <select
                value={taskSubject || subjects.find((s) => s.status === 'active')?.id || ''}
                onChange={(e) => setTaskSubject(e.target.value)}
                aria-label="Task subject"
                className="sm:col-span-2 rounded-xl border border-slate-200 px-2.5 py-2 text-xs bg-white"
              >
                {subjects
                  .filter((s) => s.status === 'active')
                  .slice(0, 24)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} · {s.name}
                    </option>
                  ))}
              </select>
              <button
                type="submit"
                className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#25A89A] text-white text-xs font-medium hover:bg-[#1E8E82] cursor-pointer"
              >
                Assign Task
              </button>
            </form>

            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto pr-1">
              {studyPlan
                .filter(
                  (item) =>
                    adminTaskLearnerFilter === 'ALL' || item.learnerUid === adminTaskLearnerFilter
                )
                .slice(0, 12)
                .map((item) => {
                  const learnerObj = learners.find(
                    (l) => l.id === item.learnerUid || l.authUid === item.learnerUid
                  );
                  const subjObj = subjects.find((s) => s.id === item.subjectId);
                  return (
                    <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => void onToggleStudyTask(item)}
                        className="flex items-start gap-2.5 text-left min-w-0 cursor-pointer"
                      >
                        <CheckCircle2
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            item.completed ? 'text-emerald-600' : 'text-slate-300'
                          }`}
                        />
                        <div className="min-w-0">
                          <p
                            className={`text-sm truncate ${
                              item.completed
                                ? 'line-through text-slate-400'
                                : 'text-[#26334A] font-medium'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {learnerObj
                              ? `${learnerObj.fullName} (${learnerObj.grade})`
                              : 'Centre Task'}
                            {subjObj ? ` · ${subjObj.name}` : ''}
                            {` · Due ${item.dueDate}`}
                            {item.priority === 'high' ? ' · High Priority' : ''}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteStudyTask(item.id)}
                        aria-label="Delete study task"
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Recent Audit Logs */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="font-display font-semibold text-base text-[#26334A]">
              Recent Platform Activity
            </h2>
            {auditLogs.length === 0 ? (
              <p className="text-sm text-slate-500">No administrative activity logged yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {auditLogs.slice(0, 6).map((log) => (
                  <div key={log.id} className="py-2.5 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#26334A]">{log.action}</p>
                      <p className="text-xs text-slate-500">
                        {log.actorName} · {log.target}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right column: Announcements, Upcoming Calendar & Weekly Schedule */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Recent Announcements
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('announcements')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>
            {pinnedAnnouncements.map((a) => (
              <div key={a.id} className="border-t border-slate-100 pt-3">
                <p className="text-sm font-semibold text-[#26334A]">{a.title}</p>
                <p className="text-xs text-slate-600 mt-1 line-clamp-2">{a.body}</p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Weekly Schedule Overview ({sortedTimetable.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('timetable')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                Full Timetable
              </button>
            </div>
            {sortedTimetable.length === 0 ? (
              <p className="text-sm text-slate-500">No timetable sessions scheduled yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {sortedTimetable.slice(0, 6).map((slot) => (
                  <div key={slot.id} className="py-2.5 flex items-center justify-between gap-3">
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
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Upcoming Activities ({sortedEvents.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                Calendar
              </button>
            </div>
            {sortedEvents.slice(0, 6).map((ev) => (
              <div
                key={ev.id}
                className="border-t border-slate-100 pt-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#26334A] truncate">{ev.title}</p>
                  <p className="text-xs text-slate-500">{ev.eventType}</p>
                </div>
                <span className="text-xs font-mono text-slate-600 tabular-nums shrink-0">
                  {ev.startDate}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
