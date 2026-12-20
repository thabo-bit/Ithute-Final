import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  BookMarked,
  Plus,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  FileText,
  Video,
  Trash2,
  Search,
  CalendarDays,
  ClipboardCheck,
  Award,
  Upload,
  Download,
  Pencil,
  X,
  AlertTriangle,
  Filter,
  ChevronDown,
  Link2,
  Loader2,
  WifiOff,
  Wifi,
  Bookmark,
  BookmarkCheck,
  Volume2,
  VolumeX,
  HelpCircle,
  Timer,
  Lock,
  Unlock,
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  ClipboardList,
} from 'lucide-react';
import { LessonMediaShowcase } from './LessonMediaShowcase';
import { DocumentViewer } from './DocumentViewer';
import type {
  Assessment,
  CalendarEvent,
  DirectoryMember,
  Lesson,
  LessonProgress,
  MaterialType,
  NavTab,
  PriorityLevel,
  Subject,
  Submission,
  UserProfile,
} from '../types/lms';
import { authFetch } from '../lib/apiSession';
import { parseApiJson, resolveMediaAssetUrl } from '../lib/apiClient';
import { formatVideoEmbed } from '../lib/authUtils';
import { GRADE_LEVELS, getPhaseForGrade } from '../data/capsCurriculum';

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function uploadAssetToBackend(
  file: File,
  kind: 'material' | 'textbook' | 'video'
): Promise<{
  url: string;
  fileName: string;
  materialType?: MaterialType;
}> {
  const endpoint = kind === 'video' ? '/api/videos/upload' : '/api/materials/upload';
  const formField = kind === 'video' ? 'video' : 'file';
  const fallbackLabel =
    kind === 'video'
      ? 'Video upload failed.'
      : kind === 'textbook'
      ? 'Textbook upload failed.'
      : 'File upload failed.';

  const fd = new FormData();
  fd.append(formField, file);
  if (kind === 'textbook') {
    fd.append('kind', 'textbook');
  }

  let res: Response;
  try {
    res = await authFetch(endpoint, { method: 'POST', body: fd });
  } catch {
    throw new Error(
      'Connection dropped while uploading. Make sure your server is running and try again.'
    );
  }

  const data = await parseApiJson<{
    url?: string;
    fileName?: string;
    materialType?: MaterialType;
    error?: string;
  }>(res, fallbackLabel);
  if (!res.ok || !data.url) {
    throw new Error(data.error || fallbackLabel);
  }
  return {
    url: data.url,
    fileName: data.fileName || file.name,
    materialType: data.materialType,
  };
}

interface SubjectsAndVideosProps {
  profile: UserProfile;
  subjects: Subject[];
  directory?: DirectoryMember[];
  selectedSubjectId: string | null;
  onSelectSubject: (id: string | null) => void;
  lessons: Lesson[];
  lessonProgress: LessonProgress[];
  assessments: Assessment[];
  submissions: Submission[];
  calendarEvents: CalendarEvent[];
  onNavigate?: (tab: NavTab) => void;
  onCreateLesson: (payload: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateLesson: (
    id: string,
    updates: Partial<Omit<Lesson, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onReorderLesson: (lesson: Lesson, direction: 'up' | 'down') => Promise<void>;
  onDeleteLesson: (id: string) => Promise<void>;
  onToggleLessonComplete: (lesson: Lesson, completed: boolean) => Promise<void>;
  onSendHelpRequest?: (payload: {
    topic: string;
    subjectId?: string;
    message: string;
    linkTab?: string;
  }) => Promise<void>;
}

interface LessonStudyMeta {
  lastPage: number;
  pageBookmarks: number[];
  notes: string;
  chapters: Array<{ label: string; page: number }>;
  videoTimestamps: Array<{ time: string; label: string }>;
}

const DEFAULT_LESSON_STUDY_META: LessonStudyMeta = {
  lastPage: 1,
  pageBookmarks: [],
  notes: '',
  chapters: [],
  videoTimestamps: [],
};

function extractKeyTakeaways(lesson: Lesson): string[] {
  const source = `${lesson.content || ''}\n${lesson.description || ''}`.trim();
  const rawLines = source
    .split(/[\n•]+/)
    .map((line) => line.replace(/^[-*\d.)\s]+/, '').trim())
    .filter((line) => line.length >= 16);
  if (rawLines.length >= 3) {
    return rawLines.slice(0, 3);
  }
  const sentences = source
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16);
  const combined = [...rawLines, ...sentences.filter((s) => !rawLines.includes(s))];
  if (combined.length > 0) {
    return combined.slice(0, 3);
  }
  return [
    `Focus on ${lesson.topic || lesson.moduleTitle || lesson.title} for ${lesson.grade}.`,
    'Work through the attached notes, examples, or video carefully before attempting practice quizzes.',
    'Bookmark key pages or timestamps and tap "I’m Stuck" if you need educator support.',
  ];
}

function isPastPaperLesson(lesson: Lesson): boolean {
  if (lesson.materialType === 'past_paper') return true;
  return /past\s*paper|exam\s*paper|question\s*paper|memorandum|\bmemo\b/i.test(
    `${lesson.title} ${lesson.topic || ''} ${lesson.fileName || ''}`
  );
}

function getLessonDateMs(lesson: Lesson): number {
  const candidates = [lesson.updatedAt, lesson.createdAt];
  for (const c of candidates) {
    if (!c) continue;
    if (typeof c === 'object') {
      const obj = c as { toMillis?: () => number; seconds?: number };
      if (typeof obj.toMillis === 'function') return obj.toMillis();
      if (typeof obj.seconds === 'number') return obj.seconds * 1000;
    }
    if (typeof c === 'string') {
      const parsed = Date.parse(c);
      if (!Number.isNaN(parsed)) return parsed;
    }
  }
  const match = lesson.id.match(/(\d{13})/);
  return match ? Number(match[1]) : 0;
}

function formatLessonDate(lesson: Lesson): string {
  const ms = getLessonDateMs(lesson);
  if (!ms) return '';
  return new Date(ms).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function toLocalYmd(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function lessonHasPdf(lesson: Lesson): boolean {
  return (
    lesson.materialType === 'pdf' ||
    lesson.materialType === 'textbook' ||
    /\.pdf(\?|$)/i.test(`${lesson.fileUrl || ''} ${lesson.fileName || ''}`)
  );
}

function lessonHasVideo(lesson: Lesson): boolean {
  if (lesson.materialType === 'video' || Boolean(lesson.videoUrl && lesson.videoUrl.trim())) {
    return true;
  }
  if (lesson.fileUrl && lesson.fileUrl.trim()) {
    const embed = formatVideoEmbed(lesson.fileUrl);
    return embed.platform === 'youtube' || embed.platform === 'facebook';
  }
  return false;
}

export function SubjectsAndVideosView(props: SubjectsAndVideosProps) {
  const {
    profile,
    subjects,
    directory = [],
    selectedSubjectId,
    onSelectSubject,
    lessons,
    lessonProgress,
    assessments,
    submissions,
    calendarEvents,
    onNavigate,
    onCreateLesson,
    onUpdateLesson,
    onReorderLesson,
    onDeleteLesson,
    onToggleLessonComplete,
    onSendHelpRequest,
  } = props;

  const lockedRole = profile.role;
  const isParent = lockedRole === 'parent';
  const isLearner = lockedRole === 'learner';
  const canManageContent = lockedRole === 'admin' || lockedRole === 'teacher';
  const formRef = useRef<HTMLFormElement | null>(null);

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

  const parentChildren = useMemo(() => {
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

  // Unified filters
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState<string>(
    lockedRole === 'learner' && profile.grade ? profile.grade : 'All'
  );
  const [termFilter, setTermFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d' | 'custom'>('all');
  const [customDate, setCustomDate] = useState<string>('');
  const [sortBy, setSortBy] = useState<'newest' | 'priority' | 'oldest' | 'title'>('newest');

  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [confirmDeleteLesson, setConfirmDeleteLesson] = useState<Lesson | null>(null);
  const [deletingLesson, setDeletingLesson] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [showAllLessons, setShowAllLessons] = useState(false);

  // Offline Saving & Data-Saver Mode
  const dataSaverKey = `ithuteng_data_saver_${profile.uid}`;
  const offlineKey = `ithuteng_offline_lessons_${profile.uid}`;
  const notesMapKey = `ithuteng_lesson_notes_${profile.uid}`;

  const [dataSaver, setDataSaver] = useState<boolean>(() => {
    try {
      return localStorage.getItem(dataSaverKey) === '1';
    } catch {
      return false;
    }
  });
  const [savedOfflineIds, setSavedOfflineIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(offlineKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [offlineOnly, setOfflineOnly] = useState(false);
  const [offlineFeedback, setOfflineFeedback] = useState<string | null>(null);

  // Per-lesson PDF/Textbook & Video study metadata
  const [lessonMetaMap, setLessonMetaMap] = useState<Record<string, LessonStudyMeta>>(() => {
    try {
      const raw = localStorage.getItem(notesMapKey);
      return raw ? (JSON.parse(raw) as Record<string, LessonStudyMeta>) : {};
    } catch {
      return {};
    }
  });
  const [bookmarkPageInput, setBookmarkPageInput] = useState('1');
  const [chapterLabelInput, setChapterLabelInput] = useState('');
  const [chapterPageInput, setChapterPageInput] = useState('1');
  const [videoTsInput, setVideoTsInput] = useState('01:30');
  const [videoTsLabel, setVideoTsLabel] = useState('');
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const modalVideoRef = useRef<HTMLVideoElement | null>(null);

  // Read Aloud (Text-to-Speech)
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Past Exam Paper Timer & Memo Toggle
  const [examMinutes, setExamMinutes] = useState(60);
  const [examSecondsLeft, setExamSecondsLeft] = useState(60 * 60);
  const [examRunning, setExamRunning] = useState(false);
  const [memoUnlocked, setMemoUnlocked] = useState(false);

  // Spacious Document & Memo Reader Modal State
  const [docViewTab, setDocViewTab] = useState<'paper' | 'memo'>('paper');
  const [isDocExpanded, setIsDocExpanded] = useState(false);
  const [showInlineMemoEditor, setShowInlineMemoEditor] = useState(false);
  const [modalMemoFileName, setModalMemoFileName] = useState('');
  const [modalMemoUrl, setModalMemoUrl] = useState('');
  const [modalMemoNotes, setModalMemoNotes] = useState('');
  const [uploadingModalMemo, setUploadingModalMemo] = useState(false);
  const [savingModalMemo, setSavingModalMemo] = useState(false);
  const [modalMemoError, setModalMemoError] = useState<string | null>(null);
  const [modalMemoSuccess, setModalMemoSuccess] = useState<string | null>(null);

  // 1-Tap "I'm Stuck" Help Request
  const [sendingHelp, setSendingHelp] = useState(false);
  const [helpStatusMsg, setHelpStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(dataSaverKey, dataSaver ? '1' : '0');
    } catch {
      // ignore
    }
  }, [dataSaver, dataSaverKey]);

  useEffect(() => {
    try {
      localStorage.setItem(offlineKey, JSON.stringify(savedOfflineIds));
    } catch {
      // ignore
    }
  }, [savedOfflineIds, offlineKey]);

  useEffect(() => {
    try {
      localStorage.setItem(notesMapKey, JSON.stringify(lessonMetaMap));
    } catch {
      // ignore
    }
  }, [lessonMetaMap, notesMapKey]);

  useEffect(() => {
    if (!examRunning) return;
    const t = window.setInterval(() => {
      setExamSecondsLeft((prev) => {
        if (prev <= 1) {
          setExamRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [examRunning]);

  useEffect(() => {
    if (modalVideoRef.current) {
      modalVideoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, activeLesson]);

  useEffect(() => {
    // Reset modal helpers when switching lessons
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setExamRunning(false);
    setExamSecondsLeft(examMinutes * 60);
    setMemoUnlocked(false);
    setDocViewTab('paper');
    setIsDocExpanded(false);
    setShowInlineMemoEditor(false);
    setModalMemoError(null);
    setModalMemoSuccess(null);
    setHelpStatusMsg(null);
    if (activeLesson) {
      const m = lessonMetaMap[activeLesson.id] ?? DEFAULT_LESSON_STUDY_META;
      setBookmarkPageInput(String(m.lastPage || 1));
      setModalMemoFileName(activeLesson.memoFileName || '');
      setModalMemoUrl(activeLesson.memoUrl || '');
      setModalMemoNotes(activeLesson.memoNotes || '');
    } else {
      setModalMemoFileName('');
      setModalMemoUrl('');
      setModalMemoNotes('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLesson?.id]);

  const updateLessonMeta = (lessonId: string, updater: (prev: LessonStudyMeta) => LessonStudyMeta) => {
    setLessonMetaMap((prev) => {
      const current = prev[lessonId] ?? DEFAULT_LESSON_STUDY_META;
      return { ...prev, [lessonId]: updater(current) };
    });
  };

  const toggleSaveOffline = async (lesson: Lesson) => {
    const alreadySaved = savedOfflineIds.includes(lesson.id);
    if (alreadySaved) {
      setSavedOfflineIds((prev) => prev.filter((id) => id !== lesson.id));
      setOfflineFeedback(`Removed "${lesson.title}" from offline list.`);
    } else {
      setSavedOfflineIds((prev) => [...prev, lesson.id]);
      const assetUrl = resolveMediaAssetUrl(lesson.fileUrl);
      if (assetUrl && typeof window !== 'undefined' && 'caches' in window) {
        try {
          const cache = await window.caches.open('ithuteng-offline-materials-v1');
          await cache.add(assetUrl);
        } catch {
          // Cross-origin or opaque response fallback — still keep metadata saved offline
        }
      }
      setOfflineFeedback(`Saved "${lesson.title}" for quick offline access.`);
    }
    window.setTimeout(() => setOfflineFeedback(null), 2800);
  };

  const toggleReadAloud = (lesson: Lesson) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const text = `${lesson.title}. ${lesson.description || ''}. ${lesson.content || ''}`.trim();
    if (!text) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.95;
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  // Create / Edit Lesson / Material / Video form (Teacher / Admin)
  const [showAddLesson, setShowAddLesson] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [lesSubject, setLesSubject] = useState(selectedSubjectId || subjects[0]?.id || 'subj-math');
  const [lesGrade, setLesGrade] = useState('Grade 11');
  const [lesTerm, setLesTerm] = useState('Term 1');
  const [lesTopic, setLesTopic] = useState('');
  const [lesModule, setLesModule] = useState('');
  const [lesTitle, setLesTitle] = useState('');
  const [lesDesc, setLesDesc] = useState('');
  const [lesContent, setLesContent] = useState('');
  const [lesType, setLesType] = useState<MaterialType>('lesson');
  const [lesFileName, setLesFileName] = useState('');
  const [lesFileUrl, setLesFileUrl] = useState('');
  const [lesMemoFileName, setLesMemoFileName] = useState('');
  const [lesMemoUrl, setLesMemoUrl] = useState('');
  const [lesMemoNotes, setLesMemoNotes] = useState('');
  const [uploadingMemo, setUploadingMemo] = useState(false);
  const [memoUploadError, setMemoUploadError] = useState<string | null>(null);
  const [showMemoLinkInput, setShowMemoLinkInput] = useState(false);
  const [lesVideoUrl, setLesVideoUrl] = useState('');
  const [videoInputMode, setVideoInputMode] = useState<'link' | 'upload'>('link');
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadedVideoName, setUploadedVideoName] = useState('');
  const [videoUploadError, setVideoUploadError] = useState<string | null>(null);
  const [uploadingMaterial, setUploadingMaterial] = useState(false);
  const [uploadedFileSize, setUploadedFileSize] = useState<string>('');
  const [materialUploadError, setMaterialUploadError] = useState<string | null>(null);
  const [lessonFormError, setLessonFormError] = useState<string | null>(null);
  const [savingLesson, setSavingLesson] = useState(false);
  const [lesPriority, setLesPriority] = useState<PriorityLevel>('high');
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showExternalLinkInput, setShowExternalLinkInput] = useState(false);

  const isPdfSelectedOrAttached = useMemo(() => {
    return (
      lesType === 'pdf' ||
      lesType === 'textbook' ||
      /\.pdf(\?|$)/i.test(`${lesFileUrl} ${lesFileName}`)
    );
  }, [lesType, lesFileUrl, lesFileName]);

  useEffect(() => {
    if (isPdfSelectedOrAttached) {
      if (lesVideoUrl) setLesVideoUrl('');
      if (uploadedVideoName) setUploadedVideoName('');
      if (videoUploadError) setVideoUploadError(null);
    }
  }, [isPdfSelectedOrAttached, lesVideoUrl, uploadedVideoName, videoUploadError]);

  useEffect(() => {
    if (selectedSubjectId && !editingLesson) {
      setLesSubject(selectedSubjectId);
    }
  }, [selectedSubjectId, editingLesson]);

  useEffect(() => {
    if (lockedRole === 'learner' && profile.grade) {
      setGradeFilter(profile.grade);
    }
  }, [lockedRole, profile.grade]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const teachersList = useMemo(
    () => directory.filter((m) => m.role === 'teacher' && m.status !== 'inactive'),
    [directory]
  );

  const findSubjectTeacher = (subj: Subject | null, targetGrade?: string): string | null => {
    if (!subj) return null;
    const g = targetGrade || profile.grade || '';
    const exactMatch = teachersList.find((t) =>
      (t.teachingAssignments ?? []).some(
        (a) => a.subjectId === subj.id && (!g || a.grade === g)
      )
    );
    if (exactMatch) return exactMatch.fullName;
    const anyGradeMatch = teachersList.find(
      (t) =>
        (t.teachingAssignments ?? []).some((a) => a.subjectId === subj.id) ||
        (t.subjectIds ?? []).includes(subj.id) ||
        (subj.teacherUids ?? []).includes(t.authUid || t.id)
    );
    return anyGradeMatch ? anyGradeMatch.fullName : null;
  };

  // Role-scoped subjects for the Subject dropdown filter & subject info bar
  const visibleSubjects = useMemo(() => {
    const activeOnes = subjects
      .filter((s) => s.status === 'active')
      .sort((a, b) => a.name.localeCompare(b.name));

    if (lockedRole === 'learner') {
      const assignedIds = new Set<string>([
        ...(profile.subjectIds ?? []),
        ...(profile.homeLanguageId ? [profile.homeLanguageId] : []),
      ]);
      const learnerPhase = profile.schoolPhase ?? getPhaseForGrade(profile.grade);
      return activeOnes.filter((s) => {
        if (assignedIds.size > 0) {
          return assignedIds.has(s.id);
        }
        if (profile.grade && s.grades?.length > 0) {
          return s.grades.includes(profile.grade) && !s.isHomeLanguage && s.category !== 'Elective';
        }
        return s.phase === learnerPhase;
      });
    }
    if (isParent) {
      if (!activeChild) return [];
      const childIds = new Set<string>([
        ...(activeChild.subjectIds ?? []),
        ...(activeChild.homeLanguageId ? [activeChild.homeLanguageId] : []),
      ]);
      const childPhase = activeChild.schoolPhase ?? getPhaseForGrade(activeChild.grade);
      return activeOnes.filter((s) => {
        if (childIds.size > 0) return childIds.has(s.id);
        if (activeChild.grade && s.grades?.length > 0) {
          return s.grades.includes(activeChild.grade) && !s.isHomeLanguage && s.category !== 'Elective';
        }
        return s.phase === childPhase;
      });
    }
    if (gradeFilter !== 'All') {
      return activeOnes.filter((s) => (s.grades ?? []).includes(gradeFilter));
    }
    return activeOnes;
  }, [subjects, lockedRole, isParent, activeChild, profile, gradeFilter]);

  const currentSubject = subjects.find((s) => s.id === selectedSubjectId) ?? null;

  const filteredLessons = useMemo(() => {
    const allowedSubjSet = new Set(visibleSubjects.map((s) => s.id));
    const learnerAssignedSet = new Set<string>([
      ...(profile.subjectIds ?? []),
      ...(profile.homeLanguageId ? [profile.homeLanguageId] : []),
    ]);
    const childAssignedSet = activeChild
      ? new Set<string>([
          ...(activeChild.subjectIds ?? []),
          ...(activeChild.homeLanguageId ? [activeChild.homeLanguageId] : []),
        ])
      : new Set<string>();

    const nowMs = Date.now();
    const todayYmd = toLocalYmd(nowMs);

    return lessons
      .filter((l) => {
        if (lockedRole === 'learner') {
          if (learnerAssignedSet.size > 0 && !learnerAssignedSet.has(l.subjectId)) return false;
          if (allowedSubjSet.size > 0 && !allowedSubjSet.has(l.subjectId)) return false;
          if (profile.grade && l.grade && l.grade !== profile.grade) return false;
        }
        if (isParent) {
          if (!activeChild) return false;
          if (childAssignedSet.size > 0 && !childAssignedSet.has(l.subjectId)) return false;
          if (allowedSubjSet.size > 0 && !allowedSubjSet.has(l.subjectId)) return false;
          if (activeChild.grade && l.grade && l.grade !== activeChild.grade) return false;
        }
        if (selectedSubjectId && l.subjectId !== selectedSubjectId) return false;
        if (gradeFilter !== 'All' && l.grade !== gradeFilter) return false;
        if (termFilter !== 'All' && (l.term ?? 'Term 1') !== termFilter) return false;
        if (offlineOnly && !savedOfflineIds.includes(l.id)) return false;

        if (typeFilter !== 'all') {
          if (typeFilter === 'pdf') {
            if (!lessonHasPdf(l)) return false;
          } else if (typeFilter === 'video') {
            if (!lessonHasVideo(l)) return false;
          } else if (l.materialType !== typeFilter) {
            return false;
          }
        }

        if (dateFilter !== 'all') {
          const ms = getLessonDateMs(l);
          if (!ms) return false;
          if (dateFilter === 'today') {
            if (toLocalYmd(ms) !== todayYmd) return false;
          } else if (dateFilter === '7d') {
            if (nowMs - ms > 7 * 24 * 60 * 60 * 1000) return false;
          } else if (dateFilter === '30d') {
            if (nowMs - ms > 30 * 24 * 60 * 60 * 1000) return false;
          } else if (dateFilter === 'custom' && customDate) {
            if (toLocalYmd(ms) !== customDate) return false;
          }
        }

        if (search.trim()) {
          const q = search.trim().toLowerCase();
          const subjName = subjects.find((s) => s.id === l.subjectId)?.name?.toLowerCase() ?? '';
          const subjCode = subjects.find((s) => s.id === l.subjectId)?.code?.toLowerCase() ?? '';
          return (
            l.title.toLowerCase().includes(q) ||
            (l.topic ?? '').toLowerCase().includes(q) ||
            (l.moduleTitle ?? '').toLowerCase().includes(q) ||
            (l.description ?? '').toLowerCase().includes(q) ||
            (l.fileName ?? '').toLowerCase().includes(q) ||
            (l.teacherName ?? '').toLowerCase().includes(q) ||
            subjName.includes(q) ||
            subjCode.includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'newest') {
          const diff = getLessonDateMs(b) - getLessonDateMs(a);
          if (diff !== 0) return diff;
        } else if (sortBy === 'oldest') {
          const diff = getLessonDateMs(a) - getLessonDateMs(b);
          if (diff !== 0) return diff;
        } else if (sortBy === 'title') {
          return a.title.localeCompare(b.title);
        }
        const prioOrder: Record<PriorityLevel, number> = { high: 0, medium: 1, normal: 2 };
        if (prioOrder[a.priority] !== prioOrder[b.priority]) {
          return prioOrder[a.priority] - prioOrder[b.priority];
        }
        return a.orderIndex - b.orderIndex;
      });
  }, [
    lessons,
    subjects,
    visibleSubjects,
    lockedRole,
    isParent,
    activeChild,
    profile.subjectIds,
    profile.homeLanguageId,
    profile.grade,
    selectedSubjectId,
    gradeFilter,
    termFilter,
    typeFilter,
    dateFilter,
    customDate,
    sortBy,
    search,
  ]);

  const columnsCount = isMobileViewport ? 2 : 3;
  const lessonsPerColumn = 5;
  const pageSize = columnsCount * lessonsPerColumn;
  const totalPages = Math.max(1, Math.ceil(filteredLessons.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    selectedSubjectId,
    gradeFilter,
    termFilter,
    typeFilter,
    dateFilter,
    customDate,
    sortBy,
    search,
    columnsCount,
  ]);

  const displayedLessons = useMemo(() => {
    if (showAllLessons) return filteredLessons;
    const start = (safePage - 1) * pageSize;
    return filteredLessons.slice(start, start + pageSize);
  }, [filteredLessons, showAllLessons, safePage, pageSize]);

  const subjectAssessments = useMemo(() => {
    if (!currentSubject) return [];
    return assessments.filter((a) => {
      if (a.subjectId !== currentSubject.id) return false;
      if (lockedRole === 'learner') {
        if (a.status !== 'published') return false;
        if (profile.grade && a.grade && a.grade !== profile.grade) return false;
      }
      if (isParent && activeChild) {
        if (a.status !== 'published') return false;
        if (activeChild.grade && a.grade && a.grade !== activeChild.grade) return false;
      }
      return true;
    });
  }, [assessments, currentSubject, lockedRole, isParent, activeChild, profile.grade]);

  const subjectEvents = useMemo(() => {
    if (!currentSubject) return [];
    return calendarEvents.filter((e) => e.subjectId === currentSubject.id);
  }, [calendarEvents, currentSubject]);

  const subjectSubmissions = useMemo(() => {
    if (!currentSubject) return [];
    if (isParent && activeChild) {
      const childIds = new Set<string>(
        [activeChild.id, activeChild.authUid].filter((v): v is string => Boolean(v))
      );
      return submissions.filter(
        (s) =>
          s.subjectId === currentSubject.id &&
          (childIds.has(s.learnerUid) || s.learnerName === activeChild.fullName)
      );
    }
    return submissions.filter(
      (s) =>
        s.subjectId === currentSubject.id &&
        (lockedRole !== 'learner' || s.learnerUid === profile.uid)
    );
  }, [submissions, currentSubject, lockedRole, isParent, activeChild, profile.uid]);

  const subjectAvg = useMemo(() => {
    const scored = subjectSubmissions.filter((s) => typeof s.percentage === 'number');
    if (scored.length === 0) return null;
    const sum = scored.reduce((acc, s) => acc + (s.percentage ?? 0), 0);
    return Math.round(sum / scored.length);
  }, [subjectSubmissions]);

  const isCompleted = (lessonId: string) => {
    if (isParent && activeChild) {
      const childIds = new Set<string>(
        [activeChild.id, activeChild.authUid].filter((v): v is string => Boolean(v))
      );
      return lessonProgress.some(
        (p) => p.lessonId === lessonId && p.completed && childIds.has(p.learnerUid)
      );
    }
    return lessonProgress.some((p) => p.lessonId === lessonId && p.completed);
  };

  const canModifyLesson = (lesson: Lesson) =>
    lockedRole === 'admin' || (lockedRole === 'teacher' && lesson.teacherUid === profile.uid);

  const priorityLabel: Record<PriorityLevel, { text: string; cls: string }> = {
    high: { text: 'High Priority · Exam Prep', cls: 'text-red-700 bg-red-50' },
    medium: { text: 'Medium Priority · Upcoming', cls: 'text-amber-800 bg-amber-50' },
    normal: { text: 'Normal · Study Resource', cls: 'text-slate-600 bg-slate-100' },
  };

  const subjectTopicsToDisplay = useMemo(() => {
    if (!currentSubject?.topicsByGrade) return [];
    if (lockedRole === 'learner' && profile.grade) {
      return currentSubject.topicsByGrade[profile.grade]
        ? [[profile.grade, currentSubject.topicsByGrade[profile.grade]] as [string, string[]]]
        : [];
    }
    if (isParent && activeChild?.grade && currentSubject.topicsByGrade[activeChild.grade]) {
      return [[activeChild.grade, currentSubject.topicsByGrade[activeChild.grade]] as [string, string[]]];
    }
    if (gradeFilter !== 'All' && currentSubject.topicsByGrade[gradeFilter]) {
      return [[gradeFilter, currentSubject.topicsByGrade[gradeFilter]] as [string, string[]]];
    }
    return Object.entries(currentSubject.topicsByGrade);
  }, [currentSubject, gradeFilter, lockedRole, isParent, activeChild, profile.grade]);

  const resetLessonForm = () => {
    setEditingLesson(null);
    setLesSubject(selectedSubjectId || visibleSubjects[0]?.id || subjects[0]?.id || '');
    setLesGrade(gradeFilter !== 'All' ? gradeFilter : 'Grade 11');
    setLesTerm(termFilter !== 'All' ? termFilter : 'Term 1');
    setLesTopic('');
    setLesModule('');
    setLesTitle('');
    setLesDesc('');
    setLesContent('');
    setLesType('lesson');
    setLesPriority('high');
    setLesFileName('');
    setLesFileUrl('');
    setLesMemoFileName('');
    setLesMemoUrl('');
    setLesMemoNotes('');
    setUploadingMemo(false);
    setMemoUploadError(null);
    setShowMemoLinkInput(false);
    setLesVideoUrl('');
    setVideoInputMode('link');
    setUploadedVideoName('');
    setUploadingMaterial(false);
    setUploadedFileSize('');
    setMaterialUploadError(null);
    setLessonFormError(null);
    setShowMoreDetails(false);
    setIsDraggingFile(false);
    setShowExternalLinkInput(false);
  };

  const openCreateForm = () => {
    if (showAddLesson && !editingLesson) {
      setShowAddLesson(false);
      resetLessonForm();
      return;
    }
    resetLessonForm();
    setShowAddLesson(true);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const openEditForm = (lesson: Lesson) => {
    setEditingLesson(lesson);
    setLesSubject(lesson.subjectId);
    setLesGrade(lesson.grade || 'Grade 11');
    setLesTerm(lesson.term || 'Term 1');
    setLesTopic(lesson.topic || '');
    setLesModule(lesson.moduleTitle || '');
    setLesTitle(lesson.title || '');
    setLesDesc(lesson.description || '');
    setLesContent(lesson.content || '');
    setLesType(lesson.materialType || 'lesson');
    setLesPriority(lesson.priority || 'high');
    setLesFileName(lesson.fileName || '');
    setLesFileUrl(lesson.fileUrl || '');
    setLesMemoFileName(lesson.memoFileName || '');
    setLesMemoUrl(lesson.memoUrl || '');
    setLesMemoNotes(lesson.memoNotes || '');
    setMemoUploadError(null);
    setShowMemoLinkInput(Boolean(lesson.memoUrl && !lesson.memoFileName));
    setLesVideoUrl(lesson.videoUrl || '');
    const embed = formatVideoEmbed(lesson.videoUrl || '');
    setVideoInputMode(embed.platform === 'direct' ? 'upload' : 'link');
    setUploadedVideoName(embed.platform === 'direct' && lesson.videoUrl ? 'Attached video file' : '');
    setVideoUploadError(null);
    setUploadedFileSize('');
    setMaterialUploadError(null);
    setLessonFormError(null);
    setShowMoreDetails(Boolean(lesson.description || lesson.content || lesson.topic || lesson.moduleTitle));
    setShowExternalLinkInput(Boolean(lesson.fileUrl && !lesson.fileName));
    setIsDraggingFile(false);
    setShowAddLesson(true);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleMaterialFile = async (file: File) => {
    if (!file) return;
    if (file.size > 150 * 1024 * 1024) {
      setMaterialUploadError('File is larger than 150 MB. Please choose a smaller PDF or image.');
      return;
    }
    setMaterialUploadError(null);
    setUploadingMaterial(true);
    try {
      const uploadKind = lesType === 'textbook' ? 'textbook' : 'material';
      const data = await uploadAssetToBackend(file, uploadKind);
      const uploadedName = data.fileName || file.name;
      const looksLikePdf =
        data.materialType === 'pdf' ||
        data.materialType === 'textbook' ||
        file.type === 'application/pdf' ||
        /\.pdf$/i.test(uploadedName);
      setLesFileUrl(data.url);
      setLesFileName(uploadedName);
      setUploadedFileSize(formatBytes(file.size));
      if (!lesTitle.trim()) {
        setLesTitle(uploadedName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim());
      }
      if (lesType === 'textbook') {
        setLesVideoUrl('');
        setUploadedVideoName('');
        setVideoUploadError(null);
      } else if (looksLikePdf) {
        if (lesType === 'lesson' || lesType === 'video' || lesType === 'image') {
          setLesType('pdf');
        }
        setLesVideoUrl('');
        setUploadedVideoName('');
        setVideoUploadError(null);
      } else if (data.materialType && (lesType === 'lesson' || lesType === 'image' || lesType === 'video')) {
        setLesType(data.materialType);
      }
    } catch (err) {
      setMaterialUploadError(
        err instanceof Error ? err.message : 'Unable to upload this file. Please try again.'
      );
    } finally {
      setUploadingMaterial(false);
    }
  };

  const handleMemoFileUpload = async (file: File, target: 'form' | 'modal') => {
    if (!file) return;
    if (file.size > 150 * 1024 * 1024) {
      const msg = 'Memorandum file is larger than 150 MB. Please choose a smaller PDF or image.';
      if (target === 'form') setMemoUploadError(msg);
      else setModalMemoError(msg);
      return;
    }
    if (target === 'form') {
      setMemoUploadError(null);
      setUploadingMemo(true);
    } else {
      setModalMemoError(null);
      setModalMemoSuccess(null);
      setUploadingModalMemo(true);
    }
    try {
      const data = await uploadAssetToBackend(file, 'material');
      const uploadedName = data.fileName || file.name;
      if (target === 'form') {
        setLesMemoUrl(data.url);
        setLesMemoFileName(uploadedName);
      } else {
        setModalMemoUrl(data.url);
        setModalMemoFileName(uploadedName);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to upload memorandum file.';
      if (target === 'form') setMemoUploadError(msg);
      else setModalMemoError(msg);
    } finally {
      if (target === 'form') setUploadingMemo(false);
      else setUploadingModalMemo(false);
    }
  };

  const handleSaveModalMemo = async () => {
    if (!activeLesson || !canManageContent) return;
    setSavingModalMemo(true);
    setModalMemoError(null);
    setModalMemoSuccess(null);
    try {
      const updates = {
        memoFileName: modalMemoFileName.trim(),
        memoUrl: modalMemoUrl.trim(),
        memoNotes: modalMemoNotes.trim(),
      };
      await onUpdateLesson(activeLesson.id, updates);
      setActiveLesson((prev) => (prev && prev.id === activeLesson.id ? { ...prev, ...updates } : prev));
      setModalMemoSuccess(
        updates.memoUrl || updates.memoNotes
          ? 'Memorandum saved successfully.'
          : 'Memorandum removed.'
      );
      setShowInlineMemoEditor(false);
      if (updates.memoUrl || updates.memoNotes) {
        setDocViewTab('memo');
      } else {
        setDocViewTab('paper');
      }
    } catch (err) {
      setModalMemoError(err instanceof Error ? err.message : 'Could not save memorandum.');
    } finally {
      setSavingModalMemo(false);
    }
  };

  const hasActiveFilters = Boolean(
    search.trim() ||
      selectedSubjectId ||
      (lockedRole !== 'learner' && gradeFilter !== 'All') ||
      termFilter !== 'All' ||
      typeFilter !== 'all' ||
      dateFilter !== 'all'
  );

  const clearAllFilters = () => {
    setSearch('');
    onSelectSubject(null);
    if (lockedRole !== 'learner') setGradeFilter('All');
    setTermFilter('All');
    setTypeFilter('all');
    setDateFilter('all');
    setCustomDate('');
    setSortBy('newest');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#26334A]">
            {currentSubject
              ? `${currentSubject.name} (${currentSubject.code}) · Lessons`
              : 'Lessons, PDFs & Video Library'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {lockedRole === 'learner'
              ? `Explore Term 1–4 lessons, PDFs, past papers, and video recordings across your ${visibleSubjects.length} registered CAPS subjects (${profile.grade || 'CAPS'}).`
              : isParent
              ? activeChild
                ? `Review ${activeChild.fullName}'s lessons, PDFs, and video progress (${activeChild.grade || 'CAPS'}).`
                : 'Your parent account does not have a linked learner yet.'
              : 'Manage, filter, and watch structured lessons, PDF documents, worksheets, past papers, and video lessons in one library.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isParent && parentChildren.length > 1 && (
            <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl">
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
                  {child.fullName}
                </button>
              ))}
            </div>
          )}
          {canManageContent && (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-semibold hover:bg-[#1D4687] transition-colors cursor-pointer shadow-xs"
            >
              {showAddLesson && !editingLesson ? (
                <>
                  <X className="w-4 h-4" />
                  <span>Close</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Add Lesson / Textbook</span>
                </>
              )}
            </motion.button>
          )}
        </div>
      </div>

      {/* Stylish Animated Teacher / Admin Upload Composer */}
      <AnimatePresence initial={false}>
        {showAddLesson && canManageContent && (
          <motion.form
            ref={formRef}
            key={editingLesson ? editingLesson.id : 'new-material'}
            initial={{ opacity: 0, y: -12, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.99 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            onSubmit={async (e) => {
              e.preventDefault();
              setLessonFormError(null);
              const targetSubjectId = lesSubject || visibleSubjects[0]?.id || subjects[0]?.id || '';
              if (!targetSubjectId) {
                setLessonFormError('Please create at least one subject first.');
                return;
              }
              if (!lesTitle.trim()) {
                setLessonFormError('Please enter a title.');
                return;
              }
              setSavingLesson(true);
              try {
                const rawFileUrl = lesFileUrl.trim();
                const fileAsVideo = rawFileUrl ? formatVideoEmbed(rawFileUrl) : null;
                const isVideoLinkInFileField = Boolean(
                  fileAsVideo &&
                    (fileAsVideo.platform === 'youtube' || fileAsVideo.platform === 'facebook')
                );
                const normalizedFileUrl = isVideoLinkInFileField ? '' : rawFileUrl;
                const normalizedVideoUrl =
                  (isPdfSelectedOrAttached && !isVideoLinkInFileField ? '' : lesVideoUrl.trim()) ||
                  (isVideoLinkInFileField ? rawFileUrl : '');
                const videoInfo = formatVideoEmbed(normalizedVideoUrl);
                const payload = {
                  subjectId: targetSubjectId,
                  grade: lesGrade,
                  term: lesTerm,
                  topic: lesTopic.trim() || 'General',
                  moduleTitle: lesModule.trim() || 'Module 1',
                  title: lesTitle.trim(),
                  description: lesDesc.trim(),
                  content: lesContent.trim(),
                  materialType:
                    isVideoLinkInFileField && (lesType === 'pdf' || lesType === 'textbook')
                      ? 'video'
                      : lesType,
                  fileName: isVideoLinkInFileField ? '' : lesFileName.trim(),
                  fileUrl: normalizedFileUrl,
                  memoFileName: lesMemoFileName.trim(),
                  memoUrl: lesMemoUrl.trim(),
                  memoNotes: lesMemoNotes.trim(),
                  videoUrl: normalizedVideoUrl,
                  videoPlatform: normalizedVideoUrl ? videoInfo.platform : 'none',
                  priority: lesPriority,
                  orderIndex: editingLesson ? editingLesson.orderIndex : lessons.length + 1,
                  isPublished: editingLesson ? editingLesson.isPublished : true,
                  groupIds: editingLesson?.groupIds ?? [],
                };

                if (editingLesson) {
                  await onUpdateLesson(editingLesson.id, payload);
                } else {
                  await onCreateLesson({
                    ...payload,
                    teacherUid: profile.uid,
                    teacherName: profile.fullName,
                  });
                }

                resetLessonForm();
                setShowAddLesson(false);
              } catch (err) {
                setLessonFormError(err instanceof Error ? err.message : 'Unable to save material.');
              } finally {
                setSavingLesson(false);
              }
            }}
            className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm overflow-hidden"
          >
            {/* Composer Header */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-[#26334A]">
                  {editingLesson ? `Edit: ${editingLesson.title}` : 'Share a Resource'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pick a type, fill in the title, and drop your file or link.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetLessonForm();
                  setShowAddLesson(false);
                }}
                aria-label="Close form"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <AnimatePresence initial={false}>
              {lessonFormError && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-xs flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{lessonFormError}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Step 1: Animated Quick Type Picker */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                {
                  id: 'textbook' as MaterialType,
                  label: 'Textbook PDF',
                  sub: 'Full book or guide',
                  icon: BookMarked,
                  accent: 'text-[#0F766E]',
                  activeCls: 'border-[#0F766E] bg-[#ECFDF5] text-[#0F766E]',
                },
                {
                  id: 'lesson' as MaterialType,
                  label: 'Lesson / Notes',
                  sub: 'Notes, PDF or image',
                  icon: BookOpen,
                  accent: 'text-[#2457A6]',
                  activeCls: 'border-[#2457A6] bg-[#EBF2FC] text-[#2457A6]',
                },
                {
                  id: 'video' as MaterialType,
                  label: 'Video Lesson',
                  sub: 'Link or MP4 upload',
                  icon: Video,
                  accent: 'text-[#25A89A]',
                  activeCls: 'border-[#25A89A] bg-[#E8F7F5] text-[#0F766E]',
                },
                {
                  id: 'worksheet' as MaterialType,
                  label: 'Worksheet / Paper',
                  sub: 'Practice or exam',
                  icon: FileText,
                  accent: 'text-amber-700',
                  activeCls: 'border-amber-500 bg-amber-50 text-amber-800',
                },
              ].map((card) => {
                const Icon = card.icon;
                const isActive =
                  card.id === 'worksheet'
                    ? lesType === 'worksheet' ||
                      lesType === 'past_paper' ||
                      lesType === 'revision_guide' ||
                      lesType === 'slides' ||
                      lesType === 'word'
                    : card.id === 'lesson'
                    ? lesType === 'lesson' || lesType === 'pdf' || lesType === 'image'
                    : lesType === card.id;
                return (
                  <motion.button
                    key={card.id}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={() => {
                      setLesType(card.id);
                      setMaterialUploadError(null);
                      setVideoUploadError(null);
                      if (card.id === 'textbook') {
                        setLesVideoUrl('');
                        setUploadedVideoName('');
                      }
                    }}
                    className={`rounded-xl border p-3 text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                      isActive
                        ? `${card.activeCls} shadow-xs`
                        : 'border-slate-200 bg-[#F6F8FC]/60 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${isActive ? '' : card.accent}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{card.label}</p>
                      <p className="text-[11px] opacity-75 truncate">{card.sub}</p>
                    </div>
                  </motion.button>
                );
              })}
            </div>

            {/* Step 2: Essential Fields Only (3 clean inputs) */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    lesType === 'textbook'
                      ? 'e.g. Grade 11 Mathematics Textbook'
                      : lesType === 'video'
                      ? 'e.g. Quadratic Equations Explained'
                      : 'e.g. Term 1 Revision Notes'
                  }
                  value={lesTitle}
                  onChange={(e) => setLesTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2457A6] transition-colors"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Subject
                </label>
                <select
                  value={lesSubject}
                  onChange={(e) => setLesSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-[#2457A6]"
                >
                  {subjects.length === 0 ? (
                    <option value="">No subjects available yet</option>
                  ) : (
                    subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.phase})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Grade
                </label>
                <select
                  value={lesGrade}
                  onChange={(e) => setLesGrade(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-[#2457A6]"
                >
                  {GRADE_LEVELS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Step 3: Single Animated Content Zone */}
            <AnimatePresence mode="wait">
              {lesType === 'video' ? (
                <motion.div
                  key="video-zone"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="bg-[#F6F8FC] border border-slate-200 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#26334A]">Video Source</span>
                    <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setVideoInputMode('link');
                          setVideoUploadError(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          videoInputMode === 'link'
                            ? 'bg-[#2457A6] text-white'
                            : 'text-slate-600 hover:text-[#26334A]'
                        }`}
                      >
                        Paste Link
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVideoInputMode('upload');
                          setVideoUploadError(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          videoInputMode === 'upload'
                            ? 'bg-[#2457A6] text-white'
                            : 'text-slate-600 hover:text-[#26334A]'
                        }`}
                      >
                        Upload Video File
                      </button>
                    </div>
                  </div>

                  {videoInputMode === 'link' ? (
                    <input
                      type="url"
                      placeholder="Paste a YouTube or Facebook video link..."
                      value={lesVideoUrl}
                      onChange={(e) => setLesVideoUrl(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2457A6]"
                    />
                  ) : (
                    <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#2457A6]/30 bg-white px-5 py-7 text-center cursor-pointer hover:border-[#2457A6] hover:bg-[#EBF2FC]/30 transition-all">
                      {uploadingVideo ? (
                        <Loader2 className="w-7 h-7 text-[#2457A6] animate-spin" />
                      ) : (
                        <Video className="w-7 h-7 text-[#25A89A]" />
                      )}
                      <div>
                        <p className="text-sm font-semibold text-[#26334A]">
                          {uploadingVideo
                            ? 'Uploading video...'
                            : uploadedVideoName
                            ? uploadedVideoName
                            : 'Click to choose a video file'}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          MP4, WebM, MOV or OGG · up to 150 MB
                        </p>
                      </div>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/ogg"
                        disabled={uploadingVideo}
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setVideoUploadError(null);
                          setUploadingVideo(true);
                          try {
                            const data = await uploadAssetToBackend(file, 'video');
                            setLesVideoUrl(data.url);
                            setUploadedVideoName(data.fileName || file.name);
                          } catch (err) {
                            setVideoUploadError(
                              err instanceof Error ? err.message : 'Unable to upload video file.'
                            );
                          } finally {
                            setUploadingVideo(false);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                  )}

                  {videoUploadError && (
                    <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
                      {videoUploadError}
                    </p>
                  )}

                  {lesVideoUrl && formatVideoEmbed(resolveMediaAssetUrl(lesVideoUrl)).directVideoUrl && (
                    <div className="rounded-xl overflow-hidden bg-black aspect-video max-h-56">
                      <video
                        src={resolveMediaAssetUrl(lesVideoUrl)}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key={`file-zone-${lesType === 'textbook' ? 'textbook' : 'doc'}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-3"
                >
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingFile(true);
                    }}
                    onDragLeave={() => setIsDraggingFile(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingFile(false);
                      const dropped = e.dataTransfer.files?.[0];
                      if (dropped) void handleMaterialFile(dropped);
                    }}
                    className={`relative flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-all cursor-pointer ${
                      isDraggingFile
                        ? 'border-[#25A89A] bg-[#E8F7F5] scale-[1.01]'
                        : lesFileUrl
                        ? 'border-emerald-300 bg-emerald-50/40'
                        : lesType === 'textbook'
                        ? 'border-[#0F766E]/35 bg-[#ECFDF5]/40 hover:border-[#0F766E] hover:bg-[#ECFDF5]/70'
                        : 'border-[#2457A6]/30 bg-[#F6F8FC] hover:border-[#2457A6] hover:bg-[#EBF2FC]/40'
                    }`}
                  >
                    {uploadingMaterial ? (
                      <Loader2 className="w-8 h-8 text-[#2457A6] animate-spin" />
                    ) : lesFileUrl ? (
                      <CheckCircle2 className="w-8 h-8 text-emerald-600" />
                    ) : lesType === 'textbook' ? (
                      <BookMarked className="w-8 h-8 text-[#0F766E]" />
                    ) : (
                      <Upload className="w-8 h-8 text-[#2457A6]" />
                    )}

                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-[#26334A]">
                        {uploadingMaterial
                          ? lesType === 'textbook'
                            ? 'Uploading textbook...'
                            : 'Uploading file...'
                          : lesFileUrl
                          ? lesFileName || 'File attached and ready'
                          : lesType === 'textbook'
                          ? 'Drop your PDF textbook here, or click to browse'
                          : 'Drop a PDF or image here, or click to browse'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {lesFileUrl
                          ? `${uploadedFileSize ? `${uploadedFileSize} · ` : ''}Ready to publish`
                          : lesType === 'textbook'
                          ? 'PDF textbook files up to 150 MB'
                          : 'PDF, PNG, JPG, WebP or GIF · up to 150 MB (optional)'}
                      </p>
                    </div>

                    <input
                      type="file"
                      accept={
                        lesType === 'textbook'
                          ? 'application/pdf,.pdf'
                          : 'application/pdf,image/png,image/jpeg,image/webp,image/gif'
                      }
                      disabled={uploadingMaterial}
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleMaterialFile(file);
                        e.target.value = '';
                      }}
                    />
                  </label>

                  {/* File Preview / Clear / External Link Fallback */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setShowExternalLinkInput((p) => !p)}
                      className="inline-flex items-center gap-1.5 font-medium text-slate-500 hover:text-[#2457A6] transition-colors cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>{showExternalLinkInput ? 'Hide link option' : 'Paste a link instead'}</span>
                    </button>

                    {lesFileUrl && (
                      <div className="flex items-center gap-3">
                        <a
                          href={resolveMediaAssetUrl(lesFileUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-[#2457A6] hover:underline"
                        >
                          Preview
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setLesFileUrl('');
                            setLesFileName('');
                            setUploadedFileSize('');
                            setMaterialUploadError(null);
                          }}
                          className="font-medium text-red-600 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>

                  <AnimatePresence initial={false}>
                    {showExternalLinkInput && (
                      <motion.input
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        type="url"
                        placeholder="Paste document or PDF link (https://...)"
                        value={lesFileUrl}
                        onChange={(e) => setLesFileUrl(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2457A6]"
                      />
                    )}
                  </AnimatePresence>

                  <AnimatePresence initial={false}>
                    {materialUploadError && (
                      <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5 flex items-center gap-2"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{materialUploadError}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {lesFileUrl &&
                    /\.(png|jpg|jpeg|webp|gif)(\?|$)/i.test(`${lesFileUrl} ${lesFileName}`) && (
                      <img
                        src={resolveMediaAssetUrl(lesFileUrl)}
                        alt={lesFileName || 'Uploaded preview'}
                        className="max-h-40 rounded-xl border border-slate-200 object-contain bg-white"
                      />
                    )}

                  {/* Optional Memorandum Upload (Teachers & Admin) */}
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ClipboardList className="w-4 h-4 text-[#0F766E] shrink-0" />
                        <div>
                          <p className="text-xs font-semibold text-[#26334A]">
                            Memorandum / Marking Guideline (optional)
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Attach a memo PDF, image, or link so learners can check answers after practising.
                          </p>
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-200 text-[#0F766E] text-xs font-semibold hover:bg-emerald-50 cursor-pointer whitespace-nowrap">
                        {uploadingMemo ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{uploadingMemo ? 'Uploading...' : lesMemoUrl ? 'Replace Memo' : 'Upload Memo'}</span>
                        <input
                          type="file"
                          accept="application/pdf,image/png,image/jpeg,image/webp,image/gif"
                          disabled={uploadingMemo}
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleMemoFileUpload(f, 'form');
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>

                    {lesMemoUrl && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-emerald-200 px-3 py-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#0F766E] min-w-0">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{lesMemoFileName || 'Memorandum link attached'}</span>
                        </span>
                        <div className="flex items-center gap-3 shrink-0">
                          <a
                            href={resolveMediaAssetUrl(lesMemoUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-[#2457A6] hover:underline"
                          >
                            Preview
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setLesMemoUrl('');
                              setLesMemoFileName('');
                              setMemoUploadError(null);
                            }}
                            className="font-medium text-red-600 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => setShowMemoLinkInput((p) => !p)}
                        className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-[#0F766E] cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>{showMemoLinkInput ? 'Hide memo link field' : 'Paste a memo link instead'}</span>
                      </button>
                    </div>

                    {showMemoLinkInput && (
                      <input
                        type="url"
                        placeholder="Paste memorandum PDF or document URL (https://...)"
                        value={lesMemoUrl}
                        onChange={(e) => setLesMemoUrl(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs focus:outline-none focus:border-[#0F766E]"
                      />
                    )}

                    <textarea
                      rows={2}
                      placeholder="Optional written marking notes, quick answer key, or exam hints..."
                      value={lesMemoNotes}
                      onChange={(e) => setLesMemoNotes(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs focus:outline-none focus:border-[#0F766E]"
                    />

                    {memoUploadError && (
                      <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                        {memoUploadError}
                      </p>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Collapsible Optional Details */}
            <div className="border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowMoreDetails((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#2457A6] transition-colors cursor-pointer"
              >
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${
                    showMoreDetails ? 'rotate-180' : ''
                  }`}
                />
                <span>{showMoreDetails ? 'Hide extra details' : 'More details (optional)'}</span>
              </button>

              <AnimatePresence initial={false}>
                {showMoreDetails && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="pt-3 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <select
                          value={lesTerm}
                          onChange={(e) => setLesTerm(e.target.value)}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                        >
                          {['Term 1', 'Term 2', 'Term 3', 'Term 4'].map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        <select
                          value={lesType}
                          onChange={(e) => setLesType(e.target.value as MaterialType)}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                        >
                          <option value="textbook">Textbook PDF</option>
                          <option value="lesson">Study Notes</option>
                          <option value="pdf">PDF Document</option>
                          <option value="worksheet">Worksheet</option>
                          <option value="past_paper">Past Exam Paper</option>
                          <option value="revision_guide">Revision Guide</option>
                          <option value="slides">Slides</option>
                          <option value="word">Word Document</option>
                          <option value="video">Video Lesson</option>
                          <option value="image">Image</option>
                        </select>
                        <select
                          value={lesPriority}
                          onChange={(e) => setLesPriority(e.target.value as PriorityLevel)}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                        >
                          <option value="high">High Priority</option>
                          <option value="medium">Medium Priority</option>
                          <option value="normal">Normal Priority</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Topic (e.g. Algebra)"
                          value={lesTopic}
                          onChange={(e) => setLesTopic(e.target.value)}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        />
                      </div>

                      <input
                        type="text"
                        placeholder="Short summary for learners"
                        value={lesDesc}
                        onChange={(e) => setLesDesc(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                      />

                      <textarea
                        rows={3}
                        placeholder="Lesson notes or instructions..."
                        value={lesContent}
                        onChange={(e) => setLesContent(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Footer Actions */}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  resetLessonForm();
                  setShowAddLesson(false);
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="submit"
                disabled={savingLesson || uploadingVideo || uploadingMaterial}
                className="px-6 py-2.5 rounded-xl bg-[#2457A6] text-white text-sm font-semibold hover:bg-[#1D4687] disabled:opacity-60 cursor-pointer shadow-xs"
              >
                {savingLesson
                  ? 'Saving...'
                  : editingLesson
                  ? 'Save Changes'
                  : lesType === 'textbook'
                  ? 'Publish Textbook'
                  : 'Publish'}
              </motion.button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Selected Subject Snapshot (only when filtered to a specific subject) */}
      {currentSubject && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#25A89A]">
                {currentSubject.phase} Phase · {currentSubject.category}
                {currentSubject.isHomeLanguage ? ' (Home Language)' : ''}
                {findSubjectTeacher(currentSubject)
                  ? ` · Teacher: ${findSubjectTeacher(currentSubject)}`
                  : ''}
              </p>
              <h2 className="font-display text-lg font-bold text-[#26334A]">
                {currentSubject.name} ({currentSubject.code})
              </h2>
              {currentSubject.description && (
                <p className="text-xs text-slate-600 max-w-3xl">{currentSubject.description}</p>
              )}
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="grid grid-cols-3 gap-3 text-center bg-[#F6F8FC] rounded-xl px-4 py-2.5">
                <div>
                  <p className="font-display text-base font-bold text-[#2457A6] tabular-nums">
                    {filteredLessons.length}
                  </p>
                  <p className="text-[11px] text-slate-500">Materials</p>
                </div>
                <div>
                  <p className="font-display text-base font-bold text-[#25A89A] tabular-nums">
                    {subjectAssessments.length}
                  </p>
                  <p className="text-[11px] text-slate-500">Quizzes</p>
                </div>
                <div>
                  <p className="font-display text-base font-bold text-[#26334A] tabular-nums">
                    {subjectAvg !== null ? `${subjectAvg}%` : '—'}
                  </p>
                  <p className="text-[11px] text-slate-500">Avg Score</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectSubject(null)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                All Subjects
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="bg-[#F6F8FC] rounded-xl p-3.5 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#2457A6] flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" />
                <span>CAPS Grade Topics</span>
              </p>
              {subjectTopicsToDisplay.length === 0 ? (
                <p className="text-xs text-slate-500">Topics configured by teacher per term.</p>
              ) : (
                <div className="space-y-1.5 text-xs text-slate-700">
                  {subjectTopicsToDisplay.slice(0, 3).map(([gr, topics]) => (
                    <div key={gr}>
                      <span className="font-semibold text-[#26334A]">{gr}: </span>
                      <span>{topics.join(' · ')}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-[#F6F8FC] rounded-xl p-3.5 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#25A89A] flex items-center gap-1.5">
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Quizzes &amp; Revision</span>
              </p>
              {subjectAssessments.length === 0 ? (
                <p className="text-xs text-slate-500">No published quizzes yet.</p>
              ) : (
                <ul className="space-y-1 text-xs text-slate-700">
                  {subjectAssessments.slice(0, 3).map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{a.title}</span>
                      {onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate('assessments')}
                          className="text-[#2457A6] hover:underline shrink-0 cursor-pointer"
                        >
                          Open
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-[#F6F8FC] rounded-xl p-3.5 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D97706] flex items-center gap-1.5">
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Subject Activities</span>
              </p>
              {subjectEvents.length === 0 ? (
                <p className="text-xs text-slate-500">No upcoming scheduled deadlines.</p>
              ) : (
                <ul className="space-y-1 text-xs text-slate-700">
                  {subjectEvents.slice(0, 3).map((ev) => (
                    <li key={ev.id}>
                      <span className="font-semibold">{ev.startDate}: </span>
                      <span>{ev.title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Unified Filter Bar (Search, Subject, Format/Type, Grade, Term, Date, Sort) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#26334A]">
            <Filter className="w-3.5 h-3.5 text-[#2457A6]" />
            <span>Filter Lessons &amp; Study Library</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="tabular-nums">
              Showing {filteredLessons.length} of {lessons.length} item{lessons.length === 1 ? '' : 's'}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="font-semibold text-[#2457A6] hover:underline cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="relative lg:col-span-4">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search lessons, PDFs, videos, topics..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#2457A6]"
            />
          </div>

          <select
            value={selectedSubjectId ?? ''}
            onChange={(e) => onSelectSubject(e.target.value || null)}
            aria-label="Filter by subject"
            className="lg:col-span-3 rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            <option value="">All Subjects ({visibleSubjects.length})</option>
            {visibleSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by material format"
            className="lg:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            <option value="all">All Types</option>
            <option value="textbook">Textbooks</option>
            <option value="lesson">Lessons</option>
            <option value="pdf">PDF Documents</option>
            <option value="video">Videos</option>
            <option value="past_paper">Past Papers</option>
            <option value="worksheet">Worksheets</option>
            <option value="revision_guide">Revision Guides</option>
            <option value="slides">Slides</option>
            <option value="word">Word Docs</option>
            <option value="image">Images</option>
          </select>

          {lockedRole !== 'learner' && (
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              aria-label="Filter by grade"
              className="lg:col-span-3 rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="All">All Grades (R–12)</option>
              {GRADE_LEVELS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <select
            value={termFilter}
            onChange={(e) => setTermFilter(e.target.value)}
            aria-label="Filter by term"
            className="lg:col-span-3 rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            <option value="All">All Terms (1–4)</option>
            {['Term 1', 'Term 2', 'Term 3', 'Term 4'].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={dateFilter}
            onChange={(e) => {
              const v = e.target.value as 'all' | 'today' | '7d' | '30d' | 'custom';
              setDateFilter(v);
              if (v !== 'custom') setCustomDate('');
            }}
            aria-label="Filter by upload date"
            className="lg:col-span-3 rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            <option value="all">All Dates</option>
            <option value="today">Uploaded Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="custom">Specific Date...</option>
          </select>

          {dateFilter === 'custom' && (
            <input
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              aria-label="Specific upload date"
              className="lg:col-span-3 rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            />
          )}

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'priority' | 'oldest' | 'title')}
            aria-label="Sort lessons"
            className={`${dateFilter === 'custom' ? 'lg:col-span-3' : 'lg:col-span-6'} rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white`}
          >
            <option value="newest">Sort: Newest First</option>
            <option value="priority">Sort: Priority Order</option>
            <option value="oldest">Sort: Oldest First</option>
            <option value="title">Sort: Title A–Z</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOfflineOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                offlineOnly
                  ? 'border-[#25A89A] bg-[#E8F7F5] text-[#0F766E]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              <span className="tabular-nums">Saved Offline ({savedOfflineIds.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setDataSaver((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                dataSaver
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {dataSaver ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              <span>{dataSaver ? 'Data-Saver: On' : 'Data-Saver: Off'}</span>
            </button>
          </div>
          {offlineFeedback && (
            <span className="text-xs font-medium text-[#0F766E]">{offlineFeedback}</span>
          )}
        </div>
      </div>

      {/* Unified Lessons / PDFs / Videos Shopping-Style Product Grid */}
      {filteredLessons.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-medium text-[#26334A]">No lessons or materials match your filters.</p>
          <p className="text-xs text-slate-500 mt-1">
            Try resetting your subject, type, or date filter.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-5 lg:gap-6">
            {displayedLessons.map((lesson) => {
              const subj = subjects.find((s) => s.id === lesson.subjectId);
              const completed = isCompleted(lesson.id);
              const pMeta = priorityLabel[lesson.priority];
              const dateLabel = formatLessonDate(lesson);
              const hasVideo = lessonHasVideo(lesson);
              const hasPdf = lessonHasPdf(lesson);
              const allowEditDelete = canModifyLesson(lesson);
              const isTextbook = lesson.materialType === 'textbook';
              const formatText = hasVideo
                ? 'Video Lesson'
                : isTextbook
                ? 'Textbook PDF'
                : hasPdf
                ? 'PDF Document'
                : lesson.materialType.replace('_', ' ');

              return (
                <motion.article
                  key={lesson.id}
                  layout
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, ease: 'easeOut' }}
                  whileHover={{ y: -3 }}
                  className="bg-white border border-slate-200 rounded-xl sm:rounded-2xl overflow-hidden flex flex-col h-full transition-shadow duration-200 hover:shadow-md hover:border-slate-300 min-w-0"
                >
                  {/* Product Showcase Media: Direct Video Player, Image, or Document Cover Page */}
                  <LessonMediaShowcase
                    lesson={lesson}
                    subject={subj}
                    hasVideo={hasVideo}
                    hasPdf={hasPdf}
                    dataSaver={dataSaver}
                    onOpenLesson={setActiveLesson}
                  />

                  {/* Card Body */}
                  <div className="p-2.5 sm:p-4 flex-1 flex flex-col gap-1.5 sm:gap-2 min-w-0">
                    <div className="flex items-center justify-between gap-1.5 text-[10px] sm:text-[11px] text-slate-500">
                      <span className="font-semibold uppercase tracking-wider text-[#2457A6] truncate">
                        {subj?.name ?? 'Subject'} · {lesson.grade}
                      </span>
                      {dateLabel && (
                        <span className="hidden sm:inline tabular-nums text-slate-400 shrink-0">
                          {dateLabel}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveLesson(lesson)}
                      className="text-left font-display font-semibold text-xs sm:text-base text-[#26334A] leading-snug line-clamp-2 hover:text-[#2457A6] transition-colors cursor-pointer"
                    >
                      {lesson.title}
                    </button>

                    {(lesson.description || lesson.topic || lesson.moduleTitle) && (
                      <p className="text-[11px] sm:text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {lesson.description || lesson.topic || lesson.moduleTitle}
                      </p>
                    )}

                    <div className="mt-auto pt-1.5 sm:pt-2 flex items-center justify-between gap-1.5 text-[10px] sm:text-[11px] text-slate-500">
                      <span className="capitalize truncate font-medium text-[#26334A]">
                        {formatText}
                        {lesson.term ? ` · ${lesson.term}` : ''}
                        {(lesson.memoUrl || lesson.memoNotes) ? ' · Memo attached' : ''}
                      </span>
                      <span
                        className={`hidden sm:inline shrink-0 font-medium ${
                          lesson.priority === 'high'
                            ? 'text-red-700'
                            : lesson.priority === 'medium'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {pMeta.text.split(' · ')[0]}
                      </span>
                    </div>

                    {(lesson.fileName || lesson.teacherName) && (
                      <p className="hidden sm:block text-[11px] text-slate-400 truncate">
                        {lesson.teacherName ? `By ${lesson.teacherName}` : ''}
                        {lesson.teacherName && lesson.fileName ? ' · ' : ''}
                        {lesson.fileName ? lesson.fileName : ''}
                      </p>
                    )}
                  </div>

                  {/* Primary E-Commerce Action Bar */}
                  <div className="px-2.5 py-2 sm:px-4 sm:py-3 border-t border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveLesson(lesson)}
                      className="flex-1 sm:flex-none px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-lg sm:rounded-xl bg-[#2457A6] text-white text-[11px] sm:text-xs font-medium hover:bg-[#1D4687] whitespace-nowrap cursor-pointer text-center"
                    >
                      {hasVideo ? 'Notes & Details' : hasPdf ? 'Open Document' : 'Open Lesson'}
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void toggleSaveOffline(lesson)}
                        title={
                          savedOfflineIds.includes(lesson.id)
                            ? 'Saved for offline reading'
                            : 'Save for offline reading'
                        }
                        aria-label={
                          savedOfflineIds.includes(lesson.id)
                            ? `Remove ${lesson.title} from offline list`
                            : `Save ${lesson.title} offline`
                        }
                        className={`p-1.5 sm:p-2 rounded-lg sm:rounded-xl border transition-colors cursor-pointer ${
                          savedOfflineIds.includes(lesson.id)
                            ? 'border-[#25A89A] bg-[#E8F7F5] text-[#0F766E]'
                            : 'border-slate-200 bg-white text-slate-500 hover:border-[#2457A6] hover:text-[#2457A6]'
                        }`}
                      >
                        {savedOfflineIds.includes(lesson.id) ? (
                          <BookmarkCheck className="w-3.5 h-3.5" />
                        ) : (
                          <Bookmark className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {isParent ? (
                        <span
                          className={`inline-flex items-center justify-center sm:justify-start gap-1 text-[11px] sm:text-xs font-medium whitespace-nowrap ${
                            completed ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="hidden sm:inline">{completed ? 'Completed' : 'Pending'}</span>
                        </span>
                      ) : isLearner ? (
                        <button
                          type="button"
                          onClick={() => void onToggleLessonComplete(lesson, !completed)}
                          className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg sm:rounded-xl border text-[11px] sm:text-xs font-medium whitespace-nowrap cursor-pointer ${
                            completed
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="hidden sm:inline">{completed ? 'Done' : 'Mark Done'}</span>
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Educator / Admin Management Strip */}
                  {allowEditDelete && (
                    <div className="px-2.5 py-1.5 sm:px-4 sm:py-2 border-t border-slate-100 bg-white flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void onReorderLesson(lesson, 'up')}
                          aria-label="Move material up"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onReorderLesson(lesson, 'down')}
                          aria-label="Move material down"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditForm(lesson)}
                          aria-label={`Edit ${lesson.title}`}
                          className="inline-flex items-center gap-1 p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-[#2457A6] hover:border-[#2457A6] text-xs font-medium cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span className="hidden sm:inline">Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteLesson(lesson)}
                          aria-label={`Delete ${lesson.title}`}
                          className="inline-flex items-center gap-1 p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200 text-xs font-medium cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span className="hidden sm:inline">Delete</span>
                        </button>
                      </div>
                    </div>
                  )}
                </motion.article>
              );
            })}
          </div>

          {filteredLessons.length > pageSize && (
            <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-600 tabular-nums">
                {showAllLessons
                  ? `Showing all ${filteredLessons.length} items`
                  : `Page ${safePage} of ${totalPages} · ${lessonsPerColumn} per column`}
              </span>

              <div className="flex flex-wrap items-center gap-2">
                {!showAllLessons && (
                  <>
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-[#26334A] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-[#26334A] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setShowAllLessons((prev) => !prev)}
                  className="px-3 py-1.5 rounded-xl bg-[#EBF2FC] text-[#2457A6] text-xs font-semibold hover:bg-blue-100 cursor-pointer"
                >
                  {showAllLessons
                    ? `Show ${lessonsPerColumn} per column`
                    : `View all (${filteredLessons.length})`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteLesson && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-red-50 text-red-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base text-[#26334A]">
                  Are you sure you want to remove this lesson?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  You are about to permanently remove{' '}
                  <span className="font-semibold text-[#26334A]">
                    &ldquo;{confirmDeleteLesson.title}&rdquo;
                  </span>
                  . Learners and parents will no longer see it in the library.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingLesson}
                onClick={() => setConfirmDeleteLesson(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingLesson}
                onClick={async () => {
                  setDeletingLesson(true);
                  try {
                    await onDeleteLesson(confirmDeleteLesson.id);
                    if (activeLesson?.id === confirmDeleteLesson.id) {
                      setActiveLesson(null);
                    }
                    setConfirmDeleteLesson(null);
                  } finally {
                    setDeletingLesson(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deletingLesson ? 'Removing...' : 'Yes, Remove Lesson'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lesson Detail & Spacious Document / Memo Reader Modal */}
      {activeLesson && (() => {
        const resolvedActiveFileUrl = activeLesson.fileUrl ? resolveMediaAssetUrl(activeLesson.fileUrl) : '';
        const fileAsVideo = resolvedActiveFileUrl ? formatVideoEmbed(resolvedActiveFileUrl) : null;
        const hasDocFile = Boolean(
          resolvedActiveFileUrl &&
            !(fileAsVideo && (fileAsVideo.platform === 'youtube' || fileAsVideo.platform === 'facebook'))
        );
        const isImageFile =
          hasDocFile &&
          (activeLesson.materialType === 'image' ||
            /\.(png|jpg|jpeg|webp|gif)(\?|$)/i.test(`${resolvedActiveFileUrl} ${activeLesson.fileName || ''}`));
        const isPdfFile =
          hasDocFile &&
          (activeLesson.materialType === 'pdf' ||
            activeLesson.materialType === 'textbook' ||
            /\.pdf(\?|$)/i.test(`${resolvedActiveFileUrl} ${activeLesson.fileName || ''}`));

        const resolvedMemoUrl = activeLesson.memoUrl ? resolveMediaAssetUrl(activeLesson.memoUrl) : '';
        const isMemoImage =
          Boolean(resolvedMemoUrl) &&
          /\.(png|jpg|jpeg|webp|gif)(\?|$)/i.test(`${resolvedMemoUrl} ${activeLesson.memoFileName || ''}`);
        const isMemoPdf = Boolean(resolvedMemoUrl) && !isMemoImage;
        const hasMemo = Boolean(resolvedMemoUrl || activeLesson.memoNotes?.trim());
        const showMemoSection = isPastPaperLesson(activeLesson) || hasMemo || canManageContent;
        const learnerCanViewMemo = canManageContent || memoUnlocked;

        const meta = lessonMetaMap[activeLesson.id] ?? DEFAULT_LESSON_STUDY_META;
        const activePage = Math.max(1, meta.lastPage || 1);
        const modalWidthClass = isDocExpanded
          ? 'w-full sm:w-[97vw] max-w-[97vw] h-[96vh]'
          : isPdfFile || isMemoPdf || showMemoSection
          ? 'max-w-5xl w-full max-h-[95vh] sm:max-h-[92vh]'
          : 'max-w-2xl w-full max-h-[90vh]';

        return (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-1.5 sm:p-4">
          <div className={`bg-white rounded-xl sm:rounded-2xl overflow-hidden flex flex-col shadow-2xl ${modalWidthClass}`}>
            {/* Sticky Clean Modal Header */}
            <div className="px-3.5 sm:px-6 py-3 sm:py-4 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0 bg-white">
              <div className="min-w-0">
                <p className="text-xs text-[#0F766E] font-medium truncate">
                  {subjects.find((s) => s.id === activeLesson.subjectId)?.name} · {activeLesson.grade}
                  {activeLesson.moduleTitle || activeLesson.topic ? ` · ${activeLesson.moduleTitle || activeLesson.topic}` : ''}
                  {formatLessonDate(activeLesson) ? ` · ${formatLessonDate(activeLesson)}` : ''}
                </p>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#26334A] mt-0.5 leading-snug break-words">
                  {activeLesson.title}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {(isPdfFile || Boolean(resolvedMemoUrl)) && (
                  <button
                    type="button"
                    onClick={() => setIsDocExpanded((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-[#26334A] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    title={isDocExpanded ? 'Exit full width' : 'Expand reader'}
                  >
                    {isDocExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">{isDocExpanded ? 'Compact' : 'Expand'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveLesson(null)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Close</span>
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-3.5 sm:py-4 space-y-4">
              {activeLesson.description && (
                <p className="text-sm text-slate-600 leading-relaxed">{activeLesson.description}</p>
              )}

              {/* Quick Action Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {isLearner && (
                    <button
                      type="button"
                      onClick={() => toggleReadAloud(activeLesson)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                        isSpeaking
                          ? 'border-[#2457A6] bg-[#EBF2FC] text-[#2457A6]'
                          : 'border-slate-200 bg-white text-[#26334A] hover:bg-slate-50'
                      }`}
                    >
                      {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      <span>{isSpeaking ? 'Stop Audio' : 'Read Aloud'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void toggleSaveOffline(activeLesson)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      savedOfflineIds.includes(activeLesson.id)
                        ? 'border-[#25A89A] bg-[#E8F7F5] text-[#0F766E]'
                        : 'border-slate-200 bg-white text-[#26334A] hover:bg-slate-50'
                    }`}
                  >
                    {savedOfflineIds.includes(activeLesson.id) ? (
                      <BookmarkCheck className="w-3.5 h-3.5" />
                    ) : (
                      <Bookmark className="w-3.5 h-3.5" />
                    )}
                    <span>{savedOfflineIds.includes(activeLesson.id) ? 'Saved Offline' : 'Save Offline'}</span>
                  </button>

                  {onSendHelpRequest && isLearner && (
                    <button
                      type="button"
                      disabled={sendingHelp}
                      onClick={async () => {
                        setSendingHelp(true);
                        setHelpStatusMsg(null);
                        try {
                          await onSendHelpRequest({
                            topic: activeLesson.title,
                            subjectId: activeLesson.subjectId,
                            message: `I need help understanding "${activeLesson.title}" (${activeLesson.grade}).`,
                            linkTab: 'subjects',
                          });
                          setHelpStatusMsg('Educator notified! Your teacher will follow up soon.');
                        } catch {
                          setHelpStatusMsg('Could not reach educator right now. Please try again.');
                        } finally {
                          setSendingHelp(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs font-medium hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>{sendingHelp ? 'Sending...' : "I'm Stuck"}</span>
                    </button>
                  )}
                </div>

                {/* Teacher & Admin quick Add/Edit Memo action */}
                {canManageContent && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowInlineMemoEditor((prev) => !prev);
                      setDocViewTab('memo');
                      setModalMemoError(null);
                      setModalMemoSuccess(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D625B] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    <span>{hasMemo ? 'Edit Memo' : 'Add Memo'}</span>
                  </button>
                )}
              </div>

              {helpStatusMsg && (
                <p className="text-xs font-medium text-[#0F766E] bg-[#E8F7F5] border border-[#25A89A]/30 rounded-xl px-3 py-2">
                  {helpStatusMsg}
                </p>
              )}

              {modalMemoSuccess && (
                <p className="text-xs font-medium text-[#0F766E] bg-[#E8F7F5] border border-[#25A89A]/30 rounded-xl px-3 py-2 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{modalMemoSuccess}</span>
                </p>
              )}

              {/* Exam Paper Timer Bar (Learners only — hidden from teachers, parents & admin) */}
              {isPastPaperLesson(activeLesson) && isLearner && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-950">
                      <Timer className="w-4 h-4 text-amber-700" />
                      <span>Exam Timer</span>
                    </span>
                    <span className="font-mono text-base font-bold text-amber-950 tabular-nums">
                      {String(Math.floor(examSecondsLeft / 60)).padStart(2, '0')}:
                      {String(examSecondsLeft % 60).padStart(2, '0')}
                    </span>
                    <select
                      value={examMinutes}
                      onChange={(e) => {
                        const mins = Number(e.target.value);
                        setExamMinutes(mins);
                        setExamRunning(false);
                        setExamSecondsLeft(mins * 60);
                      }}
                      className="rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-xs text-amber-950"
                    >
                      <option value={30}>30 min</option>
                      <option value={45}>45 min</option>
                      <option value={60}>60 min</option>
                      <option value={90}>90 min</option>
                      <option value={120}>120 min</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setExamRunning((prev) => !prev)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-700 text-white text-xs font-semibold hover:bg-amber-800 cursor-pointer"
                    >
                      {examRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{examRunning ? 'Pause' : 'Start'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExamRunning(false);
                        setExamSecondsLeft(examMinutes * 60);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-white text-amber-900 text-xs font-medium hover:bg-amber-100 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  </div>

                  {hasMemo && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = !memoUnlocked;
                        setMemoUnlocked(next);
                        setDocViewTab(next ? 'memo' : 'paper');
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        memoUnlocked
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {memoUnlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      <span>{memoUnlocked ? 'Hide Memo' : 'Unlock Memo'}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Question Paper / Memorandum Tab Switcher */}
              {showMemoSection && (hasDocFile || hasMemo || canManageContent) && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2.5">
                  <div className="inline-flex items-center gap-1 p-1 bg-[#F6F8FC] rounded-xl">
                    <button
                      type="button"
                      onClick={() => setDocViewTab('paper')}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        docViewTab === 'paper'
                          ? 'bg-white text-[#2457A6] shadow-sm'
                          : 'text-slate-600 hover:text-[#26334A]'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Question Paper</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocViewTab('memo')}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        docViewTab === 'memo'
                          ? 'bg-white text-[#0F766E] shadow-sm'
                          : 'text-slate-600 hover:text-[#26334A]'
                      }`}
                    >
                      {!learnerCanViewMemo && hasMemo && isPastPaperLesson(activeLesson) ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <ClipboardList className="w-3.5 h-3.5" />
                      )}
                      <span>Memorandum</span>
                    </button>
                  </div>
                  <span className="text-xs text-slate-500">
                    {hasMemo
                      ? activeLesson.memoFileName || 'Memo available'
                      : 'No memo attached yet'}
                  </span>
                </div>
              )}

              {/* MEMORANDUM TAB VIEW */}
              {docViewTab === 'memo' && showMemoSection && (
                <div className="space-y-4">
                  {/* Inline Teacher/Admin Memo Editor */}
                  {canManageContent && (showInlineMemoEditor || !hasMemo) && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5 space-y-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display font-semibold text-sm text-[#26334A]">
                            {hasMemo ? 'Update Memorandum' : 'Attach Memorandum for this Question Paper'}
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Upload a PDF or image memo, paste a direct link, or add written marking guidelines.
                          </p>
                        </div>
                        {hasMemo && (
                          <button
                            type="button"
                            onClick={() => setShowInlineMemoEditor(false)}
                            className="text-xs font-medium text-slate-500 hover:text-[#26334A] cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-emerald-300 text-[#0F766E] text-xs font-semibold hover:bg-emerald-50 cursor-pointer whitespace-nowrap">
                          {uploadingModalMemo ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {uploadingModalMemo
                              ? 'Uploading memo...'
                              : modalMemoUrl
                              ? 'Replace Memo PDF / Image'
                              : 'Upload Memo PDF / Image'}
                          </span>
                          <input
                            type="file"
                            accept="application/pdf,image/png,image/jpeg,image/webp,image/gif"
                            disabled={uploadingModalMemo}
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleMemoFileUpload(f, 'modal');
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {modalMemoUrl && (
                          <span className="inline-flex items-center gap-2 text-xs text-[#0F766E] bg-white border border-emerald-200 rounded-lg px-3 py-1.5 min-w-0">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate max-w-[240px]">
                              {modalMemoFileName || 'Memo link ready'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setModalMemoUrl('');
                                setModalMemoFileName('');
                              }}
                              className="text-red-600 hover:underline font-medium cursor-pointer shrink-0"
                            >
                              Remove
                            </button>
                          </span>
                        )}
                      </div>

                      <input
                        type="url"
                        value={modalMemoUrl}
                        onChange={(e) => setModalMemoUrl(e.target.value)}
                        placeholder="Or paste memorandum URL (https://...)"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs focus:outline-none focus:border-[#0F766E]"
                      />

                      <textarea
                        rows={3}
                        value={modalMemoNotes}
                        onChange={(e) => setModalMemoNotes(e.target.value)}
                        placeholder="Written marking guideline notes, memo answers, or key mark allocations..."
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#0F766E]"
                      />

                      {modalMemoError && (
                        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                          {modalMemoError}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSaveModalMemo()}
                          disabled={savingModalMemo || uploadingModalMemo}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D625B] disabled:opacity-60 cursor-pointer"
                        >
                          {savingModalMemo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{savingModalMemo ? 'Saving...' : 'Save Memorandum'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Memo Content Display */}
                  {!hasMemo ? (
                    !canManageContent && (
                      <div className="rounded-xl border border-slate-200 bg-[#F6F8FC] p-8 text-center space-y-1.5">
                        <ClipboardList className="w-7 h-7 text-slate-400 mx-auto" />
                        <p className="text-sm font-semibold text-[#26334A]">
                          No memorandum uploaded yet
                        </p>
                        <p className="text-xs text-slate-500">
                          Your teacher or administrator can attach the marking memorandum here once available.
                        </p>
                      </div>
                    )
                  ) : !learnerCanViewMemo ? (
                    <div className="rounded-xl border border-slate-200 bg-[#F6F8FC] p-8 text-center space-y-3">
                      <Lock className="w-7 h-7 text-slate-400 mx-auto" />
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#26334A]">
                          Memorandum is locked for exam practice
                        </p>
                        <p className="text-xs text-slate-500">
                          Finish attempting the question paper first, then reveal the marking guideline to check your answers.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMemoUnlocked(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#0D625B] cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Unlock Memorandum</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {activeLesson.memoNotes?.trim() && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-1.5">
                          <p className="text-xs font-semibold text-[#0F766E]">
                            Marking Guideline / Memo Notes
                          </p>
                          <p className="text-sm text-[#26334A] whitespace-pre-line leading-relaxed">
                            {activeLesson.memoNotes}
                          </p>
                        </div>
                      )}

                      {resolvedMemoUrl && (
                        <DocumentViewer
                          url={resolvedMemoUrl}
                          fileName={activeLesson.memoFileName}
                          title={`${activeLesson.title} Memorandum`}
                          kind="memo"
                          isImage={isMemoImage}
                          isPdf={isMemoPdf}
                          expanded={isDocExpanded}
                          onToggleExpand={() => setIsDocExpanded((prev) => !prev)}
                        />
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* QUESTION PAPER / PRIMARY DOCUMENT TAB */}
              {docViewTab === 'paper' && (
                <div className="space-y-4">
                  {/* Spacious Custom Document Viewer First */}
                  {hasDocFile && (
                    <DocumentViewer
                      url={resolvedActiveFileUrl}
                      fileName={activeLesson.fileName}
                      title={activeLesson.title}
                      kind="paper"
                      isImage={isImageFile}
                      isPdf={isPdfFile}
                      page={activePage}
                      onPageChange={(pg) => {
                        setBookmarkPageInput(String(pg));
                        updateLessonMeta(activeLesson.id, (prev) =>
                          prev.lastPage === pg ? prev : { ...prev, lastPage: pg }
                        );
                      }}
                      bookmarkedPages={meta.pageBookmarks}
                      onBookmarkPage={(pg) => {
                        setBookmarkPageInput(String(pg));
                        updateLessonMeta(activeLesson.id, (prev) => ({
                          ...prev,
                          lastPage: pg,
                          pageBookmarks: prev.pageBookmarks.includes(pg)
                            ? prev.pageBookmarks.filter((b) => b !== pg)
                            : [...prev.pageBookmarks, pg].sort((a, b) => a - b),
                        }));
                      }}
                      expanded={isDocExpanded}
                      onToggleExpand={() => setIsDocExpanded((prev) => !prev)}
                    />
                  )}

                  {/* Interactive PDF Study Tools (cleanly laid out below the full-width PDF) */}
                  {isPdfFile && (
                    <div className="bg-[#F6F8FC] border border-slate-200 rounded-xl p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#26334A]">
                          Textbook &amp; PDF Study Tools · Resume at Page {activePage}
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            value={bookmarkPageInput}
                            onChange={(e) => setBookmarkPageInput(e.target.value)}
                            aria-label="Page number"
                            className="w-16 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const p = Math.max(1, Number(bookmarkPageInput) || 1);
                              updateLessonMeta(activeLesson.id, (prev) => ({
                                ...prev,
                                lastPage: p,
                                pageBookmarks: prev.pageBookmarks.includes(p)
                                  ? prev.pageBookmarks
                                  : [...prev.pageBookmarks, p].sort((a, b) => a - b),
                              }));
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687] cursor-pointer whitespace-nowrap"
                          >
                            Save &amp; Bookmark Page
                          </button>
                        </div>
                      </div>

                      {meta.pageBookmarks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs text-slate-500">Bookmarks:</span>
                          {meta.pageBookmarks.map((pg) => (
                            <span
                              key={pg}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-[#2457A6]"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setBookmarkPageInput(String(pg));
                                  updateLessonMeta(activeLesson.id, (prev) => ({
                                    ...prev,
                                    lastPage: pg,
                                  }));
                                }}
                                className="cursor-pointer tabular-nums hover:underline"
                              >
                                p.{pg}
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove bookmark page ${pg}`}
                                onClick={() =>
                                  updateLessonMeta(activeLesson.id, (prev) => ({
                                    ...prev,
                                    pageBookmarks: prev.pageBookmarks.filter((b) => b !== pg),
                                  }))
                                }
                                className="text-slate-400 hover:text-red-600 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={chapterLabelInput}
                              onChange={(e) => setChapterLabelInput(e.target.value)}
                              placeholder="Add chapter jump link (e.g. Q2 Genetics)"
                              className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                            />
                            <input
                              type="number"
                              min={1}
                              value={chapterPageInput}
                              onChange={(e) => setChapterPageInput(e.target.value)}
                              className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs tabular-nums"
                              placeholder="Pg"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const lbl = chapterLabelInput.trim();
                                const pg = Math.max(1, Number(chapterPageInput) || 1);
                                if (!lbl) return;
                                updateLessonMeta(activeLesson.id, (prev) => ({
                                  ...prev,
                                  chapters: [...prev.chapters, { label: lbl, page: pg }],
                                }));
                                setChapterLabelInput('');
                              }}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#26334A] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                            >
                              Add
                            </button>
                          </div>
                          {meta.chapters.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {meta.chapters.map((ch, i) => (
                                <button
                                  key={`${ch.label}-${i}`}
                                  type="button"
                                  onClick={() => {
                                    setBookmarkPageInput(String(ch.page));
                                    updateLessonMeta(activeLesson.id, (prev) => ({
                                      ...prev,
                                      lastPage: ch.page,
                                    }));
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#EBF2FC] px-2.5 py-1 text-xs font-medium text-[#2457A6] hover:bg-blue-100 cursor-pointer"
                                >
                                  <span>{ch.label}</span>
                                  <span className="tabular-nums opacity-75">p.{ch.page}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <textarea
                          rows={2}
                          value={meta.notes}
                          onChange={(e) =>
                            updateLessonMeta(activeLesson.id, (prev) => ({
                              ...prev,
                              notes: e.target.value,
                            }))
                          }
                          placeholder="Write your personal highlights, formulas, or revision notes for this document..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#26334A] focus:outline-none focus:border-[#2457A6]"
                        />
                      </div>
                    </div>
                  )}

                  {/* Lesson Notes / Content */}
                  {activeLesson.content && (
                    <div className="bg-[#F6F8FC] rounded-xl p-4 text-sm text-[#26334A] whitespace-pre-line leading-relaxed">
                      {activeLesson.content}
                    </div>
                  )}

                  {/* 3-Bullet Key Takeaways */}
                  <div className="bg-[#F6F8FC] border border-slate-200 rounded-xl p-4 space-y-2">
                    <p className="text-xs font-semibold text-[#2457A6]">Key Takeaways</p>
                    <ul className="space-y-1.5 text-xs text-[#26334A] list-disc pl-4">
                      {extractKeyTakeaways(activeLesson).map((point, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            {(() => {
              const resolvedVideoUrl = resolveMediaAssetUrl(activeLesson.videoUrl);
              const modalVideoCandidate =
                resolvedVideoUrl ||
                (() => {
                  const f = resolveMediaAssetUrl(activeLesson.fileUrl);
                  const e = formatVideoEmbed(f);
                  return e.platform === 'youtube' || e.platform === 'facebook' ? f : '';
                })();
              if (!modalVideoCandidate) return null;
              const modalEmbed = formatVideoEmbed(modalVideoCandidate);
              const meta = lessonMetaMap[activeLesson.id] ?? DEFAULT_LESSON_STUDY_META;
              return (
                <div className="space-y-3">
                  <div className="aspect-video rounded-xl overflow-hidden bg-slate-900">
                    {modalEmbed.directVideoUrl ? (
                      <video
                        ref={modalVideoRef}
                        src={modalEmbed.directVideoUrl}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-contain bg-black"
                      />
                    ) : modalEmbed.embedUrl ? (
                      <iframe
                        src={modalEmbed.embedUrl}
                        title={activeLesson.title}
                        className="w-full h-full border-0"
                        allowFullScreen
                      />
                    ) : (
                      <a
                        href={modalVideoCandidate}
                        target="_blank"
                        rel="noreferrer"
                        className="flex h-full items-center justify-center text-white text-sm underline"
                      >
                        Open Video Resource
                      </a>
                    )}
                  </div>

                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#26334A]">
                        Playback Speed & Key Formula Timestamps
                      </span>
                      <div className="flex items-center gap-1">
                        {[0.75, 1, 1.25, 1.5, 2].map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => setPlaybackSpeed(spd)}
                            className={`px-2 py-1 rounded-lg text-[11px] font-semibold tabular-nums cursor-pointer ${
                              playbackSpeed === spd
                                ? 'bg-[#2457A6] text-white'
                                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {spd}×
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="text"
                        value={videoTsInput}
                        onChange={(e) => setVideoTsInput(e.target.value)}
                        placeholder="mm:ss"
                        className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono tabular-nums"
                      />
                      <input
                        type="text"
                        value={videoTsLabel}
                        onChange={(e) => setVideoTsLabel(e.target.value)}
                        placeholder="Note (e.g. Quadratic formula step)"
                        className="flex-1 min-w-[160px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!videoTsInput.trim() || !videoTsLabel.trim()) return;
                          updateLessonMeta(activeLesson.id, (prev) => ({
                            ...prev,
                            videoTimestamps: [
                              ...prev.videoTimestamps,
                              { time: videoTsInput.trim(), label: videoTsLabel.trim() },
                            ],
                          }));
                          setVideoTsLabel('');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#25A89A] text-white text-[11px] font-semibold hover:bg-[#1E8E82] cursor-pointer"
                      >
                        Bookmark
                      </button>
                    </div>

                    {meta.videoTimestamps.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {meta.videoTimestamps.map((ts, idx) => (
                          <button
                            key={`${ts.time}-${idx}`}
                            type="button"
                            onClick={() => {
                              const parts = ts.time.split(':').map(Number);
                              const secs =
                                parts.length === 2 ? (parts[0] || 0) * 60 + (parts[1] || 0) : 0;
                              if (modalVideoRef.current && secs >= 0) {
                                modalVideoRef.current.currentTime = secs;
                                void modalVideoRef.current.play().catch(() => {});
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#26334A] hover:border-[#2457A6] cursor-pointer"
                          >
                            <span className="font-mono text-[#2457A6] tabular-nums">{ts.time}</span>
                            <span>{ts.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
            </div>

            {/* Sticky Clean Modal Footer */}
            <div className="px-5 sm:px-6 py-3.5 border-t border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0">
              <span className="text-xs text-slate-500 truncate">
                Teacher: {activeLesson.teacherName || 'Ithuteng Educator'}
              </span>
              {isLearner && (
                <button
                  type="button"
                  onClick={async () => {
                    await onToggleLessonComplete(activeLesson, true);
                    setActiveLesson(null);
                  }}
                  className="px-5 py-2 rounded-xl bg-[#25A89A] text-white text-sm font-medium hover:bg-[#1E8E82] cursor-pointer whitespace-nowrap"
                >
                  Mark Lesson Completed
                </button>
              )}
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}
