/**
 * @file LearnerDashboardPage.tsx
 * @description Learner Dashboard page for Grade R–12 students at Ithuteng Extra Lessons.
 * Displays personalized motivational welcome, learning streak, completed lessons progress,
 * outstanding tuition alerts, registered CAPS subjects with assigned educator names,
 * upcoming quizzes/tests, interactive personal study planner, recent marks & earned badges,
 * anonymous subject leaderboard snapshot, weekly class timetable, upcoming school dates, and notices.
 */

import React, { useMemo, useState } from 'react';
import {
  Wallet,
  Award,
  Flame,
  Calendar,
  CheckCircle2,
  Trash2,
  AlertCircle,
  ArrowRight,
  PlayCircle,
  BookOpen,
  ClipboardCheck,
  Target,
  Layers,
  FileBarChart2,
  TrendingDown,
  Plus,
} from 'lucide-react';
import { MOTIVATIONAL_QUOTES, SubjectIllustration } from '../../components/Illustrations';
import { getPhaseForGrade } from '../../data/capsCurriculum';
import type { RoleDashboardProps } from '../shared/PortalWorkspaceProps';
import {
  findMyDirectoryRecord,
  findSubjectTeacher,
  sortTimetableSlots,
} from '../shared/portalHelpers';

export function LearnerDashboardPage(props: RoleDashboardProps) {
  const {
    profile,
    subjects,
    subjectStreams = [],
    directory,
    lessons,
    lessonProgress,
    assessments,
    submissions,
    events,
    announcements,
    fees,
    studyPlan,
    leaderboard,
    timetableSlots = [],
    onNavigate,
    onAddStudyTask,
    onToggleStudyTask,
    onDeleteStudyTask,
  } = props;

  const [quote] = useState(
    () => MOTIVATIONAL_QUOTES[new Date().getDate() % MOTIVATIONAL_QUOTES.length]
  );

  const [taskTitle, setTaskTitle] = useState('');
  const [taskSubject, setTaskSubject] = useState(subjects[0]?.id ?? '');
  const [taskDate, setTaskDate] = useState('2026-12-18');

  const studyMinutesKey = `ithuteng_study_minutes_${profile.uid}`;
  const [studyMinutesByDay, setStudyMinutesByDay] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(studyMinutesKey);
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });

  const todayKey = new Date().toISOString().slice(0, 10);
  const dailyGoalMinutes = 20;
  const todayMinutes = studyMinutesByDay[todayKey] ?? 0;
  const dailyProgressPct = Math.min(100, Math.round((todayMinutes / dailyGoalMinutes) * 100));

  const logStudyMinutes = (mins: number) => {
    setStudyMinutesByDay((prev) => {
      const next = { ...prev, [todayKey]: (prev[todayKey] ?? 0) + mins };
      try {
        localStorage.setItem(studyMinutesKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const weeklyStudyStats = useMemo(() => {
    const now = new Date();
    let thisWeek = 0;
    let prevBestWeek = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      thisWeek += studyMinutesByDay[d.toISOString().slice(0, 10)] ?? 0;
    }
    for (let w = 1; w <= 4; w++) {
      let sum = 0;
      for (let i = 0; i < 7; i++) {
        const d = new Date(now);
        d.setDate(now.getDate() - (w * 7 + i));
        sum += studyMinutesByDay[d.toISOString().slice(0, 10)] ?? 0;
      }
      if (sum > prevBestWeek) prevBestWeek = sum;
    }
    return { thisWeek, bestWeek: Math.max(thisWeek, prevBestWeek) };
  }, [studyMinutesByDay]);

  const sortedEvents = useMemo(
    () => [...events].sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [events]
  );
  const sortedTimetable = useMemo(() => sortTimetableSlots(timetableSlots), [timetableSlots]);
  const pinnedAnnouncements = useMemo(() => announcements.slice(0, 3), [announcements]);

  const myDir = useMemo(
    () => findMyDirectoryRecord(directory, profile.uid, profile.email),
    [directory, profile.uid, profile.email]
  );

  const learnerSubjects = useMemo(() => {
    const active = subjects.filter((s) => s.status !== 'inactive');
    const regIds = new Set<string>([
      ...(profile.subjectIds ?? []),
      ...(myDir?.subjectIds ?? []),
    ]);
    if (profile.homeLanguageId) regIds.add(profile.homeLanguageId);
    if (myDir?.homeLanguageId) regIds.add(myDir.homeLanguageId);
    if (regIds.size > 0) {
      return active.filter((s) => regIds.has(s.id));
    }
    const grade = profile.grade || myDir?.grade;
    if (grade) {
      return active.filter((s) => (s.grades ?? []).includes(grade));
    }
    return active;
  }, [subjects, profile.subjectIds, profile.homeLanguageId, profile.grade, myDir]);

  const homeLanguageSubject = useMemo(
    () => subjects.find((s) => s.id === profile.homeLanguageId) ?? null,
    [subjects, profile.homeLanguageId]
  );

  const learnerSubjectIds = new Set(learnerSubjects.map((s) => s.id));
  const learnerGrade = profile.grade || myDir?.grade || '';
  const learnerPhase = learnerGrade ? getPhaseForGrade(learnerGrade) : undefined;
  const hasExplicitSubjects = Boolean(
    (profile.subjectIds && profile.subjectIds.length > 0) ||
      profile.homeLanguageId ||
      (myDir?.subjectIds && myDir.subjectIds.length > 0) ||
      myDir?.homeLanguageId
  );

  const learnerScopedLessons = lessons.filter((l) => {
    const matchSubj = hasExplicitSubjects
      ? learnerSubjectIds.has(l.subjectId)
      : learnerSubjectIds.size === 0 || learnerSubjectIds.has(l.subjectId);
    const matchGrade = !learnerGrade || !l.grade || l.grade === learnerGrade;
    return matchSubj && matchGrade;
  });
  const learnerScopedLessonIds = new Set(learnerScopedLessons.map((l) => l.id));
  const myCompletedCount = lessonProgress.filter(
    (p) => p.completed && learnerScopedLessonIds.has(p.lessonId)
  ).length;

  const publishedAssessments = assessments.filter((a) => {
    if (a.status !== 'published') return false;
    const matchSubj = hasExplicitSubjects
      ? learnerSubjectIds.has(a.subjectId)
      : learnerSubjectIds.size === 0 || learnerSubjectIds.has(a.subjectId);
    const matchGrade = !learnerGrade || !a.grade || a.grade === learnerGrade;
    return matchSubj && matchGrade;
  });

  const myLearnerIds = new Set<string>([profile.uid]);
  if (myDir?.id) myLearnerIds.add(myDir.id);
  if (myDir?.authUid) myLearnerIds.add(myDir.authUid);

  const assessmentById = new Map(assessments.map((a) => [a.id, a]));
  const mySubmissions = submissions.filter((s) => {
    if (!myLearnerIds.has(s.learnerUid) || s.status === 'in_progress') return false;
    if (learnerSubjectIds.size > 0 && !learnerSubjectIds.has(s.subjectId)) return false;
    const asmtGrade = assessmentById.get(s.assessmentId)?.grade;
    if (learnerGrade && asmtGrade && asmtGrade !== learnerGrade) return false;
    return true;
  });
  const myLearnerFees = fees.filter((f) => myLearnerIds.has(f.learnerUid));
  const myOutstandingFees = myLearnerFees.filter((f) => f.status !== 'paid');
  const myOutstandingTotal = myOutstandingFees.reduce((sum, f) => sum + f.amountZar, 0);

  const myUpcomingSlots = sortedTimetable
    .filter(
      (slot) =>
        (!learnerGrade || slot.grade === learnerGrade) &&
        (!hasExplicitSubjects || learnerSubjectIds.has(slot.subjectId))
    )
    .slice(0, 4);

  const rankSnapshot = (() => {
    const bySubjAndUid = new Map<
      string,
      { subjectId: string; learnerUid: string; maskedName: string; averageScore: number }
    >();

    for (const entry of leaderboard) {
      if (learnerSubjectIds.size > 0 && !learnerSubjectIds.has(entry.subjectId)) continue;
      if (learnerGrade && entry.grade && entry.grade !== 'All' && entry.grade !== learnerGrade) {
        continue;
      }
      const canonUid = entry.learnerUid;
      bySubjAndUid.set(`${entry.subjectId}::${canonUid}`, {
        subjectId: entry.subjectId,
        learnerUid: canonUid,
        maskedName: entry.maskedName,
        averageScore: entry.averageScore,
      });
    }

    const myGrouped = new Map<string, number[]>();
    for (const sub of mySubmissions) {
      const pct =
        typeof sub.percentage === 'number'
          ? sub.percentage
          : sub.totalMarks > 0
          ? Math.round(((sub.finalScore ?? sub.autoScore ?? 0) / sub.totalMarks) * 100)
          : 0;
      const arr = myGrouped.get(sub.subjectId) || [];
      arr.push(pct);
      myGrouped.set(sub.subjectId, arr);
    }

    const canonicalMe = myDir?.authUid || profile.uid;
    myGrouped.forEach((scores, subjectId) => {
      const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      bySubjAndUid.set(`${subjectId}::${canonicalMe}`, {
        subjectId,
        learnerUid: canonicalMe,
        maskedName: profile.fullName,
        averageScore: avg,
      });
    });

    const subjectRanks: Array<{
      subjectName: string;
      myRank: number | null;
      total: number;
      myScore: number | null;
      topMaskedName: string;
      topScore: number;
    }> = [];

    for (const subj of learnerSubjects) {
      const entries = Array.from(bySubjAndUid.values())
        .filter((e) => e.subjectId === subj.id)
        .sort((a, b) => b.averageScore - a.averageScore);
      if (entries.length === 0) continue;
      const myIdx = entries.findIndex(
        (e) => myLearnerIds.has(e.learnerUid) || e.learnerUid === canonicalMe
      );
      subjectRanks.push({
        subjectName: subj.name,
        myRank: myIdx >= 0 ? myIdx + 1 : null,
        total: entries.length,
        myScore: myIdx >= 0 ? entries[myIdx].averageScore : null,
        topMaskedName: entries[0].maskedName,
        topScore: entries[0].averageScore,
      });
    }

    const withMine = subjectRanks.filter((r) => r.myRank !== null);
    if (withMine.length > 0) {
      return withMine.sort((a, b) => (a.myRank ?? 999) - (b.myRank ?? 999))[0];
    }
    return subjectRanks[0] ?? null;
  })();

  const learnerStreamName =
    profile.streamName ||
    subjectStreams.find((st) => st.id === profile.streamId)?.name ||
    myDir?.streamName ||
    '';

  const completedLessonIdSet = useMemo(
    () => new Set(lessonProgress.filter((p) => p.completed).map((p) => p.lessonId)),
    [lessonProgress]
  );

  const nextIncompleteLesson = useMemo(() => {
    const incomplete = learnerScopedLessons.filter((l) => !completedLessonIdSet.has(l.id));
    if (incomplete.length === 0) return learnerScopedLessons[0] ?? null;
    const high = incomplete.find((l) => l.priority === 'high');
    return high ?? incomplete[0];
  }, [learnerScopedLessons, completedLessonIdSet]);

  const weeklyPath = useMemo(() => {
    const videoLessons = learnerScopedLessons.filter(
      (l) => l.materialType === 'video' || Boolean(l.videoUrl && l.videoUrl.trim())
    );
    const readingLessons = learnerScopedLessons.filter(
      (l) => l.materialType !== 'video' && !(l.videoUrl && l.videoUrl.trim())
    );
    const videosDone = videoLessons.filter((l) => completedLessonIdSet.has(l.id)).length;
    const readingsDone = readingLessons.filter((l) => completedLessonIdSet.has(l.id)).length;
    const practiceDone = new Set(mySubmissions.map((s) => s.assessmentId)).size;
    const masteredDone = mySubmissions.filter((s) => (s.percentage ?? 0) >= 70).length;
    return [
      { label: 'Watch', done: videosDone, total: videoLessons.length, tab: 'subjects' as const },
      { label: 'Read', done: readingsDone, total: readingLessons.length, tab: 'subjects' as const },
      { label: 'Practice', done: practiceDone, total: publishedAssessments.length, tab: 'assessments' as const },
      { label: 'Mastered', done: masteredDone, total: Math.max(publishedAssessments.length, mySubmissions.length), tab: 'reports' as const },
    ];
  }, [learnerScopedLessons, completedLessonIdSet, mySubmissions, publishedAssessments]);

  const weakSpotSubjects = useMemo(() => {
    const grouped = new Map<string, number[]>();
    for (const sub of mySubmissions) {
      const pct =
        typeof sub.percentage === 'number'
          ? sub.percentage
          : sub.totalMarks > 0
          ? Math.round(((sub.finalScore ?? sub.autoScore ?? 0) / sub.totalMarks) * 100)
          : 0;
      const arr = grouped.get(sub.subjectId) ?? [];
      arr.push(pct);
      grouped.set(sub.subjectId, arr);
    }
    return Array.from(grouped.entries())
      .map(([subjectId, scores]) => {
        const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
        const subj = subjects.find((s) => s.id === subjectId);
        return {
          subjectId,
          subjectName: subj?.name ?? 'Subject',
          subjectCode: subj?.code ?? '',
          avg,
          attempts: scores.length,
        };
      })
      .sort((a, b) => a.avg - b.avg)
      .slice(0, 3);
  }, [mySubmissions, subjects]);

  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - dailyProgressPct / 100);

  return (
    <div className="space-y-6">
      {/* Welcoming Learner Hero */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-[#25A89A]">
            Ithuteng Extra Lessons · {profile.grade || 'CAPS Learner'}
            {learnerStreamName ? ` · ${learnerStreamName}` : ''}
            {learnerPhase ? ` · ${learnerPhase} Phase` : ''}
            {homeLanguageSubject ? ` · ${homeLanguageSubject.name}` : ''}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#26334A]">
            Hi {profile.fullName.split(' ')[0]}, ready to learn today?
          </h1>
          <p className="text-sm italic text-slate-600">“{quote}”</p>
        </div>
        <div className="flex items-center gap-5 shrink-0">
          <div className="flex items-center gap-2.5 bg-[#FFF7E2] border border-[#FFC857]/40 rounded-2xl px-4 py-3">
            <Flame className="w-5 h-5 text-amber-600" />
            <div>
              <p className="font-display font-bold text-lg text-[#26334A] tabular-nums leading-none">
                {profile.streakDays ?? 7} days
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5">Learning streak</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 bg-[#EBF2FC] border border-[#2457A6]/20 rounded-2xl px-4 py-3">
            <Award className="w-5 h-5 text-[#2457A6]" />
            <div>
              <p className="font-display font-bold text-lg text-[#26334A] tabular-nums leading-none">
                {myCompletedCount}/{learnerScopedLessons.length}
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5">Lessons done</p>
            </div>
          </div>
        </div>
      </div>

      {/* Continue Learning + Daily Study Goal Ring */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-[#1B263B] text-white rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FFC857]">
              Continue Learning
            </p>
            <h2 className="font-display text-lg sm:text-xl font-bold leading-snug truncate">
              {nextIncompleteLesson ? nextIncompleteLesson.title : 'Explore your CAPS library'}
            </h2>
            <p className="text-xs text-slate-300">
              {nextIncompleteLesson
                ? `${subjects.find((s) => s.id === nextIncompleteLesson.subjectId)?.name ?? 'Subject'} · ${nextIncompleteLesson.grade} · ${nextIncompleteLesson.term || 'Term 1'}`
                : 'All assigned lessons are complete. Keep sharp with Study Tools.'}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('subjects', nextIncompleteLesson?.subjectId)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#25A89A] text-white text-xs font-semibold hover:bg-[#1E8E82] transition-colors cursor-pointer"
              >
                <PlayCircle className="w-4 h-4" />
                <span>{nextIncompleteLesson ? 'Resume Next Lesson' : 'Open Lessons'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('study_tools')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 text-white text-xs font-medium hover:bg-white/20 transition-colors cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Study Tools</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 text-white text-xs font-medium hover:bg-white/20 transition-colors cursor-pointer"
              >
                <FileBarChart2 className="w-3.5 h-3.5" />
                <span>Report Card</span>
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative w-16 h-16 shrink-0">
              <svg viewBox="0 0 64 64" className="w-16 h-16 -rotate-90">
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="6"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke={dailyProgressPct >= 100 ? '#059669' : '#25A89A'}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-[#26334A] tabular-nums">
                {dailyProgressPct}%
              </span>
            </div>
            <div className="min-w-0 space-y-0.5">
              <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#2457A6]">
                <Target className="w-3.5 h-3.5" />
                <span>Daily Study Goal</span>
              </p>
              <p className="font-display font-bold text-lg text-[#26334A] tabular-nums leading-tight">
                {todayMinutes} / {dailyGoalMinutes} min
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                This week: {weeklyStudyStats.thisWeek}m · Best: {weeklyStudyStats.bestWeek}m
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => logStudyMinutes(10)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-[#F6F8FC] hover:border-[#25A89A] text-[#26334A] text-xs font-semibold cursor-pointer shrink-0 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#25A89A]" />
            <span>10m</span>
          </button>
        </div>
      </div>

      {/* Weekly Learning Path & Weak-Spot Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-semibold text-base text-[#26334A]">
              Weekly Learning Path
            </h2>
            <span className="text-[11px] font-medium text-slate-500">
              Watch · Read · Practice · Mastered
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {weeklyPath.map((step) => {
              const pct = step.total > 0 ? Math.min(100, Math.round((step.done / step.total) * 100)) : 0;
              return (
                <button
                  key={step.label}
                  type="button"
                  onClick={() => onNavigate(step.tab)}
                  className="text-left border border-slate-200 rounded-xl p-3 hover:border-[#2457A6] transition-colors cursor-pointer bg-[#FAFBFE]"
                >
                  <p className="text-xs font-semibold text-[#26334A]">{step.label}</p>
                  <p className="font-display font-bold text-lg text-[#2457A6] tabular-nums mt-0.5">
                    {step.done}/{step.total}
                  </p>
                  <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden mt-2">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        pct >= 100 ? 'bg-emerald-600' : 'bg-[#25A89A]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <TrendingDown className="w-4 h-4 text-amber-600" />
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Smart Revision Focus
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('study_tools')}
              className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
            >
              Flashcards
            </button>
          </div>
          {weakSpotSubjects.length === 0 ? (
            <p className="text-xs text-slate-500 leading-relaxed">
              Complete a quiz or self-practice session and we&apos;ll automatically pinpoint your top
              topics to revise next.
            </p>
          ) : (
            <div className="space-y-2.5">
              {weakSpotSubjects.map((item) => (
                <div
                  key={item.subjectId}
                  className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2.5 first:border-t-0 first:pt-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#26334A] truncate">
                      {item.subjectName}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Avg {item.avg}% across {item.attempts} {item.attempts === 1 ? 'quiz' : 'quizzes'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onNavigate('subjects', item.subjectId)}
                      title="Review lessons & textbooks"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-medium text-[#26334A] hover:border-[#2457A6] cursor-pointer"
                    >
                      <BookOpen className="w-3 h-3 text-[#2457A6]" />
                      <span>Revise</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('assessments')}
                      title="Practice quiz"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EBF2FC] text-[11px] font-semibold text-[#2457A6] hover:bg-blue-100 cursor-pointer"
                    >
                      <ClipboardCheck className="w-3 h-3" />
                      <span>Quiz</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Outstanding Tuition Fees Alert for Learner */}
      {myOutstandingFees.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Wallet className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-950">
                Outstanding Tuition Fee: R{myOutstandingTotal} ({myOutstandingFees.length}{' '}
                {myOutstandingFees.length === 1 ? 'balance' : 'balances'} due)
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                {myOutstandingFees[0].description} · Due {myOutstandingFees[0].dueDate}
                {myOutstandingFees[0].message ? ` — ${myOutstandingFees[0].message}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('fees')}
            className="px-4 py-2 rounded-xl bg-amber-700 text-white text-xs font-medium hover:bg-amber-800 transition-colors cursor-pointer shrink-0"
          >
            View Tuition & Proof
          </button>
        </div>
      )}

      {/* My Subjects */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-semibold text-lg text-[#26334A]">
            My Registered Subjects ({learnerSubjects.length})
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('subjects')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
          >
            <span>Explore all lessons</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {learnerSubjects.map((subj) => {
            const subjLessons = learnerScopedLessons.filter((l) => l.subjectId === subj.id);
            const highPriorityCount = subjLessons.filter((l) => l.priority === 'high').length;
            const teacherName = findSubjectTeacher(directory, profile.grade, subj.id, subj);
            return (
              <button
                key={subj.id}
                type="button"
                onClick={() => onNavigate('subjects', subj.id)}
                className="bg-white border border-slate-200 rounded-2xl p-5 text-left hover:border-[#2457A6] transition-colors flex items-start gap-4 cursor-pointer"
              >
                <SubjectIllustration code={subj.code} className="w-12 h-12 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-mono font-semibold text-[#25A89A]">
                    {subj.code} · {subj.category}
                  </p>
                  <h3 className="font-display font-semibold text-base text-[#26334A] truncate">
                    {subj.name}
                  </h3>
                  <p className="text-xs font-medium text-[#2457A6] mt-0.5 truncate">
                    Teacher: {teacherName}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {subjLessons.length} materials
                    {highPriorityCount > 0 ? ` · ${highPriorityCount} high priority` : ''}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Pending Assessments & Upcoming Tests */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Quizzes & Upcoming Tests
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('assessments')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                Go to Assessments
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {publishedAssessments.slice(0, 4).map((a) => (
                <div key={a.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-[#26334A]">{a.title}</p>
                    <p className="text-xs text-slate-500">
                      {a.type.toUpperCase()} · {a.totalMarks} marks · Due {a.dueDate || 'Soon'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('assessments')}
                    className="px-3.5 py-1.5 rounded-xl bg-[#2457A6] text-white text-xs font-medium hover:bg-[#1D4687] cursor-pointer shrink-0"
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Personal Study Planner */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="font-display font-semibold text-base text-[#26334A]">
              My Personal Study Planner
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!taskTitle.trim()) return;
                await onAddStudyTask(
                  taskTitle.trim(),
                  taskSubject || learnerSubjects[0]?.id || '',
                  taskDate
                );
                setTaskTitle('');
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Add a revision goal (e.g. Practice trigonometry)"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#2457A6]"
              />
              <select
                value={taskSubject || learnerSubjects[0]?.id || ''}
                onChange={(e) => setTaskSubject(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {learnerSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={taskDate}
                onChange={(e) => setTaskDate(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#25A89A] text-white text-sm font-medium hover:bg-[#1E8E82] cursor-pointer shrink-0"
              >
                Add Goal
              </button>
            </form>

            <div className="divide-y divide-slate-100">
              {studyPlan.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  Plan your weekly study tasks here to stay ahead.
                </p>
              ) : (
                studyPlan.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => void onToggleStudyTask(item)}
                      className="flex items-center gap-3 text-left cursor-pointer"
                    >
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          item.completed ? 'text-emerald-600' : 'text-slate-300'
                        }`}
                      />
                      <div>
                        <p
                          className={`text-sm ${
                            item.completed
                              ? 'line-through text-slate-400'
                              : 'text-[#26334A] font-medium'
                          }`}
                        >
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          Target: {item.dueDate}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteStudyTask(item.id)}
                      aria-label="Delete study task"
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          {/* Recent Marks & Badges */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="font-display font-semibold text-base text-[#26334A]">
              Recent Marks & Achievements
            </h2>
            <div className="divide-y divide-slate-100">
              {mySubmissions.slice(0, 3).map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[#26334A]">{s.assessmentTitle}</p>
                    {s.teacherFeedback && (
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                        {s.teacherFeedback}
                      </p>
                    )}
                  </div>
                  <span className="text-sm font-bold text-[#2457A6] tabular-nums">
                    {s.percentage ?? 0}%
                  </span>
                </div>
              ))}
            </div>
            <div className="border-t border-slate-100 pt-3">
              <p className="text-xs font-medium text-slate-500 mb-2">Digital Badges Earned</p>
              <div className="flex flex-wrap gap-2 text-xs text-[#2457A6] font-medium">
                {(profile.badges && profile.badges.length > 0
                  ? profile.badges
                  : ['Algebra Starter', '7-Day Streak']
                ).map((b) => (
                  <span
                    key={b}
                    className="inline-flex items-center gap-1 bg-[#EBF2FC] px-2.5 py-1 rounded-lg"
                  >
                    <Award className="w-3.5 h-3.5 text-[#FFC857]" />
                    {b}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Tuition Fees Card (Learner Portal) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#2457A6]" />
                <h2 className="font-display font-semibold text-base text-[#26334A]">
                  My Tuition Fees
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('fees')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                Open Fees
              </button>
            </div>
            {myLearnerFees.length === 0 ? (
              <p className="text-xs text-slate-500">
                No tuition fee notices assigned to your account.
              </p>
            ) : (
              <div className="space-y-2.5">
                {myLearnerFees.slice(0, 3).map((fee) => (
                  <div
                    key={fee.id}
                    className="border-t border-slate-100 pt-2.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#26334A] truncate">
                        {fee.description}
                      </p>
                      <p className="text-xs text-slate-500">
                        Due {fee.dueDate} ·{' '}
                        <span
                          className={
                            fee.status === 'paid'
                              ? 'text-emerald-700 font-semibold'
                              : 'text-amber-700 font-semibold'
                          }
                        >
                          {fee.status.toUpperCase()}
                        </span>
                      </p>
                    </div>
                    <span className="text-sm font-bold text-[#26334A] tabular-nums shrink-0">
                      R{fee.amountZar}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Anonymous Subject Leaderboard Snapshot */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Subject Leaderboard Snapshot
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                Full ranks
              </button>
            </div>
            {rankSnapshot ? (
              <div className="text-sm text-slate-600 space-y-2">
                {rankSnapshot.myRank !== null ? (
                  <p>
                    Your rank in{' '}
                    <span className="font-semibold text-[#26334A]">
                      {rankSnapshot.subjectName}
                    </span>
                    {learnerGrade ? ` (${learnerGrade})` : ''}:{' '}
                    <span className="font-bold text-[#2457A6] tabular-nums">
                      #{rankSnapshot.myRank} of {rankSnapshot.total}
                    </span>{' '}
                    ·{' '}
                    <span className="font-bold text-[#25A89A] tabular-nums">
                      {rankSnapshot.myScore}%
                    </span>
                  </p>
                ) : (
                  <p>
                    Top {rankSnapshot.subjectName}
                    {learnerGrade ? ` (${learnerGrade})` : ''} score:{' '}
                    <span className="font-semibold text-[#26334A]">
                      {rankSnapshot.topMaskedName}
                    </span>{' '}
                    ·{' '}
                    <span className="font-bold text-[#25A89A] tabular-nums">
                      {rankSnapshot.topScore}%
                    </span>
                  </p>
                )}
                <p className="text-xs text-slate-500">
                  Scoped to {learnerGrade || 'your grade'} and your registered subjects · Classmates
                  appear anonymously.
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Leaderboard data for {learnerGrade || 'your subjects'} will appear after quizzes are
                submitted.
              </p>
            )}
          </div>

          {/* Weekly Class Schedule Preview */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Weekly Class Timetable
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('timetable')}
                className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
              >
                Full schedule
              </button>
            </div>
            {myUpcomingSlots.length === 0 ? (
              <p className="text-xs text-slate-500">
                No weekly timetable slots scheduled for {profile.grade || 'your grade'} yet.
              </p>
            ) : (
              myUpcomingSlots.map((slot) => (
                <div
                  key={slot.id}
                  className="border-t border-slate-100 pt-2.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-medium text-[#26334A]">
                      {slot.subjectName || slot.subjectId}
                    </p>
                    <p className="text-xs text-slate-500">
                      {slot.dayOfWeek} · {slot.roomOrLink || 'Lawley 2'}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-[#25A89A] tabular-nums shrink-0">
                    {slot.startTime}–{slot.endTime}
                  </span>
                </div>
              ))
            )}
          </div>

          {/* Upcoming Events */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#2457A6]" />
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                Upcoming School Dates
              </h2>
            </div>
            {sortedEvents.slice(0, 4).map((ev) => (
              <div
                key={ev.id}
                className="border-t border-slate-100 pt-2.5 flex items-center justify-between gap-2"
              >
                <span className="text-sm text-[#26334A] truncate">{ev.title}</span>
                <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                  {ev.startDate}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Prominent Holiday / Important Notice */}
      {pinnedAnnouncements.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-start gap-4">
          <AlertCircle className="w-5 h-5 text-[#2457A6] shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-[#26334A]">{pinnedAnnouncements[0].title}</p>
            <p className="text-xs text-slate-600 mt-1">{pinnedAnnouncements[0].body}</p>
          </div>
        </div>
      )}
    </div>
  );
}
