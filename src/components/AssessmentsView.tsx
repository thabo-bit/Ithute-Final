import React, { useEffect, useRef, useState } from 'react';
import {
  ClipboardCheck,
  Plus,
  Sparkles,
  Clock,
  CheckCircle2,
  Send,
  AlertCircle,
  Edit3,
  Trash2,
  Maximize2,
  ShieldAlert,
  Lock,
  Image as ImageIcon,
  Upload,
  X,
  Award,
  RotateCcw,
  HelpCircle,
  CheckCheck,
  PlayCircle,
  Loader2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type {
  AnswerEntry,
  Assessment,
  AssessmentQuestion,
  DirectoryMember,
  LearningGroup,
  QuestionType,
  Subject,
  Submission,
  UserProfile,
} from '../types/lms';
import { authFetch } from '../lib/apiSession';
import { parseApiJson } from '../lib/apiClient';
import { lmsApiService } from '../services/lmsApiService';
import { GRADE_LEVELS, getPhaseForGrade } from '../data/capsCurriculum';

const TERM_OPTIONS = ['Term 1', 'Term 2', 'Term 3', 'Term 4'] as const;

const TEST_BADGE_PRESETS = [
  'Top Scorer',
  'Most Improved',
  'Great Effort',
  'Problem Solver',
  'Star Performer',
  'Neat Work',
] as const;

const INLINE_TAG_RE =
  /(<u>([\s\S]*?)<\/u>|<b>([\s\S]*?)<\/b>|<strong>([\s\S]*?)<\/strong>|<i>([\s\S]*?)<\/i>|<em>([\s\S]*?)<\/em>|<mark>([\s\S]*?)<\/mark>|<sup>([\s\S]*?)<\/sup>|<sub>([\s\S]*?)<\/sub>|<br\s*\/?>|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\n]+)\*)/gi;

/**
 * Safely renders inline HTML emphasis tags (<u>, <b>, <i>, <mark>, <sup>, <sub>, <br>)
 * and simple markdown (**bold**, __underline__, *italic*) as pure React nodes.
 */
function renderFormattedInline(input: string, keyPrefix: string, depth = 0): React.ReactNode[] {
  if (!input) return [];
  if (depth > 4) return [input];

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let matchIndex = 0;
  const regex = new RegExp(INLINE_TAG_RE.source, INLINE_TAG_RE.flags);
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(input.slice(lastIndex, match.index));
    }

    const full = match[0];
    const key = `${keyPrefix}-${depth}-${matchIndex++}`;

    if (/^<br\s*\/?>$/i.test(full)) {
      nodes.push(<br key={key} />);
    } else if (match[2] !== undefined || match[11] !== undefined) {
      const inner = match[2] ?? match[11];
      nodes.push(
        <u key={key} className="underline decoration-2 decoration-[#2457A6] underline-offset-4 font-semibold">
          {renderFormattedInline(inner, key, depth + 1)}
        </u>
      );
    } else if (match[3] !== undefined || match[4] !== undefined || match[10] !== undefined) {
      const inner = match[3] ?? match[4] ?? match[10];
      nodes.push(
        <strong key={key} className="font-semibold text-[#26334A]">
          {renderFormattedInline(inner, key, depth + 1)}
        </strong>
      );
    } else if (match[5] !== undefined || match[6] !== undefined || match[12] !== undefined) {
      const inner = match[5] ?? match[6] ?? match[12];
      nodes.push(
        <em key={key} className="italic">
          {renderFormattedInline(inner, key, depth + 1)}
        </em>
      );
    } else if (match[7] !== undefined) {
      nodes.push(
        <mark key={key} className="bg-amber-100 text-[#26334A] px-1 rounded">
          {renderFormattedInline(match[7], key, depth + 1)}
        </mark>
      );
    } else if (match[8] !== undefined) {
      nodes.push(<sup key={key}>{renderFormattedInline(match[8], key, depth + 1)}</sup>);
    } else if (match[9] !== undefined) {
      nodes.push(<sub key={key}>{renderFormattedInline(match[9], key, depth + 1)}</sub>);
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < input.length) {
    nodes.push(input.slice(lastIndex));
  }
  return nodes;
}

function FormattedQuestionText({ text }: { text?: string }) {
  if (!text) return null;
  return <>{renderFormattedInline(text, 'qt')}</>;
}

interface AssessmentsViewProps {
  profile: UserProfile;
  subjects: Subject[];
  directory?: DirectoryMember[];
  groups?: LearningGroup[];
  assessments: Assessment[];
  submissions: Submission[];
  onCreateAssessment: (payload: Omit<Assessment, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateAssessment: (id: string, updates: Partial<Assessment>) => Promise<void>;
  onPublishAssessment: (id: string) => Promise<void>;
  onDeleteAssessment?: (id: string) => Promise<void>;
  onAcknowledgeAssessment?: (id: string) => Promise<void>;
  onUpdateSubmissionBadges?: (submissionId: string, badges: string[]) => Promise<void>;
  onSendHelpRequest?: (payload: {
    topic: string;
    subjectId?: string;
    message: string;
    linkTab?: string;
  }) => Promise<void>;
  onSubmitAttempt: (
    assessment: Assessment,
    answers: AnswerEntry[],
    autoScore: number,
    percentage: number,
    fullscreenExitCount?: number
  ) => Promise<void>;
  onMarkSubmission: (
    submission: Submission,
    finalScore: number,
    feedback: string
  ) => Promise<void>;
}

const DEFAULT_QUESTION: AssessmentQuestion = {
  id: 'q1',
  type: 'multiple_choice',
  prompt: '',
  options: ['', '', '', ''],
  correctAnswer: '',
  marks: 5,
  explanation: '',
};

function formatDateTimeDisplay(val?: string): string {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AssessmentsView(props: AssessmentsViewProps) {
  const {
    profile,
    subjects,
    directory = [],
    groups = [],
    assessments,
    submissions,
    onCreateAssessment,
    onUpdateAssessment,
    onPublishAssessment,
    onDeleteAssessment,
    onAcknowledgeAssessment,
    onUpdateSubmissionBadges,
    onSendHelpRequest,
    onSubmitAttempt,
    onMarkSubmission,
  } = props;

  const isStaff = profile.role === 'admin' || profile.role === 'teacher';
  const isAdmin = profile.role === 'admin';
  const isTeacher = profile.role === 'teacher';
  const isParent = profile.role === 'parent';

  const myDir = React.useMemo(
    () =>
      directory.find(
        (d) =>
          d.authUid === profile.uid ||
          d.id === profile.uid ||
          (profile.email && d.email?.toLowerCase() === profile.email.toLowerCase())
      ) ?? null,
    [directory, profile.uid, profile.email]
  );

  const parentChildren = React.useMemo(() => {
    if (!isParent) return [] as DirectoryMember[];
    const myIds = new Set<string>([profile.uid]);
    if (myDir?.id) myIds.add(myDir.id);
    if (myDir?.authUid) myIds.add(myDir.authUid);
    const linked = new Set<string>([
      ...(profile.linkedChildUids ?? []),
      ...(myDir?.childIds ?? []),
    ]);
    return directory.filter(
      (d) =>
        d.role === 'learner' &&
        (linked.has(d.id) ||
          (d.authUid ? linked.has(d.authUid) : false) ||
          Boolean(d.parentIds && d.parentIds.some((pid) => myIds.has(pid))))
    );
  }, [isParent, directory, profile.uid, profile.linkedChildUids, myDir]);

  const [selectedChildId, setSelectedChildId] = useState('');
  const activeChild =
    parentChildren.find((c) => c.id === selectedChildId) ?? parentChildren[0] ?? null;

  const [tab, setTab] = useState<'available' | 'drafts' | 'marking' | 'results'>('available');

  // Manual & AI Creation / Editing State
  const [showCreator, setShowCreator] = useState(false);
  const [editingAssessmentId, setEditingAssessmentId] = useState<string | null>(null);
  const [editingStatus, setEditingStatus] = useState<Assessment['status']>('published');
  const [title, setTitle] = useState('');
  const [asmtType, setAsmtType] = useState<Assessment['type']>('quiz');
  const [term, setTerm] = useState<string>('Term 1');
  const [grade, setGrade] = useState(
    profile.role === 'learner' && profile.grade ? profile.grade : 'Grade 11'
  );
  const [subjectId, setSubjectId] = useState(subjects[0]?.id || 'subj-math');
  const [topic, setTopic] = useState('');
  const [instructions, setInstructions] = useState('Read each question carefully before submitting.');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [coverImageName, setCoverImageName] = useState('');
  const [coverImageObjectPath, setCoverImageObjectPath] = useState('');
  const [coverImageBucket, setCoverImageBucket] = useState('');
  const [uploadingCoverImage, setUploadingCoverImage] = useState(false);
  const [uploadingQIdx, setUploadingQIdx] = useState<number | null>(null);
  const [timeLimit, setTimeLimit] = useState(20);
  const [passMark, setPassMark] = useState(50);
  const [openDate, setOpenDate] = useState('');
  const [closeDate, setCloseDate] = useState('');
  const [dueDate, setDueDate] = useState('2026-12-24');
  const [allowRetry, setAllowRetry] = useState(true);
  const [randomizeQuestions, setRandomizeQuestions] = useState(false);
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([{ ...DEFAULT_QUESTION }]);
  const [savingAssessment, setSavingAssessment] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // AI Draft Generator State (mirrors all manual settings)
  const [showAiGen, setShowAiGen] = useState(false);
  const [aiTopic, setAiTopic] = useState('Quadratic Equations');
  const [aiDifficulty, setAiDifficulty] = useState('Intermediate');
  const [aiCount, setAiCount] = useState(5);
  const [aiMarks, setAiMarks] = useState(25);
  const [aiMinutes, setAiMinutes] = useState(25);
  const [aiPassMark, setAiPassMark] = useState(50);
  const [aiDescription, setAiDescription] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Delete Quiz & Acknowledge State
  const [deleteTarget, setDeleteTarget] = useState<Assessment | null>(null);
  const [deletingQuiz, setDeletingQuiz] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Active Exam Runner & Fullscreen Proctoring State
  const [pendingExam, setPendingExam] = useState<Assessment | null>(null);
  const [takingAssessment, setTakingAssessment] = useState<Assessment | null>(null);
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [fullscreenExitCount, setFullscreenExitCount] = useState(0);
  const [proctorWarningOpen, setProctorWarningOpen] = useState(false);
  const autoSubmittingRef = useRef(false);
  const lastViolationAtRef = useRef(0);

  // Instant Practice Mode State (self-paced, immediate feedback, retry missed)
  const [practiceAssessment, setPracticeAssessment] = useState<Assessment | null>(null);
  const [practiceQuestions, setPracticeQuestions] = useState<AssessmentQuestion[]>([]);
  const [practiceIdx, setPracticeIdx] = useState(0);
  const [practiceAnswers, setPracticeAnswers] = useState<Record<string, string>>({});
  const [practiceRevealed, setPracticeRevealed] = useState<Record<string, boolean>>({});
  const [practiceDone, setPracticeDone] = useState(false);
  const [helpSentMap, setHelpSentMap] = useState<Record<string, boolean>>({});
  const [helpSending, setHelpSending] = useState(false);

  // Marking Modal & Badge Award State
  const [markingSub, setMarkingSub] = useState<Submission | null>(null);
  const [markScore, setMarkScore] = useState(0);
  const [markFeedback, setMarkFeedback] = useState('');
  const [markBadges, setMarkBadges] = useState<string[]>([]);
  const [customBadgeInput, setCustomBadgeInput] = useState('');
  const [markError, setMarkError] = useState<string | null>(null);
  const [savingMark, setSavingMark] = useState(false);

  // Quick Badge Modal (for Results table)
  const [badgeModalSub, setBadgeModalSub] = useState<Submission | null>(null);
  const [badgeModalList, setBadgeModalList] = useState<string[]>([]);
  const [badgeModalCustom, setBadgeModalCustom] = useState('');
  const [savingBadges, setSavingBadges] = useState(false);

  const finishRef = useRef<() => Promise<void>>(async () => undefined);

  const teacherKeys = React.useMemo(() => {
    const keys = new Set<string>([profile.uid]);
    if (myDir?.id) keys.add(myDir.id);
    if (myDir?.authUid) keys.add(myDir.authUid);
    return keys;
  }, [profile.uid, myDir?.id, myDir?.authUid]);

  const teacherAssignedScope = React.useMemo(() => {
    const pairs = new Map<string, Set<string>>();
    const allAssignedSubjectIds = new Set<string>();
    const addPair = (g: string | undefined, sid: string | undefined) => {
      if (!sid) return;
      allAssignedSubjectIds.add(sid);
      if (g && g !== 'All Grades') {
        const set = pairs.get(g) ?? new Set<string>();
        set.add(sid);
        pairs.set(g, set);
      }
    };

    const rawAssignments = [
      ...(profile.teachingAssignments ?? []),
      ...(myDir?.teachingAssignments ?? []),
    ];
    rawAssignments.forEach((a) => addPair(a.grade, a.subjectId));

    const directSubjectIds = [
      ...(profile.subjectIds ?? []),
      ...(myDir?.subjectIds ?? []),
    ];
    directSubjectIds.forEach((sid) => allAssignedSubjectIds.add(sid));

    subjects.forEach((s) => {
      if ((s.teacherUids ?? []).some((uid) => teacherKeys.has(uid))) {
        allAssignedSubjectIds.add(s.id);
        (s.grades ?? []).forEach((g) => addPair(g, s.id));
      }
    });

    groups.forEach((g) => {
      if ((g.teacherIds ?? []).some((tid) => teacherKeys.has(tid))) {
        (g.subjectIds ?? []).forEach((sid) => addPair(g.grade, sid));
      }
    });

    const gradesList = pairs.size > 0
      ? GRADE_LEVELS.filter((g) => pairs.has(g))
      : allAssignedSubjectIds.size > 0
      ? GRADE_LEVELS.filter((g) => {
          const phase = getPhaseForGrade(g);
          return subjects.some(
            (s) =>
              allAssignedSubjectIds.has(s.id) &&
              s.status !== 'inactive' &&
              (!s.grades?.length ? s.phase === phase : s.grades.includes(g))
          );
        })
      : [];

    return {
      pairs,
      allAssignedSubjectIds,
      grades: gradesList,
      hasAnyAssignment: allAssignedSubjectIds.size > 0,
    };
  }, [profile.teachingAssignments, profile.subjectIds, myDir, subjects, groups, teacherKeys]);

  const availableGradeOptions = React.useMemo(() => {
    if (isTeacher) {
      return teacherAssignedScope.grades;
    }
    return [...GRADE_LEVELS];
  }, [isTeacher, teacherAssignedScope.grades]);

  const manualTotalMarks = React.useMemo(
    () => questions.reduce((sum, q) => sum + (Number(q.marks) > 0 ? Number(q.marks) : 0), 0),
    [questions]
  );

  const manualPassPct = Math.max(1, Math.min(100, Number(passMark) || 50));
  const aiPassPct = Math.max(1, Math.min(100, Number(aiPassMark) || 50));

  useEffect(() => {
    if (isTeacher && availableGradeOptions.length > 0 && !availableGradeOptions.includes(grade as (typeof GRADE_LEVELS)[number])) {
      setGrade(availableGradeOptions[0]);
    }
  }, [isTeacher, availableGradeOptions, grade]);

  useEffect(() => {
    if (!takingAssessment || secondsLeft === null) return;
    if (secondsLeft <= 0) return;
    const t = setInterval(() => setSecondsLeft((s) => (s !== null && s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [takingAssessment, secondsLeft]);

  const resetCreatorForm = () => {
    setEditingAssessmentId(null);
    setEditingStatus('published');
    setTitle('');
    setAsmtType('quiz');
    setTerm('Term 1');
    const defaultGrade =
      isTeacher && availableGradeOptions.length > 0
        ? availableGradeOptions[0]
        : profile.role === 'learner' && profile.grade
        ? profile.grade
        : 'Grade 11';
    setGrade(defaultGrade);
    setSubjectId(subjectsForSelectedGrade[0]?.id || subjects[0]?.id || '');
    setTopic('');
    setInstructions('Read each question carefully before submitting.');
    setCoverImageUrl('');
    setCoverImageName('');
    setCoverImageObjectPath('');
    setCoverImageBucket('');
    setTimeLimit(20);
    setPassMark(50);
    setOpenDate('');
    setCloseDate('');
    setDueDate('2026-12-24');
    setAllowRetry(true);
    setRandomizeQuestions(false);
    setSaveError(null);
    setQuestions([{ ...DEFAULT_QUESTION, options: ['', '', '', ''] }]);
  };

  const handleCoverImageUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingCoverImage(true);
    setSaveError(null);
    try {
      const uploaded = await lmsApiService.uploadQuizImage(file);
      setCoverImageUrl(uploaded.url);
      setCoverImageName(uploaded.fileName);
      setCoverImageObjectPath(uploaded.objectPath || '');
      setCoverImageBucket(uploaded.bucket || '');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to upload quiz picture.');
    } finally {
      setUploadingCoverImage(false);
    }
  };

  const handleQuestionImageUpload = async (qIdx: number, file: File | null) => {
    if (!file) return;
    setUploadingQIdx(qIdx);
    setSaveError(null);
    try {
      const uploaded = await lmsApiService.uploadQuizImage(file);
      setQuestions((prev) =>
        prev.map((item, idx) =>
          idx === qIdx
            ? {
                ...item,
                imageUrl: uploaded.url,
                imageName: uploaded.fileName,
                imageObjectPath: uploaded.objectPath || '',
                imageBucket: uploaded.bucket || '',
              }
            : item
        )
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to upload question picture.');
    } finally {
      setUploadingQIdx(null);
    }
  };

  const startPracticeMode = (a: Assessment, subset?: AssessmentQuestion[]) => {
    const pool = subset && subset.length > 0 ? subset : a.questions;
    if (!pool.length) return;
    setPracticeAssessment(a);
    setPracticeQuestions(pool);
    setPracticeIdx(0);
    setPracticeAnswers({});
    setPracticeRevealed({});
    setPracticeDone(false);
  };

  const handleStuckHelp = async (contextTopic: string, subjectIdRef: string, questionPrompt?: string) => {
    if (!onSendHelpRequest || helpSending) return;
    const key = `${contextTopic}-${questionPrompt || ''}`;
    setHelpSending(true);
    try {
      await onSendHelpRequest({
        topic: contextTopic,
        subjectId: subjectIdRef,
        message: questionPrompt
          ? `I need help understanding this question: "${questionPrompt.slice(0, 180)}"`
          : `I am stuck on ${contextTopic} and would appreciate guidance.`,
        linkTab: 'assessments',
      });
      setHelpSentMap((prev) => ({ ...prev, [key]: true }));
      setStatusBanner('Your teacher has been notified that you need help with this question.');
      setTimeout(() => setStatusBanner(null), 4000);
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Could not send help request right now.');
    } finally {
      setHelpSending(false);
    }
  };

  const startEditingAssessment = (a: Assessment) => {
    setEditingAssessmentId(a.id);
    setEditingStatus(a.status);
    setTitle(a.title);
    setAsmtType(a.type);
    setTerm(a.term || 'Term 1');
    setGrade(a.grade || 'Grade 11');
    setSubjectId(a.subjectId || subjects[0]?.id || 'subj-math');
    setTopic(a.topic || '');
    setInstructions(a.instructions || 'Read each question carefully before submitting.');
    setCoverImageUrl(a.imageUrl || '');
    setCoverImageName(a.imageName || '');
    setCoverImageObjectPath(a.imageObjectPath || '');
    setCoverImageBucket(a.imageBucket || '');
    setTimeLimit(a.timeLimitMinutes ?? 20);
    const normalizedPassPct =
      typeof a.passMark === 'number' && a.passMark > 0 && a.passMark <= 100
        ? a.passMark
        : 50;
    setPassMark(normalizedPassPct);
    setOpenDate(a.openDate || '');
    setCloseDate(a.closeDate || '');
    setDueDate(a.dueDate || '2026-12-24');
    setAllowRetry(a.allowRetry !== false);
    setRandomizeQuestions(Boolean(a.randomizeQuestions));
    const clonedQuestions: AssessmentQuestion[] =
      a.questions && a.questions.length > 0
        ? a.questions.map((q, idx) => ({
            ...q,
            id: q.id || `q${idx + 1}`,
            options:
              q.type === 'multiple_choice'
                ? q.options && q.options.length >= 2
                  ? [...q.options]
                  : ['', '', '', '']
                : q.type === 'true_false'
                ? ['True', 'False']
                : [],
            correctAnswer: q.correctAnswer || '',
            marks: Number(q.marks) || 5,
          }))
        : [{ ...DEFAULT_QUESTION, options: ['', '', '', ''] }];
    setQuestions(clonedQuestions);
    setShowAiGen(false);
    setShowCreator(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const beginExamSession = (a: Assessment, requireFullscreen: boolean) => {
    if (requireFullscreen) {
      try {
        void document.documentElement.requestFullscreen?.().catch(() => undefined);
      } catch {
        // Ignore fullscreen rejection on unsupported embedded browsers
      }
    }
    autoSubmittingRef.current = false;
    lastViolationAtRef.current = Date.now();
    setPendingExam(null);
    setTakingAssessment(a);
    setCurrentQIdx(0);
    setResponses({});
    setConfirmSubmit(false);
    setFullscreenExitCount(0);
    setProctorWarningOpen(false);
    setSecondsLeft(a.timeLimitMinutes && a.timeLimitMinutes > 0 ? a.timeLimitMinutes * 60 : null);
  };

  const exitExamFullscreen = () => {
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => undefined);
      }
    } catch {
      // Ignore exit fullscreen error
    }
  };

  const handleFinishAssessment = async () => {
    if (!takingAssessment) return;
    const snapshotAssessment = takingAssessment;
    const snapshotResponses = { ...responses };
    const snapshotExits = fullscreenExitCount;
    let autoScore = 0;
    const answers: AnswerEntry[] = snapshotAssessment.questions.map((q) => {
      const resp = (snapshotResponses[q.id] ?? '').trim();
      let awarded = 0;
      if (
        (q.type === 'multiple_choice' || q.type === 'true_false' || q.type === 'fill_blank') &&
        q.correctAnswer &&
        resp.toLowerCase() === q.correctAnswer.trim().toLowerCase()
      ) {
        awarded = q.marks;
        autoScore += q.marks;
      }
      return { questionId: q.id, response: resp, marksAwarded: awarded };
    });
    const pct = snapshotAssessment.totalMarks > 0
      ? Math.round((autoScore / snapshotAssessment.totalMarks) * 100)
      : 0;
    exitExamFullscreen();
    setTakingAssessment(null);
    setSecondsLeft(null);
    setConfirmSubmit(false);
    setProctorWarningOpen(false);
    try {
      await onSubmitAttempt(snapshotAssessment, answers, autoScore, pct, snapshotExits);
      setStatusBanner('Submitted! Your test is waiting for review by your teacher.');
      setTimeout(() => setStatusBanner(null), 6000);
      setTab('results');
    } finally {
      autoSubmittingRef.current = false;
    }
  };

  finishRef.current = handleFinishAssessment;

  // Auto-submit and close immediately when countdown timer reaches 0
  useEffect(() => {
    if (!takingAssessment || secondsLeft !== 0 || autoSubmittingRef.current) return;
    autoSubmittingRef.current = true;
    void finishRef.current();
  }, [takingAssessment, secondsLeft]);

  // Fullscreen & tab visibility proctoring for learners during active quiz/test
  useEffect(() => {
    if (!takingAssessment || isStaff) return;

    const recordViolation = () => {
      const now = Date.now();
      if (now - lastViolationAtRef.current < 1000) return;
      lastViolationAtRef.current = now;
      setFullscreenExitCount((c) => c + 1);
      setProctorWarningOpen(true);
    };

    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        recordViolation();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        recordViolation();
      }
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [takingAssessment, isStaff]);

  const getSubjectsForGrade = React.useCallback(
    (targetGrade: string) => {
      const active = subjects.filter((s) => s.status !== 'inactive');
      if (isTeacher) {
        const assignedForGrade = teacherAssignedScope.pairs.get(targetGrade);
        if (assignedForGrade && assignedForGrade.size > 0) {
          return active.filter((s) => assignedForGrade.has(s.id));
        }
        if (teacherAssignedScope.allAssignedSubjectIds.size > 0) {
          const matched = active.filter(
            (s) =>
              teacherAssignedScope.allAssignedSubjectIds.has(s.id) &&
              (!s.grades?.length || s.grades.includes(targetGrade) || s.phase === getPhaseForGrade(targetGrade))
          );
          return matched.length > 0
            ? matched
            : active.filter((s) => teacherAssignedScope.allAssignedSubjectIds.has(s.id));
        }
        return [];
      }
      const matched = active.filter(
        (s) => !s.grades?.length || s.grades.includes(targetGrade) || s.phase === getPhaseForGrade(targetGrade)
      );
      return matched.length > 0 ? matched : active;
    },
    [subjects, isTeacher, teacherAssignedScope]
  );

  const subjectsForSelectedGrade = React.useMemo(
    () => getSubjectsForGrade(grade),
    [getSubjectsForGrade, grade]
  );

  useEffect(() => {
    if (subjectsForSelectedGrade.length > 0 && !subjectsForSelectedGrade.some((s) => s.id === subjectId)) {
      setSubjectId(subjectsForSelectedGrade[0].id);
    } else if (isTeacher && subjectsForSelectedGrade.length === 0 && subjectId) {
      setSubjectId('');
    }
  }, [subjectsForSelectedGrade, subjectId, isTeacher]);

  const handleGradeChange = (nextGrade: string) => {
    setGrade(nextGrade);
    const matched = getSubjectsForGrade(nextGrade);
    if (matched.length > 0 && !matched.some((s) => s.id === subjectId)) {
      setSubjectId(matched[0].id);
      const firstTopic = matched[0].topicsByGrade?.[nextGrade]?.[0] ?? matched[0].learningAreas?.[0];
      if (firstTopic) setAiTopic(firstTopic);
    } else if (matched.length === 0) {
      setSubjectId('');
    }
  };

  const handleAiGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiLoading(true);
    setAiError(null);
    try {
      const subj = subjects.find((s) => s.id === subjectId);
      const subjName = subj?.name ?? 'Mathematics';
      const schoolPhase = getPhaseForGrade(grade);
      const curriculumTopics = subj?.topicsByGrade?.[grade] ?? subj?.learningAreas ?? [];
      const resp = await authFetch('/api/gemini/generate-assessment', {
        method: 'POST',
        body: JSON.stringify({
          type: asmtType,
          term,
          subjectName: subjName,
          grade,
          schoolPhase,
          topic: aiTopic,
          curriculumTopics,
          difficulty: aiDifficulty,
          questionCount: aiCount,
          totalMarks: aiMarks,
          timeLimitMinutes: Math.max(5, Number(aiMinutes) || 25),
          description: aiDescription.trim(),
          questionTypes: ['multiple_choice', 'true_false', 'short_answer', 'fill_blank'],
        }),
      });
      const data = await parseApiJson<{
        error?: string;
        title?: string;
        instructions?: string;
        questions?: AssessmentQuestion[];
      }>(resp, 'Failed to generate AI assessment.');
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to generate AI assessment.');
      }
      const generatedQuestions: AssessmentQuestion[] = (data.questions || []).map(
        (q: AssessmentQuestion, idx: number) => ({
          id: q.id || `aiq-${idx + 1}`,
          type: (q.type as QuestionType) || 'multiple_choice',
          prompt: q.prompt,
          options: q.options || [],
          correctAnswer: q.correctAnswer || '',
          marks: Number(q.marks) || 5,
          explanation: q.explanation || '',
        })
      );
      const total = generatedQuestions.reduce((acc, q) => acc + q.marks, 0);
      await onCreateAssessment({
        title: title.trim() || data.title || `${subjName}: ${aiTopic} (AI Draft)`,
        type: asmtType,
        term,
        subjectId,
        grade,
        schoolPhase,
        topic: aiTopic,
        instructions: aiDescription.trim() || data.instructions || instructions || 'Review carefully before publishing.',
        totalMarks: total,
        passMark: aiPassPct,
        timeLimitMinutes: Math.max(5, Number(aiMinutes) || 25),
        openDate: openDate || undefined,
        closeDate: closeDate || undefined,
        dueDate,
        status: 'draft',
        aiGenerated: true,
        allowRetry,
        randomizeQuestions,
        questions: generatedQuestions,
        teacherUid: profile.uid,
        teacherName: profile.fullName,
        groupIds: [],
      });
      setAiDescription('');
      setShowAiGen(false);
      setTab('drafts');
      setStatusBanner('AI draft created with your exact schedule, marks, and settings.');
      setTimeout(() => setStatusBanner(null), 4000);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const learnerRegisteredIds = React.useMemo(() => {
    if (isParent && activeChild) {
      const ids = new Set<string>(activeChild.subjectIds ?? []);
      if (activeChild.homeLanguageId) ids.add(activeChild.homeLanguageId);
      return ids;
    }
    const ids = new Set<string>(profile.subjectIds ?? []);
    if (profile.homeLanguageId) ids.add(profile.homeLanguageId);
    return ids;
  }, [isParent, activeChild, profile.subjectIds, profile.homeLanguageId]);

  const activeChildIds = React.useMemo(() => {
    if (!isParent || !activeChild) return new Set<string>();
    return new Set<string>(
      [activeChild.id, activeChild.authUid].filter((v): v is string => Boolean(v))
    );
  }, [isParent, activeChild]);

  const visibleAssessments = React.useMemo(() => {
    if (isTeacher) {
      return assessments.filter((a) => teacherKeys.has(a.teacherUid || ''));
    }
    return assessments;
  }, [assessments, isTeacher, teacherKeys]);

  const teacherAssessmentIds = React.useMemo(
    () => new Set(visibleAssessments.map((a) => a.id)),
    [visibleAssessments]
  );

  const publishedList = visibleAssessments.filter((a) => {
    if (a.status !== 'published') return false;
    if (isParent) {
      if (!activeChild) return false;
      const hasAssignedSubjects = learnerRegisteredIds.size > 0;
      const matchesSubject = hasAssignedSubjects
        ? learnerRegisteredIds.has(a.subjectId)
        : true;
      const matchesGrade = !activeChild.grade || !a.grade || a.grade === activeChild.grade;
      return matchesSubject && matchesGrade;
    }
    if (profile.role !== 'learner') return true;
    const hasAssignedSubjects =
      Boolean(profile.subjectIds && profile.subjectIds.length > 0) ||
      Boolean(profile.homeLanguageId);
    const matchesSubject = hasAssignedSubjects
      ? learnerRegisteredIds.has(a.subjectId)
      : true;
    const matchesGrade = !profile.grade || !a.grade || a.grade === profile.grade;
    return matchesSubject && matchesGrade;
  });
  const draftList = visibleAssessments.filter((a) => a.status === 'draft');
  const visibleSubmissions =
    profile.role === 'learner'
      ? submissions.filter((s) => s.learnerUid === profile.uid)
      : isParent
      ? activeChild
        ? submissions.filter(
            (s) =>
              activeChildIds.has(s.learnerUid) || s.learnerName === activeChild.fullName
          )
        : []
      : isTeacher
      ? submissions.filter((s) => teacherAssessmentIds.has(s.assessmentId))
      : submissions;
  const markingList = visibleSubmissions.filter((s) => s.status === 'submitted');

  // Exam Runner View (Learners & Staff only — never accessible to Parents)
  if (takingAssessment && !isParent) {
    const q = takingAssessment.questions[currentQIdx];
    const mins = secondsLeft !== null ? Math.floor(secondsLeft / 60) : null;
    const secs = secondsLeft !== null ? secondsLeft % 60 : null;
    const answeredCount = takingAssessment.questions.filter(
      (item) => (responses[item.id] ?? '').trim().length > 0
    ).length;

    return (
      <div className="max-w-4xl mx-auto space-y-6">
        {!isStaff && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
            <div className="flex items-center gap-2 font-medium">
              <Maximize2 className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Fullscreen Exam Mode Active — Exiting fullscreen or switching tabs is recorded as cheating.
              </span>
            </div>
            <span className="font-semibold tabular-nums">
              {fullscreenExitCount > 0
                ? `${fullscreenExitCount} fullscreen warning${fullscreenExitCount === 1 ? '' : 's'} recorded`
                : 'Integrity verified'}
            </span>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#25A89A] font-medium">
              {takingAssessment.grade} · {takingAssessment.totalMarks} Total Marks
            </p>
            <h1 className="font-display text-xl font-bold text-[#26334A]">{takingAssessment.title}</h1>
          </div>
          <div className="flex items-center gap-4">
            {mins !== null && secs !== null && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 font-mono text-sm font-semibold tabular-nums">
                <Clock className="w-4 h-4" />
                <span>
                  {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                exitExamFullscreen();
                setTakingAssessment(null);
                setProctorWarningOpen(false);
              }}
              className="text-xs font-medium text-slate-500 hover:text-slate-700 cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>

        {/* Question Progress Navigation */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {takingAssessment.questions.map((item, idx) => {
              const isAnswered = (responses[item.id] ?? '').trim().length > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCurrentQIdx(idx)}
                  className={`w-9 h-9 rounded-xl text-xs font-semibold tabular-nums cursor-pointer ${
                    idx === currentQIdx
                      ? 'bg-[#2457A6] text-white'
                      : isAnswered
                      ? 'bg-[#E8F7F5] text-[#25A89A]'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {answeredCount}/{takingAssessment.questions.length} answered
          </span>
        </div>

        {/* Active Question */}
        {q && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            {takingAssessment.imageUrl && currentQIdx === 0 && (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                <img
                  src={takingAssessment.imageUrl}
                  alt={takingAssessment.imageName || takingAssessment.title}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-72 object-contain mx-auto"
                />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Question {currentQIdx + 1} of {takingAssessment.questions.length} ·{' '}
                {q.type.replace('_', ' ')}
              </span>
              <div className="flex items-center gap-3">
                {onSendHelpRequest && !isStaff && (
                  <button
                    type="button"
                    disabled={helpSending || helpSentMap[`${takingAssessment.title}-${q.prompt}`]}
                    onClick={() => void handleStuckHelp(takingAssessment.title, takingAssessment.subjectId, q.prompt)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:text-amber-900 disabled:text-emerald-700 cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>{helpSentMap[`${takingAssessment.title}-${q.prompt}`] ? 'Teacher Notified' : "I'm Stuck"}</span>
                  </button>
                )}
                <span className="font-semibold text-[#2457A6] tabular-nums">{q.marks} marks</span>
              </div>
            </div>
            <p className="text-base font-medium text-[#26334A] leading-relaxed">
              <FormattedQuestionText text={q.prompt} />
            </p>
            {q.imageUrl && (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 p-2">
                <img
                  src={q.imageUrl}
                  alt={q.imageName || `Question ${currentQIdx + 1} diagram`}
                  referrerPolicy="no-referrer"
                  className="max-h-72 w-auto object-contain mx-auto rounded-lg"
                />
              </div>
            )}

            {(q.type === 'multiple_choice' || q.type === 'true_false') && q.options ? (
              <div className="space-y-2.5">
                {q.options.map((opt, optIdx) => (
                  <label
                    key={`${q.id}-${optIdx}`}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                      responses[q.id] === opt
                        ? 'border-[#2457A6] bg-[#EBF2FC]'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name={q.id}
                      value={opt}
                      checked={responses[q.id] === opt}
                      onChange={() => setResponses((prev) => ({ ...prev, [q.id]: opt }))}
                      className="accent-[#2457A6]"
                    />
                    <span className="text-sm text-[#26334A]">
                      <FormattedQuestionText text={opt} />
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <textarea
                rows={q.type === 'long_answer' ? 5 : 2}
                value={responses[q.id] ?? ''}
                onChange={(e) => setResponses((prev) => ({ ...prev, [q.id]: e.target.value }))}
                placeholder="Type your answer here..."
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:outline-none focus:border-[#2457A6]"
              />
            )}

            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <button
                type="button"
                disabled={currentQIdx === 0}
                onClick={() => setCurrentQIdx((i) => Math.max(0, i - 1))}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 disabled:opacity-40"
              >
                Previous
              </button>
              {currentQIdx < takingAssessment.questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentQIdx((i) => i + 1)}
                  className="px-5 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-medium hover:bg-[#1D4687]"
                >
                  Next Question
                </button>
              ) : !confirmSubmit ? (
                <button
                  type="button"
                  onClick={() => setConfirmSubmit(true)}
                  className="px-5 py-2 rounded-xl bg-[#25A89A] text-white text-xs font-medium hover:bg-[#1E8E82]"
                >
                  Review & Submit
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleFinishAssessment()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Confirm Submission</span>
                </button>
              )}
            </div>
          </div>
        )}
        {/* Cheating Warning Modal if Learner Exits Fullscreen or Switches Tabs */}
        {proctorWarningOpen && !isStaff && (
          <div className="fixed inset-0 z-50 bg-slate-900/80 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 border-2 border-red-300 shadow-xl">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-red-50 text-red-600 shrink-0">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-lg text-red-700">
                    Fullscreen Exit Warning
                  </h2>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Exiting fullscreen or switching windows during a quiz/test is regarded as cheating and has been recorded ({fullscreenExitCount} exit{fullscreenExitCount === 1 ? '' : 's'} logged for your teacher).
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      void document.documentElement.requestFullscreen?.().catch(() => undefined);
                    } catch {
                      // ignore
                    }
                    setProctorWarningOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4" />
                  <span>Return to Fullscreen</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Instant Practice Mode Runner (self-paced, immediate feedback, retry missed questions)
  if (practiceAssessment && !isParent) {
    const pq = practiceQuestions[practiceIdx];
    const isCorrectAnswer = (qItem: AssessmentQuestion) => {
      const userResp = (practiceAnswers[qItem.id] ?? '').trim().toLowerCase();
      const expected = (qItem.correctAnswer ?? '').trim().toLowerCase();
      if (!expected) return userResp.length > 0;
      return userResp === expected;
    };
    const missedQuestions = practiceQuestions.filter((item) => !isCorrectAnswer(item));
    const correctCount = practiceQuestions.length - missedQuestions.length;

    if (practiceDone) {
      return (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-3xl mx-auto space-y-6"
        >
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E8F7F5] text-[#0F766E] flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#26334A]">
              Practice Complete
            </h1>
            <p className="text-sm text-slate-600 tabular-nums">
              You got <strong className="text-[#0F766E]">{correctCount}</strong> out of{' '}
              <strong>{practiceQuestions.length}</strong> right in{' '}
              <strong>{practiceAssessment.title}</strong>. Official marks were not changed.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {missedQuestions.length > 0 && (
                <button
                  type="button"
                  onClick={() => startPracticeMode(practiceAssessment, missedQuestions)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-500 text-white text-xs font-semibold hover:bg-amber-600 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Retry Missed Questions ({missedQuestions.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => startPracticeMode(practiceAssessment)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] cursor-pointer"
              >
                <PlayCircle className="w-4 h-4" />
                <span>Practice All Again</span>
              </button>
              <button
                type="button"
                onClick={() => setPracticeAssessment(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Back to Quizzes
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {practiceQuestions.map((item, idx) => {
              const ok = isCorrectAnswer(item);
              return (
                <div key={item.id} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#26334A]">
                      Q{idx + 1}. <FormattedQuestionText text={item.prompt} />
                    </p>
                    <span className={`text-xs font-semibold shrink-0 ${ok ? 'text-emerald-700' : 'text-red-600'}`}>
                      {ok ? 'Correct' : 'Review'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Your answer: <strong><FormattedQuestionText text={practiceAnswers[item.id] || '(blank)'} /></strong>
                    {item.correctAnswer ? (
                      <>
                        {' · Correct answer: '}
                        <FormattedQuestionText text={item.correctAnswer} />
                      </>
                    ) : null}
                  </p>
                  {item.explanation && (
                    <p className="text-xs text-slate-700 bg-[#F6F8FC] rounded-xl px-3 py-2">
                      <strong>Why:</strong> <FormattedQuestionText text={item.explanation} />
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </motion.div>
      );
    }

    const revealed = Boolean(pq && practiceRevealed[pq.id]);
    const pqCorrect = pq ? isCorrectAnswer(pq) : false;

    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-3xl mx-auto space-y-5"
      >
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#0F766E]">
              Instant Self-Practice Mode · Unlimited Attempts
            </p>
            <h1 className="font-display text-lg font-bold text-[#26334A]">
              {practiceAssessment.title}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setPracticeAssessment(null)}
            className="text-xs font-medium text-slate-500 hover:text-slate-700 cursor-pointer"
          >
            Exit Practice
          </button>
        </div>

        {pq && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span className="tabular-nums">
                Question {practiceIdx + 1} of {practiceQuestions.length}
              </span>
              {onSendHelpRequest && (
                <button
                  type="button"
                  disabled={helpSending || helpSentMap[`${practiceAssessment.title}-${pq.prompt}`]}
                  onClick={() => void handleStuckHelp(practiceAssessment.title, practiceAssessment.subjectId, pq.prompt)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:text-amber-900 disabled:text-emerald-700 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>{helpSentMap[`${practiceAssessment.title}-${pq.prompt}`] ? 'Teacher Notified' : "I'm Stuck — Ask Teacher"}</span>
                </button>
              )}
            </div>

            {pq.imageUrl && (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 p-2">
                <img
                  src={pq.imageUrl}
                  alt={pq.imageName || 'Question visual'}
                  referrerPolicy="no-referrer"
                  className="max-h-64 w-auto object-contain mx-auto rounded-lg"
                />
              </div>
            )}

            <p className="text-base font-medium text-[#26334A] leading-relaxed">
              <FormattedQuestionText text={pq.prompt} />
            </p>

            {(pq.type === 'multiple_choice' || pq.type === 'true_false') && pq.options ? (
              <div className="space-y-2">
                {pq.options.map((opt, optIdx) => {
                  const selected = practiceAnswers[pq.id] === opt;
                  const isExpected = Boolean(pq.correctAnswer) && opt.trim().toLowerCase() === pq.correctAnswer!.trim().toLowerCase();
                  return (
                    <button
                      key={`${pq.id}-p-${optIdx}`}
                      type="button"
                      disabled={revealed}
                      onClick={() => setPracticeAnswers((prev) => ({ ...prev, [pq.id]: opt }))}
                      className={`w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-xl border text-sm transition-colors cursor-pointer ${
                        revealed && isExpected
                          ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                          : revealed && selected && !isExpected
                          ? 'border-red-400 bg-red-50 text-red-900'
                          : selected
                          ? 'border-[#2457A6] bg-[#EBF2FC] text-[#26334A]'
                          : 'border-slate-200 hover:bg-slate-50 text-[#26334A]'
                      }`}
                    >
                      <span>
                        <FormattedQuestionText text={opt} />
                      </span>
                      {revealed && isExpected && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <textarea
                rows={3}
                disabled={revealed}
                value={practiceAnswers[pq.id] ?? ''}
                onChange={(e) => setPracticeAnswers((prev) => ({ ...prev, [pq.id]: e.target.value }))}
                placeholder="Write your practice answer..."
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:outline-none focus:border-[#2457A6]"
              />
            )}

            {revealed && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className={`rounded-xl p-4 text-xs space-y-1 border ${
                  pqCorrect
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <p className="font-bold">
                  {pqCorrect ? 'Spot on!' : 'Not quite — check the explanation below.'}
                </p>
                {pq.correctAnswer && (
                  <p>
                    <strong>Expected Answer:</strong> <FormattedQuestionText text={pq.correctAnswer} />
                  </p>
                )}
                {pq.explanation && (
                  <p className="leading-relaxed">
                    <strong>Explanation:</strong> <FormattedQuestionText text={pq.explanation} />
                  </p>
                )}
              </motion.div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={practiceIdx === 0}
                onClick={() => setPracticeIdx((i) => Math.max(0, i - 1))}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              {!revealed ? (
                <button
                  type="button"
                  disabled={!(practiceAnswers[pq.id] ?? '').trim()}
                  onClick={() => setPracticeRevealed((prev) => ({ ...prev, [pq.id]: true }))}
                  className="px-5 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D625B] disabled:opacity-50 cursor-pointer"
                >
                  Check Answer
                </button>
              ) : practiceIdx < practiceQuestions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setPracticeIdx((i) => i + 1)}
                  className="px-5 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] cursor-pointer"
                >
                  Next Question
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setPracticeDone(true)}
                  className="px-5 py-2 rounded-xl bg-[#25A89A] text-white text-xs font-semibold hover:bg-[#1E8E82] cursor-pointer"
                >
                  See Summary
                </button>
              )}
            </div>
          </div>
        )}
      </motion.div>
    );
  }

  return (
    <div className="space-y-6">
      <AnimatePresence>
        {statusBanner && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="bg-[#E8F7F5] border border-teal-200 text-[#0F766E] rounded-2xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-2"
          >
            <span>{statusBanner}</span>
            <button type="button" onClick={() => setStatusBanner(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#26334A]">
            {isParent ? "Child's Quizzes, Tests & Marks" : 'Quizzes, Tests & Assignments'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isParent
              ? activeChild
                ? `Monitoring quizzes for ${activeChild.fullName} (${activeChild.grade}). Parents can view quiz status and remind learners, while learners take quizzes on their own portal.`
                : 'Your parent account does not have a linked learner yet. Ask the Administrator to link your child in People & Groups.'
              : 'Complete assessments, review automatic marks, or draft CAPS-aligned quizzes with Gemini AI.'}
          </p>
        </div>

        {isParent && parentChildren.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            {parentChildren.map((child) => (
              <button
                key={child.id}
                type="button"
                onClick={() => setSelectedChildId(child.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  activeChild?.id === child.id
                    ? 'bg-white text-[#2457A6] shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                {child.fullName} ({child.grade})
              </button>
            ))}
          </div>
        )}

        {isStaff && (
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                setShowAiGen((v) => !v);
                setShowCreator(false);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#25A89A] text-white text-sm font-medium hover:bg-[#1E8E82] cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>AI Draft Generator</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (showCreator && !editingAssessmentId) {
                  setShowCreator(false);
                } else {
                  resetCreatorForm();
                  setShowCreator(true);
                }
                setShowAiGen(false);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-medium hover:bg-[#1D4687] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Assessment</span>
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 bg-slate-200/70 p-1 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab('available')}
          className={`px-4 py-2 rounded-lg text-xs font-medium cursor-pointer ${
            tab === 'available' ? 'bg-white text-[#2457A6] shadow-xs' : 'text-slate-600'
          }`}
        >
          {isParent ? `Quizzes for Child (${publishedList.length})` : `Published (${publishedList.length})`}
        </button>
        {isStaff && (
          <>
            <button
              type="button"
              onClick={() => setTab('drafts')}
              className={`px-4 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                tab === 'drafts' ? 'bg-white text-[#2457A6] shadow-xs' : 'text-slate-600'
              }`}
            >
              Drafts & AI Review ({draftList.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('marking')}
              className={`px-4 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                tab === 'marking' ? 'bg-white text-[#2457A6] shadow-xs' : 'text-slate-600'
              }`}
            >
              Marking Queue ({markingList.length})
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setTab('results')}
          className={`px-4 py-2 rounded-lg text-xs font-medium cursor-pointer ${
            tab === 'results' ? 'bg-white text-[#2457A6] shadow-xs' : 'text-slate-600'
          }`}
        >
          {isParent ? `Child Results & Marks (${visibleSubmissions.length})` : `Results & Feedback (${visibleSubmissions.length})`}
        </button>
      </div>

      {/* Gemini AI Draft Generator Form */}
      {showAiGen && isStaff && (
        <form onSubmit={handleAiGenerate} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#25A89A]" />
            <h2 className="font-display font-semibold text-base text-[#26334A]">
              Generate Draft Assessment with Gemini AI
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            All AI-generated assessments are saved as Drafts first so you can review, edit, and approve before learners see them.
          </p>
          {aiError && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{aiError}</span>
            </div>
          )}
          {isTeacher && !teacherAssignedScope.hasAnyAssignment && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>No grades or subjects are assigned to your profile yet. Ask an Administrator to assign your classes before creating a quiz.</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="ai-title" className="block text-[11px] font-medium text-slate-500 mb-1">
                Quiz Title (Optional)
              </label>
              <input
                id="ai-title"
                type="text"
                placeholder="Auto-named if left blank"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ai-type" className="block text-[11px] font-medium text-slate-500 mb-1">
                Assessment Type
              </label>
              <select
                id="ai-type"
                value={asmtType}
                onChange={(e) => setAsmtType(e.target.value as Assessment['type'])}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="quiz">Quiz</option>
                <option value="test">Formal Test</option>
                <option value="assignment">Assignment</option>
                <option value="revision">Revision Exercise</option>
              </select>
            </div>
            <div>
              <label htmlFor="ai-term" className="block text-[11px] font-medium text-slate-500 mb-1">
                Term
              </label>
              <select
                id="ai-term"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {TERM_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ai-grade" className="block text-[11px] font-medium text-slate-500 mb-1">
                Grade
              </label>
              <select
                id="ai-grade"
                value={grade}
                onChange={(e) => handleGradeChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {availableGradeOptions.length === 0 ? (
                  <option value="">No assigned grades</option>
                ) : (
                  availableGradeOptions.map((g) => (
                    <option key={g} value={g}>
                      {g} ({getPhaseForGrade(g)})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="ai-subject" className="block text-[11px] font-medium text-slate-500 mb-1">
                Subject
              </label>
              <select
                id="ai-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                disabled={subjectsForSelectedGrade.length === 0}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white disabled:bg-slate-50"
              >
                {subjectsForSelectedGrade.length === 0 ? (
                  <option value="">No assigned subjects</option>
                ) : (
                  subjectsForSelectedGrade.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label htmlFor="ai-topic" className="block text-[11px] font-medium text-slate-500 mb-1">
                Topic
              </label>
              <input
                id="ai-topic"
                type="text"
                required
                placeholder="Topic (e.g. Fractions)"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ai-difficulty" className="block text-[11px] font-medium text-slate-500 mb-1">
                Difficulty
              </label>
              <select
                id="ai-difficulty"
                value={aiDifficulty}
                onChange={(e) => setAiDifficulty(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="Foundation">Foundation</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Exam Challenge">Exam Challenge</option>
              </select>
            </div>
            <div>
              <label htmlFor="ai-questions-count" className="block text-[11px] font-medium text-slate-500 mb-1">
                Number of Questions
              </label>
              <input
                id="ai-questions-count"
                type="number"
                min={2}
                max={20}
                value={aiCount}
                onChange={(e) => setAiCount(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="ai-total-marks" className="block text-[11px] font-medium text-slate-500 mb-1">
                Total Marks
              </label>
              <input
                id="ai-total-marks"
                type="number"
                min={5}
                max={150}
                value={aiMarks}
                onChange={(e) => setAiMarks(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ai-pass-mark" className="block text-[11px] font-medium text-slate-500 mb-1">
                Pass Percentage (%)
              </label>
              <input
                id="ai-pass-mark"
                type="number"
                min={1}
                max={100}
                value={aiPassMark}
                onChange={(e) => setAiPassMark(Math.max(1, Math.min(100, Number(e.target.value) || 0)))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
              <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                Target: {Math.ceil(((Number(aiMarks) || 25) * aiPassPct) / 100)} / {Number(aiMarks) || 25} marks
              </p>
            </div>
            <div>
              <label htmlFor="ai-time-limit" className="block text-[11px] font-medium text-slate-500 mb-1">
                Time Limit (Minutes)
              </label>
              <input
                id="ai-time-limit"
                type="number"
                min={5}
                max={180}
                value={aiMinutes}
                onChange={(e) => setAiMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ai-due-date" className="block text-[11px] font-medium text-slate-500 mb-1">
                Due Date
              </label>
              <input
                id="ai-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Opening Date &amp; Time (Optional)
              </label>
              <input
                type="datetime-local"
                value={openDate}
                onChange={(e) => setOpenDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Closing Date &amp; Time (Optional)
              </label>
              <input
                type="datetime-local"
                value={closeDate}
                onChange={(e) => setCloseDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              />
            </div>
          </div>
          <div>
            <label htmlFor="ai-description" className="block text-[11px] font-medium text-slate-500 mb-1">
              Description / Instructions for AI to Follow
            </label>
            <textarea
              id="ai-description"
              rows={3}
              value={aiDescription}
              onChange={(e) => setAiDescription(e.target.value)}
              placeholder="Describe specific focus areas, question style, number of questions per type, or rules for learners..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm leading-relaxed focus:outline-none focus:border-[#25A89A]"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowRetry}
                  onChange={(e) => setAllowRetry(e.target.checked)}
                  className="accent-[#25A89A]"
                />
                Allow learner retries
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={randomizeQuestions}
                  onChange={(e) => setRandomizeQuestions(e.target.checked)}
                  className="accent-[#25A89A]"
                />
                Randomize question order
              </label>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAiGen(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={aiLoading || (isTeacher && (!grade || !subjectId))}
                className="px-5 py-2.5 rounded-xl bg-[#25A89A] text-white text-sm font-medium hover:bg-[#1E8E82] disabled:opacity-60 cursor-pointer"
              >
                {aiLoading ? 'Generating Draft...' : 'Generate Draft Assessment'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Manual Assessment Creator & Editor */}
      {showCreator && isStaff && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!title.trim() || savingAssessment) return;
            setSavingAssessment(true);
            setSaveError(null);
            try {
              const sanitizedQuestions = questions.map((q, idx) => ({
                ...q,
                id: q.id || `q${idx + 1}`,
                options:
                  q.type === 'multiple_choice'
                    ? (q.options || ['', '']).map((o) => o.trim()).filter(Boolean)
                    : q.type === 'true_false'
                    ? ['True', 'False']
                    : [],
                marks: Number(q.marks) || 5,
              }));
              const totalMarks = sanitizedQuestions.reduce((acc, q) => acc + q.marks, 0);
              const existingEditing = editingAssessmentId
                ? assessments.find((a) => a.id === editingAssessmentId)
                : null;
              const basePayload = {
                title: title.trim(),
                type: asmtType,
                term,
                subjectId,
                grade,
                schoolPhase: getPhaseForGrade(grade),
                topic: topic.trim() || 'Term Assessment',
                instructions,
                imageUrl: coverImageUrl || undefined,
                imageName: coverImageName || undefined,
                imageObjectPath: coverImageObjectPath || undefined,
                imageBucket: coverImageBucket || undefined,
                totalMarks,
                passMark: manualPassPct,
                timeLimitMinutes: timeLimit,
                openDate: openDate || undefined,
                closeDate: closeDate || undefined,
                dueDate,
                status: editingAssessmentId ? editingStatus : ('published' as const),
                allowRetry,
                randomizeQuestions,
                questions: sanitizedQuestions,
                groupIds: existingEditing?.groupIds ?? [],
              };
              if (editingAssessmentId) {
                await onUpdateAssessment(editingAssessmentId, basePayload);
              } else {
                await onCreateAssessment({
                  ...basePayload,
                  aiGenerated: false,
                  teacherUid: profile.uid,
                  teacherName: profile.fullName,
                });
              }
              resetCreatorForm();
              setShowCreator(false);
            } catch (err) {
              setSaveError(
                err instanceof Error ? err.message : 'Unable to save assessment. Please try again.'
              );
            } finally {
              setSavingAssessment(false);
            }
          }}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-semibold text-base text-[#26334A]">
                {editingAssessmentId ? 'Edit Published / Draft Assessment' : 'Create New Assessment'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure schedule dates, time limit, learner retry rules, and question types below.
              </p>
            </div>
            {editingAssessmentId && (
              <span className="px-2.5 py-1 rounded-lg bg-[#EBF2FC] text-[#2457A6] text-xs font-medium capitalize">
                Editing · {editingStatus}
              </span>
            )}
          </div>

          {saveError && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs">
              {saveError}
            </div>
          )}
          {isTeacher && !teacherAssignedScope.hasAnyAssignment && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>No grades or subjects are assigned to your profile yet. Ask an Administrator to assign your classes before creating a quiz.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="manual-title" className="block text-[11px] font-medium text-slate-500 mb-1">
                Assessment Title
              </label>
              <input
                id="manual-title"
                type="text"
                required
                placeholder="e.g. Term 1 Algebra Test"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="manual-type" className="block text-[11px] font-medium text-slate-500 mb-1">
                Assessment Type
              </label>
              <select
                id="manual-type"
                value={asmtType}
                onChange={(e) => setAsmtType(e.target.value as Assessment['type'])}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="quiz">Quiz</option>
                <option value="test">Formal Test</option>
                <option value="assignment">Assignment</option>
                <option value="revision">Revision Exercise</option>
              </select>
            </div>
            <div>
              <label htmlFor="manual-grade" className="block text-[11px] font-medium text-slate-500 mb-1">
                Grade
              </label>
              <select
                id="manual-grade"
                value={grade}
                onChange={(e) => handleGradeChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {availableGradeOptions.length === 0 ? (
                  <option value="">No assigned grades</option>
                ) : (
                  availableGradeOptions.map((g) => (
                    <option key={g} value={g}>
                      {g} ({getPhaseForGrade(g)})
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label htmlFor="manual-subject" className="block text-[11px] font-medium text-slate-500 mb-1">
                Subject
              </label>
              <select
                id="manual-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                disabled={subjectsForSelectedGrade.length === 0}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white disabled:bg-slate-50"
              >
                {subjectsForSelectedGrade.length === 0 ? (
                  <option value="">No assigned subjects</option>
                ) : (
                  subjectsForSelectedGrade.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Topic</label>
              <input
                type="text"
                placeholder="Topic (e.g. Quadratic Equations)"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Timer (minutes)
              </label>
              <input
                type="number"
                min={1}
                value={timeLimit}
                onChange={(e) => setTimeLimit(Number(e.target.value))}
                placeholder="Time limit (mins)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Pass Percentage (%)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={passMark}
                onChange={(e) => setPassMark(Math.max(1, Math.min(100, Number(e.target.value) || 0)))}
                placeholder="e.g. 50"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
              <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                Pass mark: {Math.ceil((manualTotalMarks * manualPassPct) / 100)} / {manualTotalMarks} marks
              </p>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Due date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Opening Date &amp; Time (Optional)
              </label>
              <input
                type="datetime-local"
                value={openDate}
                onChange={(e) => setOpenDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Closing Date &amp; Time (Extendable Anytime)
              </label>
              <input
                type="datetime-local"
                value={closeDate}
                onChange={(e) => setCloseDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="manual-instructions" className="block text-[11px] font-medium text-slate-500 mb-1">
              Instructions for Learners
            </label>
            <input
              id="manual-instructions"
              type="text"
              placeholder="e.g. Complete in fullscreen without external notes"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Term</label>
              <select
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {TERM_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Quiz Cover / Diagram Picture (Optional · stored in cloud storage)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-dashed border-[#2457A6]/50 bg-[#EBF2FC]/50 text-[#2457A6] text-xs font-semibold hover:bg-[#EBF2FC] cursor-pointer">
                  {uploadingCoverImage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{uploadingCoverImage ? 'Uploading...' : coverImageUrl ? 'Replace Picture' : 'Upload Picture'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingCoverImage}
                    onChange={(e) => void handleCoverImageUpload(e.target.files?.[0] ?? null)}
                  />
                </label>
                {coverImageUrl && (
                  <div className="flex items-center gap-2 bg-[#F6F8FC] border border-slate-200 rounded-xl px-2.5 py-1.5">
                    <img
                      src={coverImageUrl}
                      alt={coverImageName || 'Quiz preview'}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-lg object-cover border border-slate-200"
                    />
                    <span className="text-[11px] text-slate-600 max-w-[160px] truncate">
                      {coverImageName || 'Uploaded picture'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCoverImageUrl('');
                        setCoverImageName('');
                        setCoverImageObjectPath('');
                        setCoverImageBucket('');
                      }}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="Remove quiz picture"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Questions Builder */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F6F8FC] border border-slate-200 rounded-xl px-4 py-2.5 text-xs">
              <span className="font-semibold text-[#26334A] tabular-nums">
                {questions.length} {questions.length === 1 ? 'Question' : 'Questions'} · Total Marks: {manualTotalMarks}
              </span>
              <span className="text-[#0F766E] font-medium tabular-nums">
                Pass Threshold: {manualPassPct}% ({Math.ceil((manualTotalMarks * manualPassPct) / 100)} / {manualTotalMarks})
              </span>
            </div>
            {questions.map((q, idx) => (
              <div key={`${q.id}-${idx}`} className="bg-[#F6F8FC] rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#2457A6]">Question {idx + 1}</span>
                  <div className="flex items-center gap-2">
                    <select
                      value={q.type}
                      onChange={(e) => {
                        const nextType = e.target.value as QuestionType;
                        const next = [...questions];
                        const nextOptions =
                          nextType === 'multiple_choice'
                            ? q.options && q.options.length >= 2
                              ? [...q.options]
                              : ['', '', '', '']
                            : nextType === 'true_false'
                            ? ['True', 'False']
                            : [];
                        const nextCorrect =
                          nextType === 'true_false'
                            ? q.correctAnswer === 'False'
                              ? 'False'
                              : 'True'
                            : nextType === 'multiple_choice'
                            ? nextOptions.includes(q.correctAnswer || '')
                              ? q.correctAnswer || ''
                              : ''
                            : q.correctAnswer || '';
                        next[idx] = {
                          ...q,
                          type: nextType,
                          options: nextOptions,
                          correctAnswer: nextCorrect,
                        };
                        setQuestions(next);
                      }}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                    >
                      <option value="multiple_choice">Multiple Choice</option>
                      <option value="true_false">True / False</option>
                      <option value="fill_blank">Fill in the Blank</option>
                      <option value="short_answer">Short Answer</option>
                      <option value="long_answer">Long Answer</option>
                      <option value="math">Mathematical Problem</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={q.marks}
                      onChange={(e) => {
                        const next = [...questions];
                        next[idx] = { ...q, marks: Number(e.target.value) };
                        setQuestions(next);
                      }}
                      aria-label={`Marks for question ${idx + 1}`}
                      className="w-16 rounded-lg border border-slate-200 px-2 py-1.5 text-xs bg-white"
                    />
                    <button
                      type="button"
                      disabled={questions.length <= 1}
                      onClick={() =>
                        setQuestions((prev) => prev.filter((_, qIdx) => qIdx !== idx))
                      }
                      title="Delete question"
                      aria-label={`Delete question ${idx + 1}`}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-red-600 hover:border-red-200 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  required
                  placeholder="Enter question prompt (e.g. Solve for x: 2x + 4 = 12)"
                  value={q.prompt}
                  onChange={(e) => {
                    const next = [...questions];
                    next[idx] = { ...q, prompt: e.target.value };
                    setQuestions(next);
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
                />

                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-600 hover:border-[#2457A6] hover:text-[#2457A6] cursor-pointer">
                    {uploadingQIdx === idx ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <ImageIcon className="w-3 h-3" />
                    )}
                    <span>{uploadingQIdx === idx ? 'Uploading...' : q.imageUrl ? 'Change Question Image' : 'Add Picture'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingQIdx === idx}
                      onChange={(e) => void handleQuestionImageUpload(idx, e.target.files?.[0] ?? null)}
                    />
                  </label>
                  {q.imageUrl && (
                    <div className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2 py-1">
                      <img
                        src={q.imageUrl}
                        alt={q.imageName || `Question ${idx + 1} picture`}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded object-cover"
                      />
                      <span className="text-[11px] text-slate-500 max-w-[120px] truncate">
                        {q.imageName || 'Image attached'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setQuestions((prev) =>
                            prev.map((item, qIdx) =>
                              qIdx === idx
                                ? { ...item, imageUrl: '', imageName: '', imageObjectPath: '', imageBucket: '' }
                                : item
                            )
                          )
                        }
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label={`Remove image for question ${idx + 1}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>

                {q.type === 'multiple_choice' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(q.options && q.options.length > 0 ? q.options : ['', '', '', '']).map(
                        (opt, oIdx) => {
                          const optsList =
                            q.options && q.options.length > 0 ? q.options : ['', '', '', ''];
                          const isCorrect =
                            Boolean(opt.trim()) && q.correctAnswer === opt;
                          return (
                            <div
                              key={oIdx}
                              className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2 py-1"
                            >
                              <input
                                type="radio"
                                name={`correct-${q.id}-${idx}`}
                                checked={isCorrect}
                                disabled={!opt.trim()}
                                onChange={() => {
                                  const next = [...questions];
                                  next[idx] = { ...q, correctAnswer: opt };
                                  setQuestions(next);
                                }}
                                title="Mark as correct option"
                                className="accent-[#25A89A] shrink-0 cursor-pointer"
                              />
                              <input
                                type="text"
                                placeholder={`Option ${oIdx + 1} (e.g. ${String.fromCharCode(
                                  65 + oIdx
                                )})`}
                                value={opt}
                                onChange={(e) => {
                                  const nextOpts = [...optsList];
                                  const oldVal = nextOpts[oIdx];
                                  nextOpts[oIdx] = e.target.value;
                                  const next = [...questions];
                                  next[idx] = {
                                    ...q,
                                    options: nextOpts,
                                    correctAnswer:
                                      q.correctAnswer === oldVal
                                        ? e.target.value
                                        : q.correctAnswer,
                                  };
                                  setQuestions(next);
                                }}
                                className="flex-1 text-xs py-1 focus:outline-none min-w-0"
                              />
                              {optsList.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const removed = optsList[oIdx];
                                    const nextOpts = optsList.filter((_, k) => k !== oIdx);
                                    const next = [...questions];
                                    next[idx] = {
                                      ...q,
                                      options: nextOpts,
                                      correctAnswer:
                                        q.correctAnswer === removed ? '' : q.correctAnswer,
                                    };
                                    setQuestions(next);
                                  }}
                                  aria-label={`Remove option ${oIdx + 1}`}
                                  className="text-slate-400 hover:text-red-600 px-1 text-xs cursor-pointer"
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          );
                        }
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        Select the radio circle beside the correct answer option.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const base =
                            q.options && q.options.length > 0 ? q.options : ['', '', '', ''];
                          const next = [...questions];
                          next[idx] = { ...q, options: [...base, ''] };
                          setQuestions(next);
                        }}
                        className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
                      >
                        + Add Option
                      </button>
                    </div>
                  </div>
                )}

                {q.type === 'true_false' && (
                  <div className="flex items-center gap-4 text-xs text-[#26334A]">
                    <span className="font-medium text-slate-600">Correct Answer:</span>
                    {['True', 'False'].map((tf) => (
                      <label key={tf} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name={`tf-${q.id}-${idx}`}
                          checked={q.correctAnswer === tf}
                          onChange={() => {
                            const next = [...questions];
                            next[idx] = { ...q, options: ['True', 'False'], correctAnswer: tf };
                            setQuestions(next);
                          }}
                          className="accent-[#25A89A]"
                        />
                        <span>{tf}</span>
                      </label>
                    ))}
                  </div>
                )}

                {q.type !== 'multiple_choice' && q.type !== 'true_false' && (
                  <input
                    type="text"
                    placeholder="Expected answer / marking key (e.g. x = 4)"
                    value={q.correctAnswer || ''}
                    onChange={(e) => {
                      const next = [...questions];
                      next[idx] = { ...q, correctAnswer: e.target.value };
                      setQuestions(next);
                    }}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs bg-white"
                  />
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setQuestions((prev) => [
                  ...prev,
                  {
                    id: `q${Date.now()}-${prev.length + 1}`,
                    type: 'multiple_choice',
                    prompt: '',
                    options: ['', '', '', ''],
                    correctAnswer: '',
                    marks: 5,
                  },
                ])
              }
              className="text-xs font-medium text-[#2457A6] hover:underline cursor-pointer"
            >
              + Add Another Question
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={allowRetry}
                onChange={(e) => setAllowRetry(e.target.checked)}
                className="accent-[#2457A6]"
              />
              Allow learner retries (uncheck to lock after 1 submission)
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  resetCreatorForm();
                  setShowCreator(false);
                }}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAssessment || (isTeacher && (!grade || !subjectId))}
                className="px-5 py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-medium hover:bg-[#1D4687] disabled:opacity-60 cursor-pointer"
              >
                {savingAssessment
                  ? 'Saving...'
                  : editingAssessmentId
                  ? 'Save Changes'
                  : 'Publish Assessment'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tab Content */}
      {tab === 'available' && (
        publishedList.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
            {isParent && !activeChild
              ? 'No learner is linked to your parent profile yet.'
              : 'No published quizzes or assessments found for this grade and subject list.'}
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {publishedList.map((a) => {
            const subj = subjects.find((s) => s.id === a.subjectId);
            const myAttempts = isParent
              ? visibleSubmissions.filter((s) => s.assessmentId === a.id)
              : submissions.filter(
                  (s) =>
                    s.assessmentId === a.id &&
                    (s.learnerUid === profile.uid || s.learnerName === profile.fullName)
                );
            const latestChildAttempt = myAttempts[myAttempts.length - 1];
            const now = new Date();
            const openAt = a.openDate ? new Date(a.openDate) : null;
            const closeAt = a.closeDate ? new Date(a.closeDate) : null;
            const isBeforeOpen = Boolean(openAt && !Number.isNaN(openAt.getTime()) && now < openAt);
            const isPastClose = Boolean(closeAt && !Number.isNaN(closeAt.getTime()) && now > closeAt);
            const retryBlocked = !isStaff && !isParent && myAttempts.length > 0 && a.allowRetry === false;
            const learnerDisabled = isBeforeOpen || isPastClose || retryBlocked;

            let learnerButtonText = myAttempts.length > 0 ? 'Retake Assessment' : 'Start Assessment';
            if (isBeforeOpen) learnerButtonText = 'Not Open Yet';
            else if (isPastClose) learnerButtonText = 'Closed';
            else if (retryBlocked) learnerButtonText = 'Submitted · Retries Locked';

            return (
              <div key={a.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between">
                {a.imageUrl && (
                  <div className="bg-slate-50 border-b border-slate-100 h-36 overflow-hidden">
                    <img
                      src={a.imageUrl}
                      alt={a.imageName || a.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-500">
                        {subj?.name ?? 'Subject'} · {a.grade} · {a.term || 'Term 1'} · {a.type.toUpperCase()} · {a.questions.length} Qs
                      </p>
                      {isStaff && a.teacherUid && (
                        a.adminAcknowledged ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                            <CheckCheck className="w-3.5 h-3.5" />
                            Acknowledged
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-amber-700">
                            Pending Admin Ack
                          </span>
                        )
                      )}
                    </div>
                    <h3 className="font-display font-semibold text-base text-[#26334A] mt-1">{a.title}</h3>
                    <p className="text-xs text-slate-600 mt-1">{a.instructions}</p>
                    <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                      {a.timeLimitMinutes ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-[#2457A6]" />
                          {a.timeLimitMinutes} mins
                        </span>
                      ) : null}
                      {a.openDate && <span>Opens: {formatDateTimeDisplay(a.openDate)}</span>}
                      {a.closeDate && <span>Closes: {formatDateTimeDisplay(a.closeDate)}</span>}
                      {!isParent && (
                        <span>
                          Retries: {a.allowRetry === false ? 'Locked (1 attempt)' : 'Allowed'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <span className="text-xs font-medium text-slate-600 tabular-nums">
                      {a.totalMarks} marks · Due {a.dueDate || 'Open'}
                    </span>
                    {isStaff ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {isAdmin && !a.adminAcknowledged && onAcknowledgeAssessment && (
                          <button
                            type="button"
                            disabled={acknowledgingId === a.id}
                            onClick={async () => {
                              setAcknowledgingId(a.id);
                              try {
                                await onAcknowledgeAssessment(a.id);
                                setStatusBanner(`Acknowledged "${a.title}".`);
                                setTimeout(() => setStatusBanner(null), 3500);
                              } finally {
                                setAcknowledgingId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                            <span>{acknowledgingId === a.id ? 'Confirming...' : 'Acknowledge'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startEditingAssessment(a)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-medium hover:bg-[#1D4687] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        {onDeleteAssessment && (isAdmin || a.teacherUid === profile.uid) && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteTarget(a);
                              setDeleteError(null);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    ) : isParent ? (
                      latestChildAttempt ? (
                        latestChildAttempt.status === 'marked' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5 tabular-nums">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Completed: {latestChildAttempt.finalScore ?? 0}/
                              {a.totalMarks} ({latestChildAttempt.percentage ?? 0}%)
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>Waiting for review</span>
                          </span>
                        )
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Please remind {activeChild?.fullName || 'your child'} to do this quiz
                          </span>
                        </span>
                      )
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        {a.questions.length > 0 && (
                          <button
                            type="button"
                            onClick={() => startPracticeMode(a)}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#0F766E]/30 bg-[#E8F7F5] text-[#0F766E] text-xs font-semibold hover:bg-[#d5f0ec] cursor-pointer"
                          >
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>Practice</span>
                          </button>
                        )}
                        {retryBlocked ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Submitted</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={learnerDisabled}
                            onClick={() => setPendingExam(a)}
                            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium ${
                              learnerDisabled
                                ? 'bg-slate-100 text-slate-500 cursor-not-allowed'
                                : 'bg-[#2457A6] text-white hover:bg-[#1D4687] cursor-pointer'
                            }`}
                          >
                            {isPastClose && <Lock className="w-3.5 h-3.5" />}
                            <span>{learnerButtonText}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )
      )}

      {tab === 'drafts' && isStaff && (
        <div className="space-y-3">
          {draftList.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              No assessment drafts awaiting review. Use “AI Draft Generator” to create one.
            </div>
          ) : (
            draftList.map((a) => (
              <div key={a.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#25A89A]">
                      {a.aiGenerated ? 'Gemini AI Draft · Pending Teacher Approval' : 'Teacher Draft'} · {a.grade} · {a.term || 'Term 1'}
                      {!a.adminAcknowledged ? ' · Awaiting Admin Ack' : ' · Admin Acknowledged'}
                    </p>
                    <h3 className="font-display font-semibold text-base text-[#26334A]">{a.title}</h3>
                    <p className="text-xs text-slate-500">
                      {a.questions.length} questions · {a.totalMarks} total marks
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isAdmin && !a.adminAcknowledged && onAcknowledgeAssessment && (
                      <button
                        type="button"
                        disabled={acknowledgingId === a.id}
                        onClick={async () => {
                          setAcknowledgingId(a.id);
                          try {
                            await onAcknowledgeAssessment(a.id);
                          } finally {
                            setAcknowledgingId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-emerald-200 text-emerald-700 text-xs font-medium hover:bg-emerald-50 cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Acknowledge</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startEditingAssessment(a)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-[#26334A] hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Draft</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onPublishAssessment(a.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#25A89A] text-white text-xs font-medium hover:bg-[#1E8E82] cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Approve &amp; Publish</span>
                    </button>
                    {onDeleteAssessment && (isAdmin || a.teacherUid === profile.uid) && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTarget(a);
                          setDeleteError(null);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
                <div className="border-t border-slate-100 pt-3 space-y-2">
                  {a.questions.slice(0, 3).map((q, idx) => (
                    <p key={q.id} className="text-xs text-slate-600">
                      <span className="font-semibold">{idx + 1}.</span> <FormattedQuestionText text={q.prompt} /> ({q.marks}m)
                    </p>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'marking' && isStaff && (
        <div className="space-y-3">
          {markingList.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              No submissions awaiting manual marking.
            </div>
          ) : (
            markingList.map((sub) => (
              <div key={sub.id} className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#26334A]">{sub.learnerName}</p>
                    {(sub.integrityFlagged || (sub.fullscreenExitCount ?? 0) > 0) && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 text-red-700 text-[11px] font-medium">
                        <ShieldAlert className="w-3 h-3" />
                        Fullscreen exits: {sub.fullscreenExitCount ?? 1}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {sub.assessmentTitle} · Auto-marked: {sub.autoScore ?? 0}/{sub.totalMarks}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMarkingSub(sub);
                    setMarkScore(sub.autoScore ?? 0);
                    setMarkFeedback(sub.teacherFeedback ?? '');
                    setMarkBadges(sub.badges ?? []);
                    setCustomBadgeInput('');
                    setMarkError(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-medium cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Mark &amp; Give Feedback</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'results' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Learner</th>
                  <th className="py-3 px-4 font-medium">Assessment</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Score</th>
                  <th className="py-3 px-4 font-medium">Badges</th>
                  <th className="py-3 px-4 font-medium">Teacher Feedback</th>
                  {isStaff && onUpdateSubmissionBadges && (
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {visibleSubmissions.map((sub) => {
                  const isReviewed = sub.status === 'marked';
                  const hideScore = !isStaff && !isReviewed;
                  return (
                    <tr key={sub.id}>
                      <td className="py-3 px-4 font-medium text-[#26334A]">
                        <div>{sub.learnerName}</div>
                        {isStaff && (sub.integrityFlagged || (sub.fullscreenExitCount ?? 0) > 0) && (
                          <span className="inline-flex items-center gap-1 mt-0.5 text-[11px] text-red-700 font-medium">
                            <ShieldAlert className="w-3 h-3" />
                            Fullscreen exits: {sub.fullscreenExitCount ?? 1}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{sub.assessmentTitle}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {hideScore ? (
                          <span className="font-medium text-amber-700">Waiting for review</span>
                        ) : (
                          <span className="capitalize">{sub.status}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums">
                        {hideScore ? (
                          <span className="text-xs font-medium text-amber-700">Waiting for review</span>
                        ) : (
                          <span className="text-[#2457A6]">
                            {sub.finalScore ?? sub.autoScore ?? 0}/{sub.totalMarks} ({sub.percentage ?? 0}%)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-amber-800">
                        {hideScore ? (
                          <span className="text-slate-400">—</span>
                        ) : sub.badges && sub.badges.length > 0 ? (
                          <span className="inline-flex items-center gap-1 font-medium">
                            <Award className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            {sub.badges.join(' · ')}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {hideScore ? 'Waiting for review' : sub.teacherFeedback || '—'}
                      </td>
                    {isStaff && onUpdateSubmissionBadges && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setBadgeModalSub(sub);
                            setBadgeModalList(sub.badges ?? []);
                            setBadgeModalCustom('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-semibold hover:bg-amber-100 cursor-pointer"
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>Badges</span>
                        </button>
                      </td>
                    )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pre-Exam Fullscreen Proctoring Notice Modal (Learners & Staff only) */}
      {pendingExam && !isParent && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-50 text-amber-700 shrink-0">
                <Maximize2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-lg text-[#26334A]">
                  Fullscreen Assessment Rules
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  You are about to start <strong>{pendingExam.title}</strong>. This assessment runs in mandatory fullscreen mode
                  {pendingExam.timeLimitMinutes ? ` with a ${pendingExam.timeLimitMinutes}-minute timer` : ''}.
                </p>
              </div>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 space-y-1.5">
              <p className="font-semibold">Integrity Warning:</p>
              <p>
                Exiting fullscreen mode or switching away from this tab during the assessment is regarded as cheating and will be flagged for your teacher.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingExam(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => beginExamSession(pendingExam, true)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Enter Fullscreen &amp; Start</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Marking Modal */}
      {markingSub && (() => {
        const linkedAssessment = assessments.find((a) => a.id === markingSub.assessmentId);
        const invalidScore =
          Number.isNaN(markScore) || markScore < 0 || markScore > markingSub.totalMarks;
        const liveValidationMsg = Number.isNaN(markScore)
          ? 'Please enter a valid numerical score.'
          : markScore < 0
          ? 'Score cannot be negative (minimum is 0).'
          : markScore > markingSub.totalMarks
          ? `Marks cannot exceed ${markingSub.totalMarks} for this assessment.`
          : null;

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] flex flex-col">
              <div>
                <h2 className="font-display font-bold text-lg text-[#26334A]">
                  Mark Submission — {markingSub.learnerName}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {markingSub.assessmentTitle} · Max Score: {markingSub.totalMarks}
                </p>
              </div>

              <div className="bg-[#F6F8FC] border border-slate-200 rounded-xl p-3.5 overflow-y-auto space-y-3 text-xs flex-1 min-h-0">
                {markingSub.answers.map((ans, idx) => {
                  const matchedQ =
                    linkedAssessment?.questions.find((item) => item.id === ans.questionId) ??
                    linkedAssessment?.questions[idx];
                  return (
                    <div
                      key={ans.questionId}
                      className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-[#26334A]">
                          Q{idx + 1}
                          {matchedQ?.prompt ? (
                            <>
                              {': '}
                              <FormattedQuestionText text={matchedQ.prompt} />
                            </>
                          ) : null}
                        </p>
                        {matchedQ?.marks !== undefined && (
                          <span className="shrink-0 text-[11px] font-semibold text-[#2457A6] tabular-nums">
                            {matchedQ.marks} marks
                          </span>
                        )}
                      </div>
                      <p className="text-slate-700">
                        <span className="font-semibold text-slate-500">Learner Answer: </span>
                        {ans.response || <span className="italic text-slate-400">(No answer)</span>}
                      </p>
                      <p className="text-emerald-800 bg-emerald-50/70 border border-emerald-200/70 rounded-lg px-2.5 py-1.5">
                        <span className="font-semibold">Correct / Marking Key: </span>
                        {matchedQ?.correctAnswer?.trim()
                          ? matchedQ.correctAnswer
                          : 'No fixed answer key provided (mark against rubric)'}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Final Score (out of {markingSub.totalMarks})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={markingSub.totalMarks}
                    value={Number.isNaN(markScore) ? '' : markScore}
                    onChange={(e) => {
                      const val = e.target.value === '' ? NaN : Number(e.target.value);
                      setMarkScore(val);
                      if (Number.isNaN(val)) {
                        setMarkError('Please enter a valid numerical score.');
                      } else if (val < 0) {
                        setMarkError('Score cannot be negative (minimum is 0).');
                      } else if (val > markingSub.totalMarks) {
                        setMarkError(
                          `Invalid score: ${val} exceeds the maximum quiz marks of ${markingSub.totalMarks}.`
                        );
                      } else {
                        setMarkError(null);
                      }
                    }}
                    className={`w-full rounded-xl border px-3 py-2 text-sm tabular-nums ${
                      invalidScore
                        ? 'border-red-400 bg-red-50/40 text-red-800 focus:outline-none focus:border-red-600'
                        : 'border-slate-200 focus:outline-none focus:border-[#2457A6]'
                    }`}
                  />
                  {(markError || liveValidationMsg) && (
                    <p className="mt-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{markError || liveValidationMsg}</span>
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Written Teacher Feedback
                  </label>
                  <textarea
                    rows={3}
                    value={markFeedback}
                    onChange={(e) => setMarkFeedback(e.target.value)}
                    placeholder="Provide encouraging, specific guidance..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                {onUpdateSubmissionBadges && (
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-slate-600">
                      Award Test Badges (shown on Term Report Card)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {TEST_BADGE_PRESETS.map((badge) => {
                        const active = markBadges.includes(badge);
                        return (
                          <button
                            key={badge}
                            type="button"
                            onClick={() =>
                              setMarkBadges((prev) =>
                                prev.includes(badge) ? prev.filter((b) => b !== badge) : [...prev, badge]
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                              active
                                ? 'bg-amber-100 border-amber-400 text-amber-900'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <Award className="w-3 h-3" />
                            <span>{badge}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={customBadgeInput}
                        onChange={(e) => setCustomBadgeInput(e.target.value)}
                        placeholder="Add custom badge (e.g. Fast Thinker)"
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed = customBadgeInput.trim();
                          if (trimmed && !markBadges.includes(trimmed)) {
                            setMarkBadges((prev) => [...prev, trimmed]);
                          }
                          setCustomBadgeInput('');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-medium text-slate-700 hover:bg-slate-200 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMarkingSub(null);
                    setMarkError(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingMark || invalidScore}
                  onClick={async () => {
                    if (Number.isNaN(markScore) || markScore < 0 || markScore > markingSub.totalMarks) {
                      setMarkError(
                        `Marks cannot exceed ${markingSub.totalMarks} or be less than 0.`
                      );
                      return;
                    }
                    setSavingMark(true);
                    setMarkError(null);
                    try {
                      await onMarkSubmission(markingSub, markScore, markFeedback);
                      if (onUpdateSubmissionBadges && markBadges.length > 0) {
                        await onUpdateSubmissionBadges(markingSub.id, markBadges);
                      }
                      setMarkingSub(null);
                    } catch (err) {
                      setMarkError(
                        err instanceof Error ? err.message : 'Unable to save marks.'
                      );
                    } finally {
                      setSavingMark(false);
                    }
                  }}
                  className="px-5 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-medium hover:bg-[#1D4687] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer"
                >
                  {savingMark ? 'Saving...' : 'Save Marks & Notify'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Delete Quiz Confirmation Modal (also deletes attached images from Supabase Storage) */}
      {deleteTarget && onDeleteAssessment && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-red-50 text-red-600 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-lg text-[#26334A]">
                  Delete Assessment?
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Are you sure you want to permanently delete <strong>{deleteTarget.title}</strong>? Any attached quiz pictures in cloud storage and all learner submissions for this assessment will also be removed.
                </p>
              </div>
            </div>
            {deleteError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {deleteError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingQuiz}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingQuiz}
                onClick={async () => {
                  setDeletingQuiz(true);
                  setDeleteError(null);
                  try {
                    await onDeleteAssessment(deleteTarget.id);
                    setDeleteTarget(null);
                    setStatusBanner('Assessment and attached pictures deleted.');
                    setTimeout(() => setStatusBanner(null), 3500);
                  } catch (err) {
                    setDeleteError(err instanceof Error ? err.message : 'Unable to delete assessment.');
                  } finally {
                    setDeletingQuiz(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingQuiz ? 'Deleting...' : 'Delete Permanently'}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Quick Test Badge Award Modal (from Results table) */}
      {badgeModalSub && onUpdateSubmissionBadges && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div>
              <h2 className="font-display font-bold text-lg text-[#26334A]">
                Award Test Badges
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {badgeModalSub.learnerName} · {badgeModalSub.assessmentTitle} ({badgeModalSub.percentage ?? 0}%)
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {TEST_BADGE_PRESETS.map((badge) => {
                const active = badgeModalList.includes(badge);
                return (
                  <button
                    key={badge}
                    type="button"
                    onClick={() =>
                      setBadgeModalList((prev) =>
                        prev.includes(badge) ? prev.filter((b) => b !== badge) : [...prev, badge]
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                      active
                        ? 'bg-amber-100 border-amber-400 text-amber-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>{badge}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={badgeModalCustom}
                onChange={(e) => setBadgeModalCustom(e.target.value)}
                placeholder="Custom badge (e.g. Resilience Award)"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = badgeModalCustom.trim();
                  if (trimmed && !badgeModalList.includes(trimmed)) {
                    setBadgeModalList((prev) => [...prev, trimmed]);
                  }
                  setBadgeModalCustom('');
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                Add
              </button>
            </div>
            {badgeModalList.length > 0 && (
              <p className="text-xs text-amber-800 bg-amber-50 rounded-xl px-3 py-2">
                Selected: <strong>{badgeModalList.join(', ')}</strong>
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBadgeModalSub(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingBadges}
                onClick={async () => {
                  setSavingBadges(true);
                  try {
                    await onUpdateSubmissionBadges(badgeModalSub.id, badgeModalList);
                    setBadgeModalSub(null);
                    setStatusBanner(`Badges saved for ${badgeModalSub.learnerName}.`);
                    setTimeout(() => setStatusBanner(null), 3500);
                  } finally {
                    setSavingBadges(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] disabled:opacity-60 cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" />
                <span>{savingBadges ? 'Saving...' : 'Save Badges'}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
