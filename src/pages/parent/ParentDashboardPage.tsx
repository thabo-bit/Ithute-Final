/**
 * @file ParentDashboardPage.tsx
 * @description Parent Progress Portal dashboard page for Ithuteng Extra Lessons.
 * Enables parents and guardians to switch between linked children and review their child's
 * linked CAPS subjects, quiz average, lessons completed, attendance rate, outstanding fees,
 * upcoming schedule, fee reminders, school announcements, Lawley 2 campus gallery, and
 * direct parent satisfaction feedback notifications to Administrators and Teachers.
 */

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  Wallet,
  CheckCircle2,
  AlertCircle,
  MessageSquareHeart,
  Clock,
  BarChart3,
  Megaphone,
  Camera,
} from 'lucide-react';
import { CAMPUS_GALLERY_PHOTOS } from '../../components/Illustrations';
import { getPhaseForGrade } from '../../data/capsCurriculum';
import type { ParentFeedback } from '../../types/lms';
import type { RoleDashboardProps } from '../shared/PortalWorkspaceProps';
import { findMyDirectoryRecord, sortTimetableSlots } from '../shared/portalHelpers';

export function ParentDashboardPage(props: RoleDashboardProps) {
  const {
    profile,
    subjects,
    directory,
    lessons,
    lessonProgress,
    assessments,
    submissions,
    attendance,
    announcements,
    fees,
    timetableSlots = [],
    onNavigate,
    onSubmitParentFeedback,
  } = props;

  const learners = useMemo(() => directory.filter((d) => d.role === 'learner'), [directory]);
  const sortedTimetable = useMemo(() => sortTimetableSlots(timetableSlots), [timetableSlots]);

  const myDir = useMemo(
    () => findMyDirectoryRecord(directory, profile.uid, profile.email),
    [directory, profile.uid, profile.email]
  );

  const parentChildren = useMemo(() => {
    const myIds = new Set<string>([profile.uid]);
    if (myDir?.id) myIds.add(myDir.id);
    if (myDir?.authUid) myIds.add(myDir.authUid);
    const linked = new Set<string>([
      ...(profile.linkedChildUids ?? []),
      ...(myDir?.childIds ?? []),
    ]);
    return learners.filter(
      (l) =>
        linked.has(l.id) ||
        (l.authUid ? linked.has(l.authUid) : false) ||
        Boolean(l.parentIds && l.parentIds.some((pid) => myIds.has(pid)))
    );
  }, [learners, profile.uid, profile.linkedChildUids, myDir]);

  const [selectedChildId, setSelectedChildId] = useState<string>('');
  const activeChild =
    parentChildren.find((c) => c.id === selectedChildId) ?? parentChildren[0] ?? null;

  const [satisfaction, setSatisfaction] =
    useState<ParentFeedback['satisfaction']>('very_happy');
  const [parentComment, setParentComment] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [sendingFeedback, setSendingFeedback] = useState(false);

  const myIds = new Set<string>([profile.uid]);
  if (myDir?.id) myIds.add(myDir.id);
  if (myDir?.authUid) myIds.add(myDir.authUid);

  const activeChildIds = activeChild
    ? new Set<string>([activeChild.id, ...(activeChild.authUid ? [activeChild.authUid] : [])])
    : new Set<string>();

  const childSubjectIds = activeChild
    ? new Set<string>([
        ...(activeChild.subjectIds ?? []),
        ...(activeChild.homeLanguageId ? [activeChild.homeLanguageId] : []),
      ])
    : new Set<string>();

  const childSubjects = activeChild
    ? subjects.filter(
        (s) =>
          s.status === 'active' &&
          (childSubjectIds.size > 0
            ? childSubjectIds.has(s.id)
            : !activeChild.grade || (s.grades ?? []).includes(activeChild.grade))
      )
    : [];

  const childSubmissions = activeChild
    ? submissions.filter(
        (s) => activeChildIds.has(s.learnerUid) || s.learnerName === activeChild.fullName
      )
    : [];
  const childAttendance = activeChild
    ? attendance.filter(
        (a) =>
          activeChildIds.has(a.learnerUid) ||
          (a.learnerName &&
            a.learnerName.trim().toLowerCase() === activeChild.fullName.trim().toLowerCase())
      )
    : [];
  const childAttendedCount = childAttendance.filter((a) => {
    const st = (a.status || '').toLowerCase();
    return st === 'present' || st === 'late';
  }).length;
  const childAttendanceRate =
    childAttendance.length > 0
      ? Math.round((childAttendedCount / childAttendance.length) * 100)
      : 0;

  const childFees = activeChild
    ? fees.filter(
        (f) =>
          activeChildIds.has(f.learnerUid) ||
          (f.parentUids ?? []).some((pid) => myIds.has(pid))
      )
    : fees.filter((f) => (f.parentUids ?? []).some((pid) => myIds.has(pid)));

  const childCompletedProgress = activeChild
    ? lessonProgress.filter((lp) => lp.completed && activeChildIds.has(lp.learnerUid))
    : [];
  const childCompletedLessons = childCompletedProgress
    .map((lp) => ({
      progress: lp,
      lesson: lessons.find((l) => l.id === lp.lessonId),
      subject: subjects.find((s) => s.id === lp.subjectId),
    }))
    .filter((item) => Boolean(item.lesson || item.subject));

  const childPublishedQuizzes = activeChild
    ? assessments.filter((a) => {
        if (a.status !== 'published') return false;
        const matchesGrade = !activeChild.grade || !a.grade || a.grade === activeChild.grade;
        const matchesSubj =
          childSubjectIds.size === 0 || childSubjectIds.has(a.subjectId);
        return matchesGrade && matchesSubj;
      })
    : [];

  const childSchedule = activeChild
    ? sortedTimetable.filter((slot) => {
        const matchesGrade = !activeChild.grade || slot.grade === activeChild.grade;
        const matchesSubj =
          childSubjectIds.size === 0 || childSubjectIds.has(slot.subjectId);
        return matchesGrade && matchesSubj;
      })
    : [];

  const parentAnnouncements = announcements
    .filter((a) => a.targetAudience === 'all' || a.targetAudience === 'parents')
    .slice(0, 4);

  const childAvg =
    childSubmissions.length > 0
      ? Math.round(
          childSubmissions.reduce((acc, s) => acc + (s.percentage ?? 0), 0) /
            childSubmissions.length
        )
      : 0;

  const childFirstName = activeChild ? activeChild.fullName.split(' ')[0] : 'your child';

  return (
    <div className="space-y-6">
      {/* Header & Linked Child Profile */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#25A89A]">
              Parent Progress Portal · Ithuteng Extra Lessons
            </p>
            <h1 className="font-display text-2xl font-bold text-[#26334A] mt-1">
              Family Academic Overview
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Track your linked child&apos;s performance, schedule, quizzes, completed lessons,
              fees, and Lawley 2 updates.
            </p>
          </div>
          {parentChildren.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
              {parentChildren.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => setSelectedChildId(child.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    activeChild?.id === child.id
                      ? 'bg-white text-[#2457A6] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  {child.fullName} ({child.grade || 'CAPS'})
                </button>
              ))}
            </div>
          )}
        </div>

        {activeChild ? (
          <div className="bg-[#F6F8FC] border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#2457A6]">
                Linked Learner Profile
              </p>
              <p className="font-display font-bold text-base text-[#26334A]">
                {activeChild.fullName}{' '}
                <span className="text-xs font-medium text-slate-500">
                  ({activeChild.grade || 'Grade Pending'} ·{' '}
                  {activeChild.schoolPhase || getPhaseForGrade(activeChild.grade)} Phase
                  {activeChild.streamName ? ` · ${activeChild.streamName}` : ''})
                </span>
              </p>
              <p className="text-xs text-slate-600">
                Registered subjects ({childSubjects.length}):{' '}
                {childSubjects.length > 0
                  ? childSubjects.map((s) => s.name).join(', ')
                  : 'Awaiting subject assignment'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-medium hover:bg-[#1D4687] cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Child Analytics</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('timetable')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-[#26334A] hover:border-[#2457A6] cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5 text-[#25A89A]" />
                <span>Child Schedule</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-900">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <div>
              <p className="font-semibold">No Child Linked Yet</p>
              <p className="mt-0.5">
                Please ask the Ithuteng Administrator to link your learner&apos;s profile to your
                parent account in People &amp; Groups so their analytics, schedule, lessons, and
                quizzes appear here.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Child Metrics */}
      {activeChild && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs text-slate-500">Child Quiz Average</p>
            <p className="font-display text-2xl font-bold text-[#2457A6] mt-1 tabular-nums">
              {childAvg}%
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {childSubmissions.length} assessment{childSubmissions.length === 1 ? '' : 's'}{' '}
              submitted
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs text-slate-500">Lessons Completed</p>
            <p className="font-display text-2xl font-bold text-[#25A89A] mt-1 tabular-nums">
              {childCompletedLessons.length}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Completed by {childFirstName}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs text-slate-500">Attendance Rate</p>
            <p className="font-display text-2xl font-bold text-[#26334A] mt-1 tabular-nums">
              {childAttendance.length > 0 ? `${childAttendanceRate}%` : '—'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {childAttendance.length} session{childAttendance.length === 1 ? '' : 's'} logged
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs text-slate-500">Outstanding Fees</p>
            <p className="font-display text-2xl font-bold text-amber-700 mt-1 tabular-nums">
              R{childFees.filter((f) => f.status !== 'paid').reduce((a, f) => a + f.amountZar, 0)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {childFees.filter((f) => f.status !== 'paid').length} pending invoice(s)
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Quizzes & Assessments Status (Parent View Only) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-[#2457A6]" />
                <h2 className="font-display font-semibold text-base text-[#26334A]">
                  Quizzes for {activeChild ? activeChild.fullName : 'Your Child'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('assessments')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                Open Quizzes &amp; Marks
              </button>
            </div>
            {!activeChild || childPublishedQuizzes.length === 0 ? (
              <p className="text-sm text-slate-500">
                No active quizzes published for {activeChild ? `${activeChild.grade}` : 'your child'}{' '}
                yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {childPublishedQuizzes.slice(0, 6).map((q) => {
                  const subj = subjects.find((s) => s.id === q.subjectId);
                  const attempt = childSubmissions.find((s) => s.assessmentId === q.id);
                  return (
                    <div
                      key={q.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500">
                          {subj?.name ?? 'Subject'} · {q.grade} · Due {q.dueDate || 'Open'}
                        </p>
                        <p className="text-sm font-semibold text-[#26334A] truncate">{q.title}</p>
                      </div>
                      {attempt ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5 shrink-0 tabular-nums">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            Done: {attempt.finalScore ?? attempt.autoScore ?? 0}/{q.totalMarks} (
                            {attempt.percentage ?? 0}%)
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 shrink-0">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>Please remind {childFirstName} to do quiz</span>
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Lessons Completed by Child */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#25A89A]" />
                <h2 className="font-display font-semibold text-base text-[#26334A]">
                  Lessons Completed by {childFirstName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('subjects')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                Open Lessons &amp; Library
              </button>
            </div>
            {childCompletedLessons.length === 0 ? (
              <p className="text-sm text-slate-500">
                No completed lessons recorded yet for {activeChild?.fullName || 'this learner'}.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {childCompletedLessons.slice(0, 6).map(({ progress, lesson, subject }) => (
                  <div key={progress.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#26334A] truncate">
                        {lesson?.title || 'Completed Lesson'}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {subject?.name ?? 'Subject'}
                        {lesson?.topic ? ` · ${lesson.topic}` : ''}
                        {lesson?.grade ? ` · ${lesson.grade}` : ''}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Completed</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Assessment Results & Teacher Feedback */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Recent Marks &amp; Teacher Feedback
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                Full Analytics
              </button>
            </div>
            {childSubmissions.length === 0 ? (
              <p className="text-sm text-slate-500">No graded assessments recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {childSubmissions.map((sub) => (
                  <div key={sub.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#26334A]">{sub.assessmentTitle}</p>
                      <span className="text-sm font-bold text-[#2457A6] tabular-nums">
                        {sub.finalScore ?? sub.autoScore ?? 0}/{sub.totalMarks} (
                        {sub.percentage ?? 0}%)
                      </span>
                    </div>
                    {sub.teacherFeedback && (
                      <p className="text-xs text-slate-600">
                        Teacher note: “{sub.teacherFeedback}”
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          {/* Child Schedule / Timetable */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-[#2457A6]" />
                <h2 className="font-display font-semibold text-base text-[#26334A]">
                  {childFirstName}&apos;s Schedule
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('timetable')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                Calendar View
              </button>
            </div>
            {childSchedule.length === 0 ? (
              <p className="text-sm text-slate-500">
                No scheduled classes matched yet for {activeChild?.grade || 'this learner'}.
              </p>
            ) : (
              <div className="space-y-2.5">
                {childSchedule.slice(0, 5).map((slot) => (
                  <div
                    key={slot.id}
                    className="rounded-xl border border-slate-200 bg-[#F6F8FC] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#2457A6]">
                        {slot.dayOfWeek} · {slot.startTime}–{slot.endTime}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {slot.roomOrLink || 'Lawley 2'}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#26334A]">
                      {slot.subjectName ||
                        subjects.find((s) => s.id === slot.subjectId)?.name ||
                        'Extra Lesson'}
                    </p>
                    {slot.teacherName && (
                      <p className="text-xs text-slate-500">Educator: {slot.teacherName}</p>
                    )}
                    {slot.instructions && (
                      <p className="text-xs text-[#26334A] bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 mt-1">
                        Instructions: {slot.instructions}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Fee Reminders */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-amber-600" />
                <h2 className="font-display font-semibold text-base text-[#26334A]">
                  Fee Reminders &amp; Status
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('fees')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                View all
              </button>
            </div>
            {childFees.length === 0 ? (
              <p className="text-sm text-slate-500">No tuition invoices recorded yet.</p>
            ) : (
              childFees.slice(0, 4).map((fee) => (
                <div key={fee.id} className="border-t border-slate-100 pt-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-[#26334A]">{fee.description}</p>
                    <span className="text-sm font-bold tabular-nums text-[#26334A]">
                      R{fee.amountZar}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Due {fee.dueDate} · Status: {fee.status.toUpperCase()}
                  </p>
                  {fee.status !== 'paid' && fee.message && (
                    <p className="text-xs text-amber-800 bg-amber-50 rounded-lg px-3 py-2 mt-1">
                      {fee.message}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Announcements */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-[#25A89A]" />
                <h2 className="font-display font-semibold text-base text-[#26334A]">
                  School Announcements
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('announcements')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                All notices
              </button>
            </div>
            {parentAnnouncements.length === 0 ? (
              <p className="text-sm text-slate-500">No recent parent announcements.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {parentAnnouncements.map((ann) => (
                  <div key={ann.id} className="py-2.5 space-y-1">
                    <p className="text-sm font-semibold text-[#26334A]">{ann.title}</p>
                    <p className="text-xs text-slate-600 line-clamp-2">{ann.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Lawley 2 Campus Gallery */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-[#2457A6]" />
                <h2 className="font-display font-semibold text-base text-[#26334A]">
                  Lawley 2 Gallery
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('community')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                Open full gallery
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {CAMPUS_GALLERY_PHOTOS.slice(0, 4).map((photo, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onNavigate('community')}
                  className="group relative rounded-xl overflow-hidden border border-slate-200 aspect-[4/3] bg-slate-100 text-left cursor-pointer"
                >
                  <img
                    src={photo.src}
                    alt={photo.caption}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-900/80 to-transparent p-2">
                    <p className="text-[10px] font-medium text-white line-clamp-1">
                      {photo.caption}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Parent Satisfaction Survey */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <MessageSquareHeart className="w-5 h-5 text-[#25A89A]" />
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Are you happy with your child&apos;s progress?
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Submitting feedback sends an instant notification to the School Administrators and{' '}
              {childFirstName}&apos;s teachers.
            </p>
            {feedbackSent && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-3.5 py-2.5 text-xs">
                Thank you! Your feedback has been sent and notified both the Administrators and{' '}
                {childFirstName}&apos;s teachers.
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'very_happy', label: 'Very happy' },
                  { id: 'satisfied', label: 'Satisfied' },
                  { id: 'needs_improvement', label: 'Needs improvement' },
                  { id: 'speak_to_teacher', label: 'Speak to teacher' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSatisfaction(opt.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-medium border text-left transition-colors cursor-pointer ${
                    satisfaction === opt.id
                      ? 'border-[#2457A6] bg-[#EBF2FC] text-[#2457A6]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <textarea
              value={parentComment}
              onChange={(e) => setParentComment(e.target.value)}
              rows={3}
              placeholder="Add any comments or questions for the admin & teacher..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#2457A6]"
            />
            <button
              type="button"
              disabled={!activeChild || sendingFeedback}
              onClick={async () => {
                if (!activeChild) return;
                setSendingFeedback(true);
                setFeedbackSent(false);
                try {
                  await onSubmitParentFeedback(
                    activeChild.authUid || activeChild.id,
                    activeChild.fullName,
                    satisfaction,
                    parentComment
                  );
                  setParentComment('');
                  setFeedbackSent(true);
                } finally {
                  setSendingFeedback(false);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-medium hover:bg-[#1D4687] transition-colors cursor-pointer disabled:opacity-50"
            >
              {sendingFeedback ? 'Sending & Notifying Staff...' : 'Send Feedback to Admin & Teachers'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
