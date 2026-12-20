import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Printer,
  TrendingUp,
  BookOpen,
  ClipboardCheck,
  CalendarCheck,
  AlertTriangle,
  Sparkles,
  Layers,
  Save,
  Users,
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react';
import { motion } from 'motion/react';
import type {
  Assessment,
  AttendanceRecord,
  CurriculumConfig,
  DirectoryMember,
  NavTab,
  Subject,
  Submission,
  TermReportsConfig,
  TermReportsMetaMap,
  UserProfile,
} from '../types/lms';
import { IthutengCrestLogo } from './Illustrations';

const TERMS = ['Term 1', 'Term 2', 'Term 3', 'Term 4'] as const;

interface TermReportViewProps {
  profile: UserProfile;
  subjects: Subject[];
  directory: DirectoryMember[];
  assessments: Assessment[];
  submissions: Submission[];
  attendance: AttendanceRecord[];
  curriculumConfig?: CurriculumConfig | null;
  termReportsMeta: TermReportsMetaMap;
  termReportsConfig?: TermReportsConfig | null;
  onSaveTermReportMeta?: (payload: {
    term: string;
    learnerUid: string;
    participationBadge: boolean;
    remark: string;
  }) => Promise<void>;
  onSaveTermReportVisibility?: (term: string, enabled: boolean) => Promise<void>;
  onNavigate: (tab: NavTab, subjectId?: string) => void;
}

function getCapsLevel(pct: number): { level: number; label: string; color: string } {
  if (pct >= 80) return { level: 7, label: 'Outstanding', color: 'text-emerald-700' };
  if (pct >= 70) return { level: 6, label: 'Meritorious', color: 'text-[#0F766E]' };
  if (pct >= 60) return { level: 5, label: 'Substantial', color: 'text-[#2457A6]' };
  if (pct >= 50) return { level: 4, label: 'Adequate', color: 'text-blue-700' };
  if (pct >= 40) return { level: 3, label: 'Moderate', color: 'text-amber-700' };
  if (pct >= 30) return { level: 2, label: 'Elementary', color: 'text-orange-700' };
  return { level: 1, label: 'Not Achieved', color: 'text-red-700' };
}

function inferTermFromDate(dateStr: unknown, activeTerm: string): string {
  if (typeof dateStr !== 'string' || !dateStr.trim()) return activeTerm;
  const trimmed = dateStr.trim();
  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  let month: number;
  if (isoDateMatch) {
    month = Number(isoDateMatch[2]);
  } else {
    const parsed = Date.parse(trimmed);
    if (Number.isNaN(parsed)) return activeTerm;
    month = new Date(parsed).getMonth() + 1;
  }
  if (month <= 3) return 'Term 1';
  if (month <= 6) return 'Term 2';
  if (month <= 9) return 'Term 3';
  return 'Term 4';
}

export function TermReportView({
  profile,
  subjects,
  directory,
  assessments,
  submissions,
  attendance,
  curriculumConfig,
  termReportsMeta,
  termReportsConfig,
  onSaveTermReportMeta,
  onSaveTermReportVisibility,
  onNavigate,
}: TermReportViewProps) {
  const isStaff = profile.role === 'admin' || profile.role === 'teacher';
  const isTeacher = profile.role === 'teacher';
  const isLearner = profile.role === 'learner';
  const isParent = profile.role === 'parent';
  const defaultTerm = curriculumConfig?.activeTerm || 'Term 1';

  const [selectedTerm, setSelectedTerm] = useState<string>(defaultTerm);
  const [selectedLearnerUid, setSelectedLearnerUid] = useState<string>(
    profile.role === 'learner' ? profile.uid : ''
  );
  const [remarkDraft, setRemarkDraft] = useState<string>('');
  const [participationDraft, setParticipationDraft] = useState<boolean>(false);
  const [savingMeta, setSavingMeta] = useState(false);
  const [togglingVisibility, setTogglingVisibility] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const reportCardsEnabledForTerm = Boolean(termReportsConfig?.enabledByTerm?.[selectedTerm]);

  const handleToggleVisibility = async () => {
    if (!onSaveTermReportVisibility) return;
    setTogglingVisibility(true);
    try {
      const next = !reportCardsEnabledForTerm;
      await onSaveTermReportVisibility(selectedTerm, next);
      setSavedToast(
        next
          ? `${selectedTerm} report cards are now turned ON for learners.`
          : `${selectedTerm} report cards are now turned OFF (still visible to parents & teachers).`
      );
      setTimeout(() => setSavedToast(null), 4000);
    } finally {
      setTogglingVisibility(false);
    }
  };

  const myDir = useMemo(
    () =>
      directory.find(
        (d) =>
          d.authUid === profile.uid ||
          d.id === profile.uid ||
          (profile.email && d.email?.toLowerCase() === profile.email.toLowerCase())
      ) ?? null,
    [directory, profile.uid, profile.email]
  );

  const learners = useMemo(() => {
    const allLearners = directory.filter((d) => d.role === 'learner');
    if (isParent) {
      const myIds = new Set<string>([profile.uid]);
      if (myDir?.id) myIds.add(myDir.id);
      if (myDir?.authUid) myIds.add(myDir.authUid);
      const linked = new Set<string>([
        ...(profile.linkedChildUids ?? []),
        ...(myDir?.childIds ?? []),
      ]);
      return allLearners.filter(
        (d) =>
          linked.has(d.id) ||
          (d.authUid ? linked.has(d.authUid) : false) ||
          Boolean(d.parentIds && d.parentIds.some((pid) => myIds.has(pid)))
      );
    }
    if (isTeacher) {
      const myTeacherIds = new Set<string>([profile.uid]);
      if (myDir?.id) myTeacherIds.add(myDir.id);
      if (myDir?.authUid) myTeacherIds.add(myDir.authUid);
      const myGroupIds = new Set<string>([
        ...(profile.groupIds ?? []),
        ...(myDir?.groupIds ?? []),
      ]);
      const myAssignments =
        profile.teachingAssignments && profile.teachingAssignments.length > 0
          ? profile.teachingAssignments
          : myDir?.teachingAssignments ?? [];

      return allLearners.filter((l) => {
        if (l.teacherIds?.some((tid) => myTeacherIds.has(tid))) return true;
        if (l.groupIds?.some((gid) => myGroupIds.has(gid))) return true;
        const learnerSubjs = new Set<string>([
          ...(l.subjectIds ?? []),
          ...(l.homeLanguageId ? [l.homeLanguageId] : []),
        ]);
        return myAssignments.some(
          (a) =>
            a.grade === l.grade &&
            (learnerSubjs.has(a.subjectId) || (!a.subjectId && a.grade === l.grade))
        );
      });
    }
    return allLearners;
  }, [directory, isParent, isTeacher, profile, myDir]);

  const assessmentById = useMemo(() => {
    const map = new Map<string, Assessment>();
    assessments.forEach((a) => map.set(a.id, a));
    return map;
  }, [assessments]);

  const subjectById = useMemo(() => {
    const map = new Map<string, Subject>();
    subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [subjects]);

  const computeLearnerReport = (
    learnerUid: string,
    learnerName: string,
    grade?: string,
    profileBadges?: string[],
    altIds: string[] = []
  ) => {
    const idSet = new Set<string>(
      [learnerUid, ...altIds].map((v) => v?.trim()).filter((v): v is string => Boolean(v))
    );
    const normalizedName = learnerName.trim().toLowerCase();
    const matchesLearner = (uid?: string, name?: string) => {
      if (uid && idSet.has(uid.trim())) return true;
      if (normalizedName && name && name.trim().toLowerCase() === normalizedName) return true;
      return false;
    };

    const termSubs = submissions.filter((s) => {
      if (!matchesLearner(s.learnerUid, s.learnerName)) return false;
      const linked = assessmentById.get(s.assessmentId);
      const subTerm = linked?.term || inferTermFromDate(s.submittedAt, defaultTerm);
      return subTerm === selectedTerm;
    });

    const learnerAllAtt = attendance.filter((a) => matchesLearner(a.learnerUid, a.learnerName));
    const strictTermAtt = learnerAllAtt.filter(
      (a) => inferTermFromDate(a.date, defaultTerm) === selectedTerm
    );
    const usedAllAttendanceFallback = strictTermAtt.length === 0 && learnerAllAtt.length > 0;
    const termAtt = usedAllAttendanceFallback ? learnerAllAtt : strictTermAtt;

    const markedSubs = termSubs.filter((s) => s.status === 'marked');
    const quizzesTaken = markedSubs.length;
    const passedCount = markedSubs.filter((s) => {
      const linked = assessmentById.get(s.assessmentId);
      const pct = s.percentage ?? 0;
      const passThreshold = linked && typeof linked.passMark === 'number' && linked.passMark > 0
        ? Math.min(100, Math.max(1, linked.passMark))
        : 50;
      return pct >= passThreshold;
    }).length;
    const passRate = quizzesTaken > 0 ? Math.round((passedCount / quizzesTaken) * 100) : 0;
    const avgScore = quizzesTaken > 0
      ? Math.round(markedSubs.reduce((acc, s) => acc + (s.percentage ?? 0), 0) / quizzesTaken)
      : 0;

    const presentDays = termAtt.filter((a) => (a.status || '').toLowerCase() === 'present').length;
    const lateDays = termAtt.filter((a) => (a.status || '').toLowerCase() === 'late').length;
    const absentDays = termAtt.filter((a) => (a.status || '').toLowerCase() === 'absent').length;
    const totalDays = termAtt.length;
    const attendanceRate = totalDays > 0 ? Math.round(((presentDays + lateDays) / totalDays) * 100) : 0;
    const hasPerfectAttendance = totalDays > 0 && absentDays === 0;

    const metaKey = `${selectedTerm}::${learnerUid}`;
    const meta = termReportsMeta[metaKey];
    const hasParticipationBadge = Boolean(meta?.participationBadge);
    const remark = meta?.remark || '';

    // Subject breakdown
    const grouped = new Map<string, { subjectId: string; name: string; scores: number[]; badges: string[] }>();
    termSubs.forEach((s) => {
      const subjName = subjectById.get(s.subjectId)?.name || s.subjectId || 'General';
      const entry = grouped.get(s.subjectId) ?? { subjectId: s.subjectId, name: subjName, scores: [], badges: [] };
      entry.scores.push(s.percentage ?? 0);
      if (s.badges?.length) entry.badges.push(...s.badges);
      grouped.set(s.subjectId, entry);
    });

    const subjectRows = Array.from(grouped.values()).map((entry) => {
      const avg = Math.round(entry.scores.reduce((a, b) => a + b, 0) / entry.scores.length);
      return {
        subjectId: entry.subjectId,
        name: entry.name,
        quizzes: entry.scores.length,
        average: avg,
        caps: getCapsLevel(avg),
        badges: Array.from(new Set(entry.badges)),
      };
    }).sort((a, b) => a.average - b.average);

    const testBadges = termSubs.flatMap((s) =>
      (s.badges ?? []).map((b) => ({
        name: b,
        source: s.assessmentTitle || 'Assessment',
        kind: 'test' as const,
      }))
    );

    const allBadges: Array<{ name: string; source: string; kind: 'test' | 'attendance' | 'participation' | 'milestone' }> = [
      ...testBadges,
    ];
    if (hasPerfectAttendance) {
      allBadges.unshift({
        name: 'Perfect Attendance',
        source: `${totalDays} session${totalDays === 1 ? '' : 's'} · 0 absences`,
        kind: 'attendance',
      });
    }
    if (hasParticipationBadge) {
      allBadges.unshift({
        name: 'Class Participation',
        source: `Awarded for ${selectedTerm}`,
        kind: 'participation',
      });
    }
    (profileBadges ?? []).forEach((b) => {
      if (!allBadges.some((existing) => existing.name.toLowerCase() === b.toLowerCase())) {
        allBadges.push({ name: b, source: 'Learner Achievement', kind: 'milestone' });
      }
    });

    const weakSpots = subjectRows.filter((r) => r.average < 65).slice(0, 3);

    return {
      learnerUid,
      learnerName,
      grade: grade || 'CAPS',
      quizzesTaken,
      passedCount,
      passRate,
      avgScore,
      overallCaps: getCapsLevel(avgScore),
      totalDays,
      presentDays,
      lateDays,
      absentDays,
      attendanceRate,
      usedAllAttendanceFallback,
      hasPerfectAttendance,
      hasParticipationBadge,
      remark,
      subjectRows,
      allBadges,
      weakSpots,
      termSubs,
    };
  };

  const activeLearner = useMemo(() => {
    if (profile.role === 'learner') {
      return {
        uid: profile.uid,
        altIds: [myDir?.id, myDir?.authUid].filter((v): v is string => Boolean(v)),
        name: profile.fullName,
        grade: profile.grade || 'CAPS',
        badges: profile.badges ?? [],
      };
    }
    const target = learners.find((l) => l.id === selectedLearnerUid || l.authUid === selectedLearnerUid);
    if (target) {
      return {
        uid: target.authUid || target.id,
        altIds: [target.id, target.authUid].filter((v): v is string => Boolean(v)),
        name: target.fullName,
        grade: target.grade || 'CAPS',
        badges: target.badges ?? [],
      };
    }
    if (isParent && learners[0]) {
      return {
        uid: learners[0].authUid || learners[0].id,
        altIds: [learners[0].id, learners[0].authUid].filter((v): v is string => Boolean(v)),
        name: learners[0].fullName,
        grade: learners[0].grade || 'CAPS',
        badges: learners[0].badges ?? [],
      };
    }
    return null;
  }, [profile, myDir, learners, selectedLearnerUid, isParent]);

  const activeReport = useMemo(() => {
    if (!activeLearner) return null;
    return computeLearnerReport(
      activeLearner.uid,
      activeLearner.name,
      activeLearner.grade,
      activeLearner.badges,
      activeLearner.altIds
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLearner, selectedTerm, submissions, attendance, assessments, termReportsMeta]);

  const openLearnerReport = (learner: DirectoryMember) => {
    const uid = learner.authUid || learner.id;
    setSelectedLearnerUid(uid);
    const meta = termReportsMeta[`${selectedTerm}::${uid}`];
    setParticipationDraft(Boolean(meta?.participationBadge));
    setRemarkDraft(meta?.remark || '');
  };

  const handleSaveMeta = async (learnerUid: string, participationBadge: boolean, remark: string) => {
    if (!onSaveTermReportMeta) return;
    setSavingMeta(true);
    try {
      await onSaveTermReportMeta({
        term: selectedTerm,
        learnerUid,
        participationBadge,
        remark,
      });
      setSavedToast('Report card details & badge saved.');
      setTimeout(() => setSavedToast(null), 3500);
    } finally {
      setSavingMeta(false);
    }
  };

  // Staff Class Overview when no individual learner is selected
  if (isStaff && !activeReport) {
    const rows = learners.map((l) =>
      computeLearnerReport(
        l.authUid || l.id,
        l.fullName,
        l.grade,
        l.badges,
        [l.id, l.authUid].filter((v): v is string => Boolean(v))
      )
    );
    const totalQuizzes = rows.reduce((acc, r) => acc + r.quizzesTaken, 0);
    const avgPassRate = rows.length > 0
      ? Math.round(rows.reduce((acc, r) => acc + r.passRate, 0) / rows.length)
      : 0;
    const perfectCount = rows.filter((r) => r.hasPerfectAttendance).length;
    const participationCount = rows.filter((r) => r.hasParticipationBadge).length;

    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#26334A]">
              End-of-Term Report Cards
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Review learner pass rates, subject performance, attendance, award Class Participation badges, and print official report cards.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedTerm}
              onChange={(e) => setSelectedTerm(e.target.value)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm bg-white font-medium text-[#26334A]"
            >
              {TERMS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            {onSaveTermReportVisibility && (
              <button
                type="button"
                disabled={togglingVisibility}
                onClick={() => void handleToggleVisibility()}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-60 ${
                  reportCardsEnabledForTerm
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                }`}
              >
                {reportCardsEnabledForTerm ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                <span>
                  {reportCardsEnabledForTerm
                    ? 'Report Cards: ON for Learners'
                    : 'Report Cards: OFF (Parents & Teachers only)'}
                </span>
              </button>
            )}
          </div>
        </div>

        {savedToast && (
          <div className="bg-[#E8F7F5] border border-teal-200 text-[#0F766E] rounded-xl px-4 py-2.5 text-xs font-medium">
            {savedToast}
          </div>
        )}

        {isTeacher && (
          <p className="text-xs text-slate-600 bg-[#F6F8FC] border border-slate-200 rounded-xl px-4 py-2.5">
            Showing only learners assigned to your classes, subjects, or study groups. You can turn report cards ON for learners when they are ready.
          </p>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Learners Tracked', value: rows.length, icon: Users, color: 'text-[#2457A6]' },
            { label: 'Term Quizzes Taken', value: totalQuizzes, icon: ClipboardCheck, color: 'text-[#0F766E]' },
            { label: 'Average Pass Rate', value: `${avgPassRate}%`, icon: TrendingUp, color: 'text-[#2457A6]' },
            { label: 'Perfect Attendance', value: `${perfectCount} · ${participationCount} Part.`, icon: Award, color: 'text-amber-600' },
          ].map((kpi) => (
            <div key={kpi.label} className="bg-white border border-slate-200 rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 font-medium">{kpi.label}</span>
                <kpi.icon className={`w-4 h-4 ${kpi.color}`} />
              </div>
              <p className={`font-display text-2xl font-bold mt-2 tabular-nums ${kpi.color}`}>
                {kpi.value}
              </p>
            </div>
          ))}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 bg-[#F6F8FC]">
                  <th className="py-3 px-4 font-semibold">Learner</th>
                  <th className="py-3 px-4 font-semibold text-right">Quizzes</th>
                  <th className="py-3 px-4 font-semibold text-right">Avg</th>
                  <th className="py-3 px-4 font-semibold text-right">Pass Rate</th>
                  <th className="py-3 px-4 font-semibold text-right">Attendance</th>
                  <th className="py-3 px-4 font-semibold">Badges</th>
                  <th className="py-3 px-4 font-semibold text-right">Participation</th>
                  <th className="py-3 px-4 font-semibold text-right">Report Card</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                      {isTeacher
                        ? 'No learners are assigned to your classes yet. Ask the Administrator to assign your subjects/grades or study groups.'
                        : 'No learners enrolled yet.'}
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.learnerUid} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#26334A]">{r.learnerName}</p>
                        <p className="text-xs text-slate-500">{r.grade}</p>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-700">{r.quizzesTaken}</td>
                      <td className={`py-3 px-4 text-right font-semibold tabular-nums ${r.overallCaps.color}`}>
                        {r.quizzesTaken > 0 ? `${r.avgScore}%` : '—'}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                        {r.quizzesTaken > 0 ? `${r.passRate}%` : '—'}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                        {r.totalDays > 0 ? (
                          <span>
                            {r.attendanceRate}%
                            {r.hasPerfectAttendance && (
                              <span className="ml-1 text-emerald-700 font-semibold">★</span>
                            )}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-amber-800 tabular-nums font-medium">
                        {r.allBadges.length} earned
                      </td>
                      <td className="py-3 px-4 text-right">
                        {onSaveTermReportMeta && (
                          <button
                            type="button"
                            disabled={savingMeta}
                            onClick={() => void handleSaveMeta(r.learnerUid, !r.hasParticipationBadge, r.remark)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                              r.hasParticipationBadge
                                ? 'bg-teal-50 border-teal-300 text-[#0F766E]'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <Award className="w-3.5 h-3.5" />
                            <span>{r.hasParticipationBadge ? 'Awarded' : 'Award'}</span>
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            const matched = learners.find((l) => (l.authUid || l.id) === r.learnerUid);
                            if (matched) openLearnerReport(matched);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#2457A6] text-white text-xs font-medium hover:bg-[#1D4687] cursor-pointer"
                        >
                          Open Report
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (!activeReport) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
        No learner profile linked yet. Please ask the Administrator to link your child in People &amp; Groups.
      </div>
    );
  }

  // If teacher has turned OFF report cards for learners, hide the report card from learners only.
  // Parents and Teachers continue to see the report card view.
  if (isLearner && !reportCardsEnabledForTerm) {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#26334A]">
              End-of-Term Report Cards
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Check your term report card once your teacher turns it on.
            </p>
          </div>
          <select
            value={selectedTerm}
            onChange={(e) => setSelectedTerm(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold bg-white text-[#26334A]"
          >
            {TERMS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center space-y-3 max-w-xl mx-auto">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="font-display text-lg font-bold text-[#26334A]">
            {selectedTerm} report card is not yet released
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Your teacher has not turned on the {selectedTerm} report card option yet. Your parent and teacher can still view your progress while reports are being finalized.
          </p>
        </div>
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Controls Bar (hidden on print) */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2.5">
          {isStaff && (
            <button
              type="button"
              onClick={() => setSelectedLearnerUid('')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Learners</span>
            </button>
          )}
          <select
            value={selectedTerm}
            onChange={(e) => {
              const nextTerm = e.target.value;
              setSelectedTerm(nextTerm);
              const meta = termReportsMeta[`${nextTerm}::${activeReport.learnerUid}`];
              setParticipationDraft(Boolean(meta?.participationBadge));
              setRemarkDraft(meta?.remark || '');
            }}
            className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold bg-white text-[#26334A]"
          >
            {TERMS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          {isParent && learners.length > 1 && (
            <select
              value={activeReport.learnerUid}
              onChange={(e) => setSelectedLearnerUid(e.target.value)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold bg-white text-[#26334A]"
            >
              {learners.map((child) => (
                <option key={child.id} value={child.authUid || child.id}>
                  {child.fullName} ({child.grade})
                </option>
              ))}
            </select>
          )}
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print / Save Report Card PDF</span>
        </button>
      </div>

      {savedToast && (
        <div className="bg-[#E8F7F5] border border-teal-200 text-[#0F766E] rounded-xl px-4 py-2.5 text-xs font-medium print:hidden">
          {savedToast}
        </div>
      )}

      {!reportCardsEnabledForTerm && (isParent || isStaff) && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-2.5 text-xs font-medium flex flex-wrap items-center justify-between gap-2 print:hidden">
          <span className="inline-flex items-center gap-1.5">
            <EyeOff className="w-3.5 h-3.5 shrink-0" />
            {isParent
              ? `${selectedTerm} report cards are currently turned OFF for learners. As a parent, you can still review this report.`
              : `${selectedTerm} report cards are currently turned OFF for learners (still visible in Teacher & Parent portals).`}
          </span>
          {isStaff && onSaveTermReportVisibility && (
            <button
              type="button"
              disabled={togglingVisibility}
              onClick={() => void handleToggleVisibility()}
              className="px-3 py-1 rounded-lg bg-amber-800 text-white text-[11px] font-semibold hover:bg-amber-900 cursor-pointer"
            >
              Turn ON for Learners
            </button>
          )}
        </div>
      )}

      {/* Printable Official Report Card */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xs print:shadow-none print:border-slate-300">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-slate-200">
          <div className="flex items-center gap-4">
            <IthutengCrestLogo className="w-14 h-14 shrink-0" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
                Ithuteng Extra Lessons · Lawley 2
              </p>
              <h1 className="font-display text-2xl font-bold text-[#26334A]">
                End-of-Term Academic Report Card
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedTerm} · Learner: <strong className="text-[#26334A]">{activeReport.learnerName}</strong> · {activeReport.grade}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">Overall Achievement</p>
            <p className={`font-display text-3xl font-bold tabular-nums ${activeReport.overallCaps.color}`}>
              {activeReport.quizzesTaken > 0 ? `${activeReport.avgScore}%` : '—'}
            </p>
            <p className="text-xs font-semibold text-slate-600">
              {activeReport.quizzesTaken > 0
                ? `CAPS Level ${activeReport.overallCaps.level} · ${activeReport.overallCaps.label}`
                : 'No graded quizzes yet'}
            </p>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-[#F6F8FC] border border-slate-100 p-4">
            <p className="text-xs text-slate-500">Quizzes Taken</p>
            <p className="font-display text-2xl font-bold text-[#2457A6] mt-1 tabular-nums">
              {activeReport.quizzesTaken}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F6F8FC] border border-slate-100 p-4">
            <p className="text-xs text-slate-500">Pass Rate</p>
            <p className="font-display text-2xl font-bold text-[#0F766E] mt-1 tabular-nums">
              {activeReport.quizzesTaken > 0 ? `${activeReport.passRate}%` : '—'}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {activeReport.passedCount}/{activeReport.quizzesTaken} passed
            </p>
          </div>
          <div className="rounded-2xl bg-[#F6F8FC] border border-slate-100 p-4">
            <p className="text-xs text-slate-500">Attendance Rate</p>
            <p className="font-display text-2xl font-bold text-[#26334A] mt-1 tabular-nums">
              {activeReport.totalDays > 0 ? `${activeReport.attendanceRate}%` : '—'}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {activeReport.presentDays} present · {activeReport.lateDays} late · {activeReport.absentDays} absent
              {activeReport.usedAllAttendanceFallback ? ' (all logged)' : ''}
            </p>
          </div>
          <div className="rounded-2xl bg-amber-50 border border-amber-200/70 p-4">
            <p className="text-xs text-amber-800">Badges Earned</p>
            <p className="font-display text-2xl font-bold text-amber-700 mt-1 tabular-nums">
              {activeReport.allBadges.length}
            </p>
            <p className="text-[11px] text-amber-800">
              {activeReport.hasPerfectAttendance ? 'Perfect Attendance included' : 'Keep attending every class'}
            </p>
          </div>
        </div>

        {/* All Badges Showcase */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500" />
            <h2 className="font-display font-bold text-base text-[#26334A]">
              Badges &amp; Recognition ({selectedTerm})
            </h2>
          </div>
          {activeReport.allBadges.length === 0 ? (
            <p className="text-xs text-slate-500 bg-[#F6F8FC] rounded-2xl p-4">
              No badges earned yet this term. Complete quizzes, maintain perfect attendance, and stay active in class to unlock badges!
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {activeReport.allBadges.map((badge, idx) => (
                <div
                  key={`${badge.name}-${badge.source}-${idx}`}
                  className={`rounded-2xl border p-4 flex items-center gap-3 ${
                    badge.kind === 'attendance'
                      ? 'bg-emerald-50 border-emerald-200'
                      : badge.kind === 'participation'
                      ? 'bg-[#E8F7F5] border-teal-200'
                      : 'bg-amber-50/70 border-amber-200'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      badge.kind === 'attendance'
                        ? 'bg-emerald-100 text-emerald-700'
                        : badge.kind === 'participation'
                        ? 'bg-teal-100 text-[#0F766E]'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {badge.kind === 'attendance' ? (
                      <CalendarCheck className="w-5 h-5" />
                    ) : badge.kind === 'participation' ? (
                      <Sparkles className="w-5 h-5" />
                    ) : (
                      <Award className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#26334A] truncate">{badge.name}</p>
                    <p className="text-[11px] text-slate-600 truncate">{badge.source}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Subject-by-Subject CAPS Breakdown */}
        <div className="space-y-3">
          <h2 className="font-display font-bold text-base text-[#26334A]">
            Subject Performance Breakdown
          </h2>
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F6F8FC] border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 font-semibold">Subject</th>
                  <th className="py-3 px-4 font-semibold text-right">Quizzes</th>
                  <th className="py-3 px-4 font-semibold text-right">Average</th>
                  <th className="py-3 px-4 font-semibold">CAPS Level</th>
                  <th className="py-3 px-4 font-semibold">Test Badges</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {activeReport.subjectRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-slate-500">
                      No subject assessments completed in {selectedTerm} yet.
                    </td>
                  </tr>
                ) : (
                  activeReport.subjectRows.map((row) => (
                    <tr key={row.subjectId}>
                      <td className="py-3 px-4 font-semibold text-[#26334A]">{row.name}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-600">{row.quizzes}</td>
                      <td className={`py-3 px-4 text-right font-bold tabular-nums ${row.caps.color}`}>
                        {row.average}%
                      </td>
                      <td className={`py-3 px-4 text-xs font-semibold ${row.caps.color}`}>
                        Level {row.caps.level} · {row.caps.label}
                      </td>
                      <td className="py-3 px-4 text-xs text-amber-800">
                        {row.badges.length > 0 ? row.badges.join(' · ') : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Weak-Spot Revision Advisor (hidden on print) */}
        {activeReport.weakSpots.length > 0 && (
          <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-5 space-y-3 print:hidden">
            <div className="flex items-center gap-2 text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <h3 className="font-display font-bold text-sm">
                Smart Revision Focus (Top Areas to Strengthen)
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {activeReport.weakSpots.map((spot) => (
                <div key={spot.subjectId} className="bg-white rounded-xl border border-amber-200/80 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[#26334A]">{spot.name}</p>
                    <span className="text-xs font-bold text-amber-700 tabular-nums">{spot.average}%</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('subjects', spot.subjectId)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2457A6] hover:underline cursor-pointer"
                    >
                      <BookOpen className="w-3 h-3" />
                      Lessons
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('study_tools')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] hover:underline cursor-pointer"
                    >
                      <Layers className="w-3 h-3" />
                      Flashcards
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('assessments')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:underline cursor-pointer"
                    >
                      <ClipboardCheck className="w-3 h-3" />
                      Practice
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Teacher Term Remark & Class Participation Badge Editor */}
        <div className="border-t border-slate-200 pt-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-[#26334A]">
              Teacher&apos;s End-of-Term Remark
            </h2>
            {activeReport.hasParticipationBadge && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E]">
                <CheckCircle2 className="w-4 h-4" />
                Class Participation Badge Awarded
              </span>
            )}
          </div>

          {isStaff && onSaveTermReportMeta ? (
            <div className="space-y-3 print:hidden">
              <label className="inline-flex items-center gap-2.5 text-sm font-medium text-[#26334A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={participationDraft}
                  onChange={(e) => setParticipationDraft(e.target.checked)}
                  className="w-4 h-4 accent-[#0F766E]"
                />
                <span>Award Class Participation Badge for {selectedTerm}</span>
              </label>
              <textarea
                rows={3}
                value={remarkDraft}
                onChange={(e) => setRemarkDraft(e.target.value)}
                placeholder="Write an encouraging, specific end-of-term remark for the learner and parent..."
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:outline-none focus:border-[#2457A6]"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingMeta}
                  onClick={() => void handleSaveMeta(activeReport.learnerUid, participationDraft, remarkDraft)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D625B] disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingMeta ? 'Saving...' : 'Save Remark & Participation Badge'}</span>
                </button>
              </div>
            </div>
          ) : null}

          <p className="text-sm text-slate-700 bg-[#F6F8FC] rounded-2xl p-4 leading-relaxed">
            {activeReport.remark || 'No teacher remark recorded for this term yet.'}
          </p>
        </div>
      </div>
    </motion.div>
  );
}
