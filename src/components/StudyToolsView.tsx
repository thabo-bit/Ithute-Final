import React, { useEffect, useMemo, useState } from 'react';
import {
  Layers,
  Lightbulb,
  Globe,
  Timer,
  Volume2,
  RotateCcw,
  Plus,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Pause,
  Play,
  Trash2,
  Sparkles,
  Loader2,
  X,
  Lock,
} from 'lucide-react';
import { motion } from 'motion/react';
import type {
  DirectoryMember,
  StudyToolFlashcard,
  StudyToolGlossaryEntry,
  StudyToolWorkedExample,
  StudyToolsLibrary,
  Subject,
  UserProfile,
} from '../types/lms';
import { lmsApiService } from '../services/lmsApiService';
import { GRADE_LEVELS } from '../data/capsCurriculum';

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'zu', label: 'isiZulu' },
  { code: 'st', label: 'Sesotho' },
  { code: 'nso', label: 'Sepedi' },
  { code: 'af', label: 'Afrikaans' },
] as const;

type ItemSource = 'mine' | 'teacher' | 'admin' | 'student';
type SourceFilter = 'all' | 'mine' | 'teacher' | 'official' | 'student';

interface StudyItemMeta {
  id?: string;
  subject?: string;
  subjectId?: string;
  custom?: boolean;
  createdByUid?: string;
  createdByName?: string;
  createdByRole?: string;
}

interface StudyToolsViewProps {
  profile: UserProfile;
  subjects: Subject[];
  directory?: DirectoryMember[];
  library?: StudyToolsLibrary;
  onAddStudyToolItem?: (
    kind: 'flashcards' | 'workedExamples' | 'glossary',
    item: Record<string, unknown>
  ) => Promise<void>;
  onDeleteStudyToolItem?: (
    kind: 'flashcards' | 'workedExamples' | 'glossary',
    id: string
  ) => Promise<void>;
}

export function StudyToolsView({
  profile,
  subjects,
  directory = [],
  library,
  onAddStudyToolItem,
  onDeleteStudyToolItem,
}: StudyToolsViewProps) {
  const isLearner = profile.role === 'learner';
  const isAdmin = profile.role === 'admin';
  const isTeacher = profile.role === 'teacher';
  const masteredKey = `ithuteng_flashcards_mastered_${profile.uid}`;
  const studyMinutesKey = `ithuteng_study_minutes_${profile.uid}`;

  const [toolTab, setToolTab] = useState<'flashcards' | 'worked' | 'glossary' | 'timer'>('flashcards');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const flashNotice = (kind: 'ok' | 'err', text: string) => {
    setStatusMsg({ kind, text });
    window.setTimeout(() => setStatusMsg(null), 4000);
  };

  // If role switches away from learner while on timer, bounce back to flashcards
  useEffect(() => {
    if (!isLearner && toolTab === 'timer') {
      setToolTab('flashcards');
    }
  }, [isLearner, toolTab]);

  // Clear pending inline delete confirmation when switching tabs or filters
  useEffect(() => {
    setConfirmDeleteKey(null);
  }, [toolTab, sourceFilter]);

  // Per-learner mastered flashcard IDs
  const [masteredIds, setMasteredIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(masteredKey);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!isLearner) return;
    try {
      localStorage.setItem(masteredKey, JSON.stringify(masteredIds));
    } catch {
      // ignore
    }
  }, [masteredIds, masteredKey, isLearner]);

  // Enrolled subject lookup for learners (and matching teacher links)
  const learnerSubjectIds = useMemo(() => {
    const ids = new Set<string>(profile.subjectIds ?? []);
    if (profile.homeLanguageId) ids.add(profile.homeLanguageId);
    return ids;
  }, [profile.subjectIds, profile.homeLanguageId]);

  const subjectById = useMemo(() => {
    const map = new Map<string, Subject>();
    subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [subjects]);

  const subjectByNameLower = useMemo(() => {
    const map = new Map<string, Subject>();
    subjects.forEach((s) => map.set(s.name.trim().toLowerCase(), s));
    return map;
  }, [subjects]);

  const directoryById = useMemo(() => {
    const map = new Map<string, DirectoryMember>();
    directory.forEach((m) => map.set(m.id, m));
    return map;
  }, [directory]);

  const learnerMember = useMemo(
    () => directoryById.get(profile.uid),
    [directoryById, profile.uid]
  );

  const isSubjectTeacherForLearner = (item: StudyItemMeta): boolean => {
    const creatorUid = (item.createdByUid || '').trim();
    const creatorRole = (item.createdByRole || '').trim().toLowerCase();
    if (creatorRole !== 'teacher') return false;

    const resolvedSubj =
      (item.subjectId && subjectById.get(item.subjectId)) ||
      (item.subject && subjectByNameLower.get(item.subject.trim().toLowerCase())) ||
      null;

    // Exclude teacher items for subjects the learner is not enrolled in (when enrolment is set)
    if (resolvedSubj && learnerSubjectIds.size > 0 && !learnerSubjectIds.has(resolvedSubj.id)) {
      return false;
    }

    // If directory isn't populated, rely on backend filtering (which already enforces this strictly)
    const teacher = directoryById.get(creatorUid);
    if (!teacher) return true;

    // Explicit subject teacher link
    if (resolvedSubj && (resolvedSubj.teacherUids ?? []).includes(teacher.id)) {
      return true;
    }

    // Explicit learner-teacher link
    if (learnerMember?.teacherIds?.includes(teacher.id)) {
      return true;
    }

    // Shared group link
    const learnerGroups = new Set<string>([...(profile.groupIds ?? []), ...(learnerMember?.groupIds ?? [])]);
    if (teacher.groupIds?.some((gid) => learnerGroups.has(gid))) {
      return true;
    }

    // Teaching assignment match (grade + subject)
    const learnerGrade = (profile.grade || learnerMember?.grade || '').trim().toLowerCase();
    const hasMatchingAssignment = (teacher.teachingAssignments ?? []).some((a) => {
      const ag = (a.grade || '').trim().toLowerCase();
      if (!learnerGrade || ag !== learnerGrade) return false;
      if (resolvedSubj) return a.subjectId === resolvedSubj.id;
      return learnerSubjectIds.has(a.subjectId);
    });
    if (hasMatchingAssignment) return true;

    return false;
  };

  const getItemSource = (item: StudyItemMeta): ItemSource => {
    if (item.createdByUid && item.createdByUid === profile.uid) return 'mine';
    const role = (item.createdByRole || '').trim().toLowerCase();
    if (role === 'admin' || !item.custom) return 'admin';
    if (role === 'teacher') return 'teacher';
    return 'student';
  };

  const isVisibleToViewer = (item: StudyItemMeta): boolean => {
    if (!item.custom) return true;
    if (isAdmin) return true;
    if (item.createdByUid && item.createdByUid === profile.uid) return true;
    const role = (item.createdByRole || '').trim().toLowerCase();
    if (role === 'admin') return true;
    if (isTeacher) {
      return role === 'teacher' || role === 'learner';
    }
    if (isLearner) {
      // Students only see their own items, official admin items, or items created by their subject teacher
      if (role !== 'teacher') return false;
      return isSubjectTeacherForLearner(item);
    }
    return false;
  };

  const matchesSourceFilter = (item: StudyItemMeta, filter: SourceFilter): boolean => {
    if (filter === 'all') return true;
    const src = getItemSource(item);
    if (filter === 'mine') return src === 'mine';
    if (filter === 'teacher') return src === 'teacher';
    if (filter === 'official') return src === 'admin';
    if (filter === 'student') return src === 'student' || (isLearner && src === 'mine');
    return true;
  };

  const resolveSubjectMeta = (rawName: string): { subject: string; subjectId?: string } => {
    const trimmed = rawName.trim() || 'General';
    const matched = subjectByNameLower.get(trimmed.toLowerCase());
    return matched ? { subject: matched.name, subjectId: matched.id } : { subject: trimmed };
  };

  const subjectOptions = useMemo(() => {
    if (isLearner && learnerSubjectIds.size > 0) {
      const enrolled = subjects.filter((s) => learnerSubjectIds.has(s.id));
      if (enrolled.length > 0) return enrolled;
    }
    return subjects;
  }, [isLearner, learnerSubjectIds, subjects]);

  const defaultSubjectName = subjectOptions[0]?.name || subjects[0]?.name || 'Mathematics';

  // Load shared backend library items and enforce visibility
  const allVisibleCards = useMemo<StudyToolFlashcard[]>(
    () => (library?.flashcards ?? []).filter(isVisibleToViewer),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [library?.flashcards, profile.uid, profile.role, profile.grade, learnerSubjectIds, directoryById, subjectById, subjectByNameLower]
  );

  const allVisibleWorked = useMemo<StudyToolWorkedExample[]>(
    () => (library?.workedExamples ?? []).filter(isVisibleToViewer),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [library?.workedExamples, profile.uid, profile.role, profile.grade, learnerSubjectIds, directoryById, subjectById, subjectByNameLower]
  );

  const allVisibleGlossary = useMemo<StudyToolGlossaryEntry[]>(
    () => (library?.glossary ?? []).filter(isVisibleToViewer),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [library?.glossary, profile.uid, profile.role, profile.grade, learnerSubjectIds, directoryById, subjectById, subjectByNameLower]
  );

  const cards = useMemo<StudyToolFlashcard[]>(
    () => allVisibleCards.filter((c) => matchesSourceFilter(c, sourceFilter)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allVisibleCards, sourceFilter, profile.uid]
  );

  const workedExamples = useMemo<StudyToolWorkedExample[]>(
    () => allVisibleWorked.filter((w) => matchesSourceFilter(w, sourceFilter)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allVisibleWorked, sourceFilter, profile.uid]
  );

  const glossaryEntries = useMemo<StudyToolGlossaryEntry[]>(
    () => allVisibleGlossary.filter((g) => matchesSourceFilter(g, sourceFilter)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allVisibleGlossary, sourceFilter, profile.uid]
  );

  const currentTabItems =
    toolTab === 'flashcards'
      ? allVisibleCards
      : toolTab === 'worked'
      ? allVisibleWorked
      : toolTab === 'glossary'
      ? allVisibleGlossary
      : [];

  const sourceFilterButtons = useMemo(() => {
    const countFor = (f: SourceFilter) =>
      currentTabItems.filter((item) => matchesSourceFilter(item, f)).length;
    if (isLearner) {
      return [
        { id: 'all' as const, label: 'All', count: countFor('all') },
        { id: 'mine' as const, label: 'Mine', count: countFor('mine') },
        { id: 'teacher' as const, label: 'My Teachers', count: countFor('teacher') },
        { id: 'official' as const, label: 'Admin', count: countFor('official') },
      ];
    }
    if (isTeacher) {
      return [
        { id: 'all' as const, label: 'All', count: countFor('all') },
        { id: 'mine' as const, label: 'Mine', count: countFor('mine') },
        { id: 'official' as const, label: 'Admin', count: countFor('official') },
        { id: 'student' as const, label: 'Students', count: countFor('student') },
      ];
    }
    return [
      { id: 'all' as const, label: 'All', count: countFor('all') },
      { id: 'official' as const, label: 'Admin', count: countFor('official') },
      { id: 'teacher' as const, label: 'Teachers', count: countFor('teacher') },
      { id: 'student' as const, label: 'Students', count: countFor('student') },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTabItems, isLearner, isTeacher, profile.uid]);

  // Flashcards State
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [newFcSubject, setNewFcSubject] = useState(defaultSubjectName);
  const [newFcFront, setNewFcFront] = useState('');
  const [newFcBack, setNewFcBack] = useState('');
  const [showAddCard, setShowAddCard] = useState(false);
  const [savingCard, setSavingCard] = useState(false);

  // Worked Examples State
  const [stepProgress, setStepProgress] = useState<
    Record<string, { hint: boolean; stepsShown: number; answer: boolean }>
  >({});
  const [showWorkedForm, setShowWorkedForm] = useState<'none' | 'manual' | 'ai'>('none');
  const [weSubject, setWeSubject] = useState(defaultSubjectName);
  const [weGrade, setWeGrade] = useState(profile.grade || 'Grade 10');
  const [weTopic, setWeTopic] = useState('');
  const [weDifficulty, setWeDifficulty] = useState('Intermediate');
  const [weProblem, setWeProblem] = useState('');
  const [weHint, setWeHint] = useState('');
  const [weStepsText, setWeStepsText] = useState('');
  const [weAnswer, setWeAnswer] = useState('');
  const [savingWorked, setSavingWorked] = useState(false);

  // Glossary State
  const [lang, setLang] = useState<(typeof LANGUAGES)[number]['code']>('en');
  const [glossarySearch, setGlossarySearch] = useState('');
  const [showGlossaryForm, setShowGlossaryForm] = useState<'none' | 'manual' | 'ai'>('none');
  const [glTerm, setGlTerm] = useState('');
  const [glSubject, setGlSubject] = useState(defaultSubjectName);
  const [glGrade, setGlGrade] = useState(profile.grade || 'Grade 10');
  const [glEn, setGlEn] = useState('');
  const [glZu, setGlZu] = useState('');
  const [glSt, setGlSt] = useState('');
  const [glNso, setGlNso] = useState('');
  const [glAf, setGlAf] = useState('');
  const [savingGlossary, setSavingGlossary] = useState(false);

  // Focus Timer State (Learners only)
  const [timerMode, setTimerMode] = useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!isLearner || !running) return;
    const t = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (timerMode === 'focus') {
            try {
              const today = new Date().toISOString().slice(0, 10);
              const raw = localStorage.getItem(studyMinutesKey);
              const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
              map[today] = (map[today] || 0) + 25;
              localStorage.setItem(studyMinutesKey, JSON.stringify(map));
            } catch {
              // ignore
            }
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [isLearner, running, timerMode, studyMinutesKey]);

  const speakText = (text: string) => {
    if (!isLearner) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  };

  const canDeleteItem = (item: StudyItemMeta) => {
    if (!item.custom) return false;
    const creatorRole = (item.createdByRole || '').trim().toLowerCase();
    // Admin-created items can ONLY be deleted by an admin
    if (creatorRole === 'admin') {
      return isAdmin;
    }
    if (isAdmin) return true;
    // Students and teachers can delete items they created
    return Boolean(item.createdByUid && item.createdByUid === profile.uid);
  };

  const renderOriginBadge = (item: StudyItemMeta) => {
    const src = getItemSource(item);
    if (src === 'mine') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#EBF2FC] text-[#2457A6] text-[10px] font-semibold">
          Mine
        </span>
      );
    }
    if (src === 'admin') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold">
          {!isAdmin && <Lock className="w-2.5 h-2.5" />}
          Admin
        </span>
      );
    }
    if (src === 'teacher') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E8F7F5] text-[#0F766E] text-[10px] font-semibold">
          Teacher
        </span>
      );
    }
    if (src === 'student') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-[10px] font-semibold">
          Student
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-50 text-slate-600 text-[10px] font-medium">
        Admin
      </span>
    );
  };

  const executeDelete = async (
    kind: 'flashcards' | 'workedExamples' | 'glossary',
    id: string,
    label: string
  ) => {
    if (!onDeleteStudyToolItem) return;
    const key = `${kind}:${id}`;
    setDeletingKey(key);
    try {
      await onDeleteStudyToolItem(kind, id);
      setConfirmDeleteKey(null);
      if (kind === 'flashcards') {
        setCardIdx(0);
        setFlipped(false);
      }
      flashNotice('ok', `${label} deleted.`);
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : `Failed to delete ${label.toLowerCase()}.`);
    } finally {
      setDeletingKey(null);
    }
  };

  const renderDeleteButton = (
    kind: 'flashcards' | 'workedExamples' | 'glossary',
    item: StudyItemMeta,
    label: string,
    compact = false
  ) => {
    if (!item.id || !onDeleteStudyToolItem || !canDeleteItem(item)) return null;
    const key = `${kind}:${item.id}`;
    const isConfirming = confirmDeleteKey === key;
    const isDeleting = deletingKey === key;

    if (isConfirming) {
      return (
        <div
          className="inline-flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            disabled={isDeleting}
            onClick={() => void executeDelete(kind, item.id!, label)}
            className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
          >
            {isDeleting ? 'Deleting...' : 'Confirm'}
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={() => setConfirmDeleteKey(null)}
            className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 text-[11px] font-medium hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setConfirmDeleteKey(key);
        }}
        className={
          compact
            ? 'p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer'
            : 'inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50 cursor-pointer'
        }
        aria-label={`Delete ${label.toLowerCase()}`}
        title={`Delete ${label.toLowerCase()}`}
      >
        <Trash2 className="w-3.5 h-3.5" />
        {!compact && <span>Delete</span>}
      </button>
    );
  };

  // Keep active flashcard index in bounds when deleting or switching filters
  useEffect(() => {
    if (cardIdx >= cards.length && cards.length > 0) {
      setCardIdx(0);
      setFlipped(false);
    }
  }, [cardIdx, cards.length]);

  const activeCard = cards[Math.min(cardIdx, Math.max(0, cards.length - 1))] ?? null;
  const activeCardMastered = activeCard ? masteredIds.includes(activeCard.id) : false;
  const masteredCount = allVisibleCards.filter((c) => masteredIds.includes(c.id)).length;

  const filteredGlossary = useMemo(() => {
    const q = glossarySearch.trim().toLowerCase();
    if (!q) return glossaryEntries;
    return glossaryEntries.filter(
      (g) => g.term.toLowerCase().includes(q) || g.subject.toLowerCase().includes(q)
    );
  }, [glossaryEntries, glossarySearch]);

  const tabs = useMemo(() => {
    const base: Array<{
      id: 'flashcards' | 'worked' | 'glossary' | 'timer';
      label: string;
      icon: typeof Layers;
    }> = [
      { id: 'flashcards', label: 'Flashcards', icon: Layers },
      { id: 'worked', label: 'Worked Examples', icon: Lightbulb },
      { id: 'glossary', label: 'Glossary', icon: Globe },
    ];
    if (isLearner) {
      base.push({ id: 'timer', label: 'Focus Timer', icon: Timer });
    }
    return base;
  }, [isLearner]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const totalSec = timerMode === 'focus' ? 25 * 60 : 5 * 60;
  const pct = Math.max(0, Math.min(100, ((totalSec - secondsLeft) / totalSec) * 100));

  const handleSaveFlashcard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFcFront.trim() || !newFcBack.trim() || !onAddStudyToolItem) return;
    setSavingCard(true);
    try {
      const subj = resolveSubjectMeta(newFcSubject);
      await onAddStudyToolItem('flashcards', {
        ...subj,
        front: newFcFront.trim(),
        back: newFcBack.trim(),
      });
      setSourceFilter('all');
      setCardIdx(0);
      setFlipped(false);
      setNewFcFront('');
      setNewFcBack('');
      setShowAddCard(false);
      flashNotice('ok', isAdmin ? 'Official admin flashcard published.' : 'Flashcard saved.');
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : 'Could not save flashcard.');
    } finally {
      setSavingCard(false);
    }
  };

  const handleSaveManualWorked = async (e: React.FormEvent) => {
    e.preventDefault();
    const steps = weStepsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!weProblem.trim() || !weAnswer.trim() || steps.length === 0 || !onAddStudyToolItem) return;
    setSavingWorked(true);
    try {
      const subj = resolveSubjectMeta(weSubject);
      await onAddStudyToolItem('workedExamples', {
        ...subj,
        topic: weTopic.trim() || 'Revision Problem',
        problem: weProblem.trim(),
        hint: weHint.trim() || 'Break the problem into smaller steps.',
        steps,
        answer: weAnswer.trim(),
        aiGenerated: false,
      });
      setSourceFilter('all');
      setWeTopic('');
      setWeProblem('');
      setWeHint('');
      setWeStepsText('');
      setWeAnswer('');
      setShowWorkedForm('none');
      flashNotice('ok', isAdmin ? 'Official admin worked example published.' : 'Worked example saved.');
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : 'Could not save worked example.');
    } finally {
      setSavingWorked(false);
    }
  };

  const handleGenerateAiWorked = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weTopic.trim() || !onAddStudyToolItem) return;
    setSavingWorked(true);
    try {
      const generated = await lmsApiService.generateWorkedExample({
        subject: weSubject,
        grade: weGrade,
        topic: weTopic.trim(),
        difficulty: weDifficulty,
      });
      const subj = resolveSubjectMeta(generated.subject || weSubject);
      await onAddStudyToolItem('workedExamples', {
        ...subj,
        topic: generated.topic || weTopic.trim(),
        problem: generated.problem,
        hint: generated.hint || '',
        steps: Array.isArray(generated.steps) ? generated.steps : [],
        answer: generated.answer || '',
        aiGenerated: true,
      });
      setSourceFilter('all');
      setWeTopic('');
      setShowWorkedForm('none');
      flashNotice('ok', 'AI worked example generated and saved.');
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : 'Failed to generate AI worked example.');
    } finally {
      setSavingWorked(false);
    }
  };

  const handleSaveManualGlossary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!glTerm.trim() || !glEn.trim() || !onAddStudyToolItem) return;
    setSavingGlossary(true);
    try {
      const subj = resolveSubjectMeta(glSubject);
      await onAddStudyToolItem('glossary', {
        term: glTerm.trim(),
        ...subj,
        en: glEn.trim(),
        zu: glZu.trim() || glEn.trim(),
        st: glSt.trim() || glEn.trim(),
        nso: glNso.trim() || glEn.trim(),
        af: glAf.trim() || glEn.trim(),
        aiGenerated: false,
      });
      setSourceFilter('all');
      setGlTerm('');
      setGlEn('');
      setGlZu('');
      setGlSt('');
      setGlNso('');
      setGlAf('');
      setShowGlossaryForm('none');
      flashNotice('ok', isAdmin ? 'Official admin glossary term published.' : 'Glossary term saved.');
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : 'Could not save glossary term.');
    } finally {
      setSavingGlossary(false);
    }
  };

  const handleGenerateAiGlossary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!glTerm.trim() || !onAddStudyToolItem) return;
    setSavingGlossary(true);
    try {
      const generated = await lmsApiService.generateGlossaryEntry({
        term: glTerm.trim(),
        subject: glSubject,
        grade: glGrade,
      });
      const subj = resolveSubjectMeta(generated.subject || glSubject);
      await onAddStudyToolItem('glossary', {
        term: generated.term || glTerm.trim(),
        ...subj,
        en: generated.en,
        zu: generated.zu || generated.en,
        st: generated.st || generated.en,
        nso: generated.nso || generated.en,
        af: generated.af || generated.en,
        aiGenerated: true,
      });
      setSourceFilter('all');
      setGlTerm('');
      setShowGlossaryForm('none');
      flashNotice('ok', 'AI multilingual glossary term added.');
    } catch (err) {
      flashNotice('err', err instanceof Error ? err.message : 'Failed to generate AI glossary term.');
    } finally {
      setSavingGlossary(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#26334A]">
            {isLearner ? 'Interactive Study Tools' : 'Student Study Tools Studio'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isLearner
              ? 'Flip flashcards, step through worked examples, listen to home-language definitions, and stay focused with your study timer.'
              : 'Create and manage flashcards, manual or AI worked examples, and multilingual glossary entries for your students.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-xl">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setToolTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                toolTab === t.id ? 'bg-white text-[#2457A6] shadow-xs' : 'text-slate-600 hover:text-[#26334A]'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {statusMsg && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium border ${
            statusMsg.kind === 'ok'
              ? 'bg-[#E8F7F5] border-teal-200 text-[#0F766E]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {toolTab !== 'timer' && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-2xl px-4 py-2.5">
          <div className="flex flex-wrap gap-1.5">
            {sourceFilterButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => {
                  setSourceFilter(btn.id);
                  setCardIdx(0);
                  setFlipped(false);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  sourceFilter === btn.id
                    ? 'bg-[#2457A6] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>{btn.label}</span>
                <span className={`tabular-nums text-[10px] ${sourceFilter === btn.id ? 'text-white/80' : 'text-slate-500'}`}>
                  {btn.count}
                </span>
              </button>
            ))}
          </div>
          {isLearner && (
            <span className="text-[11px] text-slate-500">
              Showing your items, your subject teachers&apos; items, and official admin items.
            </span>
          )}
          {isTeacher && (
            <span className="text-[11px] text-slate-500">
              Admin items can only be deleted by an administrator.
            </span>
          )}
        </div>
      )}

      {/* FLASHCARDS */}
      {toolTab === 'flashcards' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600 tabular-nums">
              Card {cards.length > 0 ? Math.min(cardIdx, cards.length - 1) + 1 : 0} of {cards.length}
              {isLearner && (
                <>
                  {' '}
                  · <strong className="text-[#0F766E]">{masteredCount} mastered</strong>
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => setShowAddCard((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Flashcard</span>
            </button>
          </div>

          {showAddCard && (
            <form
              onSubmit={(e) => void handleSaveFlashcard(e)}
              className="bg-white border border-slate-200 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-3"
            >
              {subjectOptions.length > 0 ? (
                <select
                  value={newFcSubject}
                  onChange={(e) => setNewFcSubject(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {subjectOptions.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder="Subject (e.g. Mathematics)"
                  value={newFcSubject}
                  onChange={(e) => setNewFcSubject(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              )}
              <input
                type="text"
                required
                placeholder="Question / Term (front)"
                value={newFcFront}
                onChange={(e) => setNewFcFront(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Answer / Explanation (back)"
                value={newFcBack}
                onChange={(e) => setNewFcBack(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="md:col-span-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddCard(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCard}
                  className="px-5 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D625B] disabled:opacity-60 cursor-pointer"
                >
                  {savingCard ? 'Saving...' : 'Save Flashcard'}
                </button>
              </div>
            </form>
          )}

          {cards.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-2">
              <p className="font-display font-bold text-sm text-[#26334A]">No flashcards in this view yet.</p>
              <p className="text-xs text-slate-500">
                Try switching the filter above or create a new flashcard.
              </p>
            </div>
          ) : (
            <>
              {activeCard && (
                <div className="max-w-2xl mx-auto space-y-4">
                  <motion.button
                    type="button"
                    key={`${activeCard.id}-${flipped ? 'back' : 'front'}`}
                    initial={{ opacity: 0.6, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.18 }}
                    onClick={() => setFlipped((f) => !f)}
                    className={`w-full min-h-[240px] rounded-3xl border p-8 flex flex-col items-center justify-center text-center gap-4 cursor-pointer transition-colors shadow-xs ${
                      flipped
                        ? 'bg-[#E8F7F5] border-teal-300 text-[#0F766E]'
                        : 'bg-white border-slate-200 text-[#26334A] hover:border-[#2457A6]/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider opacity-75">
                        {activeCard.subject} · {flipped ? 'Answer' : 'Tap to flip'}
                      </span>
                      {renderOriginBadge(activeCard)}
                    </div>
                    <p className="font-display text-xl sm:text-2xl font-bold leading-snug max-w-lg">
                      {flipped ? activeCard.back : activeCard.front}
                    </p>
                    {activeCard.createdByName && (
                      <span className="text-[11px] opacity-70">
                        Added by {activeCard.createdByName}
                        {activeCard.createdByRole ? ` (${activeCard.createdByRole})` : ''}
                      </span>
                    )}
                    {isLearner && activeCardMastered && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        Mastered
                      </span>
                    )}
                  </motion.button>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setFlipped(false);
                          setCardIdx((i) => (i - 1 + cards.length) % cards.length);
                        }}
                        className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                        aria-label="Previous flashcard"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFlipped(false);
                          setCardIdx((i) => (i + 1) % cards.length);
                        }}
                        className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                        aria-label="Next flashcard"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      {/* Read Aloud is strictly for students */}
                      {isLearner && (
                        <button
                          type="button"
                          onClick={() => speakText(flipped ? activeCard.back : activeCard.front)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Read Aloud</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {renderDeleteButton('flashcards', activeCard, 'Flashcard')}
                      {/* Mark Got It / Done is strictly for students */}
                      {isLearner && (
                        <button
                          type="button"
                          onClick={() => {
                            setMasteredIds((prev) =>
                              prev.includes(activeCard.id)
                                ? prev.filter((id) => id !== activeCard.id)
                                : [...prev, activeCard.id]
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                            activeCardMastered
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#2457A6] text-white hover:bg-[#1D4687]'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{activeCardMastered ? 'Got It!' : 'Mark Got It'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Quick-browse grid so users can jump to or delete any flashcard directly */}
              <div className="pt-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  All Flashcards in View ({cards.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {cards.map((c, idx) => {
                    const isActive = activeCard?.id === c.id;
                    return (
                      <div
                        key={c.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setCardIdx(idx);
                          setFlipped(false);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setCardIdx(idx);
                            setFlipped(false);
                          }
                        }}
                        className={`rounded-2xl border p-4 cursor-pointer transition-colors flex flex-col justify-between gap-3 ${
                          isActive
                            ? 'bg-[#EBF2FC]/60 border-[#2457A6]'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#0F766E]">{c.subject}</span>
                            {renderOriginBadge(c)}
                          </div>
                          <p className="font-semibold text-sm text-[#26334A] line-clamp-2">{c.front}</p>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <span className="text-[11px] text-slate-400 truncate">
                            {c.createdByName ? `By ${c.createdByName}` : 'Admin'}
                          </span>
                          {renderDeleteButton('flashcards', c, 'Flashcard', true)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* WORKED EXAMPLES */}
      {toolTab === 'worked' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600 tabular-nums">
              {workedExamples.length} step-by-step worked {workedExamples.length === 1 ? 'example' : 'examples'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowWorkedForm((v) => (v === 'manual' ? 'none' : 'manual'))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-[#26334A] text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Manually</span>
              </button>
              <button
                type="button"
                onClick={() => setShowWorkedForm((v) => (v === 'ai' ? 'none' : 'ai'))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Generate with AI</span>
              </button>
            </div>
          </div>

          {showWorkedForm === 'ai' && (
            <form
              onSubmit={(e) => void handleGenerateAiWorked(e)}
              className="bg-white border border-[#2457A6]/30 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#2457A6]">
                  <Sparkles className="w-4 h-4" />
                  <h2 className="font-display font-bold text-sm">AI Worked Example Generator</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWorkedForm('none')}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {subjectOptions.length > 0 ? (
                  <select
                    value={weSubject}
                    onChange={(e) => setWeSubject(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    {subjectOptions.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    placeholder="Subject (e.g. Mathematics)"
                    value={weSubject}
                    onChange={(e) => setWeSubject(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                )}
                <select
                  value={weGrade}
                  onChange={(e) => setWeGrade(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {GRADE_LEVELS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <select
                  value={weDifficulty}
                  onChange={(e) => setWeDifficulty(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Exam Challenge">Exam Challenge</option>
                </select>
                <input
                  type="text"
                  required
                  placeholder="Topic (e.g. Trigonometry identities)"
                  value={weTopic}
                  onChange={(e) => setWeTopic(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowWorkedForm('none')}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingWorked}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] disabled:opacity-60 cursor-pointer"
                >
                  {savingWorked ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Generate &amp; Save</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {showWorkedForm === 'manual' && (
            <form
              onSubmit={(e) => void handleSaveManualWorked(e)}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-sm text-[#26334A]">
                  Create Worked Example
                </h2>
                <button
                  type="button"
                  onClick={() => setShowWorkedForm('none')}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {subjectOptions.length > 0 ? (
                  <select
                    value={weSubject}
                    onChange={(e) => setWeSubject(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    {subjectOptions.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    placeholder="Subject (e.g. Mathematics)"
                    value={weSubject}
                    onChange={(e) => setWeSubject(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                )}
                <input
                  type="text"
                  required
                  placeholder="Topic (e.g. Simultaneous Equations)"
                  value={weTopic}
                  onChange={(e) => setWeTopic(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <textarea
                rows={2}
                required
                placeholder="Problem / question statement..."
                value={weProblem}
                onChange={(e) => setWeProblem(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Helpful hint (optional)"
                value={weHint}
                onChange={(e) => setWeHint(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <textarea
                rows={3}
                required
                placeholder="Step-by-step solution (put each step on its own line)..."
                value={weStepsText}
                onChange={(e) => setWeStepsText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Final answer (e.g. x = 4, y = -2)"
                value={weAnswer}
                onChange={(e) => setWeAnswer(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowWorkedForm('none')}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingWorked}
                  className="px-5 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D625B] disabled:opacity-60 cursor-pointer"
                >
                  {savingWorked ? 'Saving...' : 'Save Worked Example'}
                </button>
              </div>
            </form>
          )}

          {workedExamples.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-2">
              <p className="font-display font-bold text-sm text-[#26334A]">No worked examples in this view yet.</p>
              <p className="text-xs text-slate-500">
                Switch the filter above, add one manually, or generate one with AI.
              </p>
            </div>
          ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {workedExamples.map((ex) => {
              const state = stepProgress[ex.id] ?? { hint: false, stepsShown: 0, answer: false };
              return (
                <div
                  key={ex.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-semibold text-[#0F766E]">
                            {ex.subject} · {ex.topic}
                            {ex.aiGenerated ? ' · AI' : ''}
                          </p>
                          {renderOriginBadge(ex)}
                        </div>
                        {ex.createdByName && (
                          <p className="text-[11px] text-slate-400">
                            By {ex.createdByName}
                          </p>
                        )}
                      </div>
                      {renderDeleteButton('workedExamples', ex, 'Worked example', true)}
                    </div>
                    <p className="font-display font-bold text-base text-[#26334A]">{ex.problem}</p>

                    {state.hint && ex.hint && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900"
                      >
                        <strong>Hint:</strong> {ex.hint}
                      </motion.div>
                    )}

                    {ex.steps.slice(0, state.stepsShown).map((step, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="rounded-xl bg-[#F6F8FC] border border-slate-200 px-3 py-2 text-xs text-slate-700"
                      >
                        <strong>Step {i + 1}:</strong> {step}
                      </motion.div>
                    ))}

                    {state.answer && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-xs text-emerald-900 font-semibold"
                      >
                        Answer: {ex.answer}
                      </motion.div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
                    {!state.hint && ex.hint && (
                      <button
                        type="button"
                        onClick={() =>
                          setStepProgress((p) => ({ ...p, [ex.id]: { ...state, hint: true } }))
                        }
                        className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold cursor-pointer"
                      >
                        Show Hint
                      </button>
                    )}
                    {state.stepsShown < ex.steps.length && (
                      <button
                        type="button"
                        onClick={() =>
                          setStepProgress((p) => ({
                            ...p,
                            [ex.id]: { ...state, stepsShown: state.stepsShown + 1 },
                          }))
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#2457A6] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Show Step {state.stepsShown + 1}
                      </button>
                    )}
                    {!state.answer && (
                      <button
                        type="button"
                        onClick={() =>
                          setStepProgress((p) => ({
                            ...p,
                            [ex.id]: { hint: true, stepsShown: ex.steps.length, answer: true },
                          }))
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Show Answer
                      </button>
                    )}
                    {(state.hint || state.stepsShown > 0 || state.answer) && (
                      <button
                        type="button"
                        onClick={() =>
                          setStepProgress((p) => ({
                            ...p,
                            [ex.id]: { hint: false, stepsShown: 0, answer: false },
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-500 text-[11px] font-medium hover:bg-slate-100 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* HOME LANGUAGE GLOSSARY */}
      {toolTab === 'glossary' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLang(l.code)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    lang === l.code
                      ? 'bg-[#2457A6] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="Search key term..."
                value={glossarySearch}
                onChange={(e) => setGlossarySearch(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs min-w-[180px]"
              />
              <button
                type="button"
                onClick={() => setShowGlossaryForm((v) => (v === 'manual' ? 'none' : 'manual'))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#26334A] hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Term</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGlossaryForm((v) => (v === 'ai' ? 'none' : 'ai'))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI Define</span>
              </button>
            </div>
          </div>

          {showGlossaryForm === 'ai' && (
            <form
              onSubmit={(e) => void handleGenerateAiGlossary(e)}
              className="bg-white border border-[#2457A6]/30 rounded-2xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#2457A6]">
                  <Sparkles className="w-4 h-4" />
                  <h2 className="font-display font-bold text-sm">
                    AI Multilingual Glossary Generator (5 Languages)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGlossaryForm('none')}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Term (e.g. Osmosis, Depreciation)"
                  value={glTerm}
                  onChange={(e) => setGlTerm(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                {subjectOptions.length > 0 ? (
                  <select
                    value={glSubject}
                    onChange={(e) => setGlSubject(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    {subjectOptions.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    placeholder="Subject (e.g. Life Sciences)"
                    value={glSubject}
                    onChange={(e) => setGlSubject(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                )}
                <select
                  value={glGrade}
                  onChange={(e) => setGlGrade(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {GRADE_LEVELS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGlossaryForm('none')}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingGlossary}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] disabled:opacity-60 cursor-pointer"
                >
                  {savingGlossary ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Generate &amp; Save</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {showGlossaryForm === 'manual' && (
            <form
              onSubmit={(e) => void handleSaveManualGlossary(e)}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-sm text-[#26334A]">
                  Add Glossary Term
                </h2>
                <button
                  type="button"
                  onClick={() => setShowGlossaryForm('none')}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Key Term (e.g. Momentum)"
                  value={glTerm}
                  onChange={(e) => setGlTerm(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                {subjectOptions.length > 0 ? (
                  <select
                    value={glSubject}
                    onChange={(e) => setGlSubject(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    {subjectOptions.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    placeholder="Subject (e.g. Physical Sciences)"
                    value={glSubject}
                    onChange={(e) => setGlSubject(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                )}
              </div>
              <textarea
                rows={2}
                required
                placeholder="English definition (required)"
                value={glEn}
                onChange={(e) => setGlEn(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="isiZulu definition (optional)"
                  value={glZu}
                  onChange={(e) => setGlZu(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="Sesotho definition (optional)"
                  value={glSt}
                  onChange={(e) => setGlSt(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="Sepedi definition (optional)"
                  value={glNso}
                  onChange={(e) => setGlNso(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="Afrikaans definition (optional)"
                  value={glAf}
                  onChange={(e) => setGlAf(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGlossaryForm('none')}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingGlossary}
                  className="px-5 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D625B] disabled:opacity-60 cursor-pointer"
                >
                  {savingGlossary ? 'Saving...' : 'Save Term'}
                </button>
              </div>
            </form>
          )}

          {filteredGlossary.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-2">
              <p className="font-display font-bold text-sm text-[#26334A]">No glossary terms in this view yet.</p>
              <p className="text-xs text-slate-500">
                Switch the filter above, clear your search, or add a new term.
              </p>
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredGlossary.map((g) => (
              <div
                key={g.id || g.term}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[11px] font-semibold text-[#0F766E]">
                        {g.subject}
                        {g.aiGenerated ? ' · AI' : ''}
                      </p>
                      {renderOriginBadge(g)}
                    </div>
                    <h3 className="font-display font-bold text-base text-[#26334A]">{g.term}</h3>
                    {g.createdByName && (
                      <p className="text-[11px] text-slate-400">By {g.createdByName}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {renderDeleteButton('glossary', g, 'Glossary term', true)}
                    {/* Read Aloud is strictly for students */}
                    {isLearner && (
                      <button
                        type="button"
                        onClick={() => speakText(`${g.term}. ${g[lang]}`)}
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                        aria-label={`Read ${g.term} aloud`}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">{g[lang]}</p>
                {lang !== 'en' && (
                  <p className="text-xs text-slate-500 pt-1 border-t border-slate-100">
                    <strong>English:</strong> {g.en}
                  </p>
                )}
              </div>
            ))}
          </div>
          )}
        </div>
      )}

      {/* FOCUS TIMER (Students only) */}
      {isLearner && toolTab === 'timer' && (
        <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-6">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setTimerMode('focus');
                setSecondsLeft(25 * 60);
              }}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                timerMode === 'focus' ? 'bg-white text-[#2457A6] shadow-xs' : 'text-slate-600'
              }`}
            >
              25m Focus
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setTimerMode('break');
                setSecondsLeft(5 * 60);
              }}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                timerMode === 'break' ? 'bg-white text-[#0F766E] shadow-xs' : 'text-slate-600'
              }`}
            >
              5m Break
            </button>
          </div>

          <div className="relative w-48 h-48 mx-auto flex items-center justify-center">
            <svg className="w-48 h-48 -rotate-90" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="52" stroke="#E2E8F0" strokeWidth="8" fill="none" />
              <circle
                cx="60"
                cy="60"
                r="52"
                stroke={timerMode === 'focus' ? '#2457A6' : '#0F766E'}
                strokeWidth="8"
                fill="none"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 52}
                strokeDashoffset={2 * Math.PI * 52 * (1 - pct / 100)}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-4xl font-bold text-[#26334A] tabular-nums">
                {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
              </span>
              <span className="text-xs text-slate-500 mt-1">
                {timerMode === 'focus' ? 'Stay focused' : 'Rest & stretch'}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-semibold hover:bg-[#1D4687] cursor-pointer"
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{running ? 'Pause' : 'Start'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setSecondsLeft(timerMode === 'focus' ? 25 * 60 : 5 * 60);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Completed 25-minute focus sessions automatically count toward your daily study ring on your dashboard.
          </p>
        </div>
      )}
    </div>
  );
}
