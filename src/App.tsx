/**
 * @file App.tsx
 * @description Root application shell and role-based router for Ithuteng Extra Lessons.
 * Manages PHP Session + CSRF authentication state, protected URL route synchronization,
 * workspace data hydration via `lmsApiService`, backend mutation handlers, and dispatches
 * rendering to the dedicated pages under `src/pages/` (LandingOverviewPage, LoginPortalPage,
 * AdminPortalPage, TeacherPortalPage, ParentPortalPage, and LearnerPortalPage).
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  bootstrapBackendAdmin,
  changeOwnPassword,
  clearMemoryTokens,
  fetchBackendAuthStatus,
  fetchCurrentProfile,
  hydrateSessionFromStatus,
  loginWithBackend,
  requestPasswordReset,
  restoreBackendSession,
  revokeBackendJwt,
  subscribeBackendSession,
  type BackendSessionInfo,
} from './lib/apiSession';
import { lmsApiService, type WorkspacePayload } from './services/lmsApiService';
import type {
  AiReport,
  Announcement,
  AnswerEntry,
  Assessment,
  AttendanceRecord,
  AuditLog,
  CalendarEvent,
  ChatRoom,
  CurriculumConfig,
  DirectoryMember,
  FeeRecord,
  GradeBundle,
  LeaderboardEntry,
  LearningGroup,
  Lesson,
  LessonProgress,
  MaintenanceConfig,
  ModerationConfig,
  NavTab,
  NotificationItem,
  ParentFeedback,
  StudyPlanItem,
  StudyToolsLibrary,
  Subject,
  SubjectStream,
  Submission,
  TermReportsConfig,
  TimetableSlot,
  UserProfile,
  UserRole,
} from './types/lms';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/PWAInstallControls';
import {
  AccountInactivePage,
  AdminPortalPage,
  ForcedPasscodeModal,
  LandingOverviewPage,
  LearnerPortalPage,
  LoginPortalPage,
  MaintenancePage,
  NotFoundPage,
  ParentPortalPage,
  TeacherPortalPage,
  WorkspaceLoadingPage,
  mergeById,
  type PortalWorkspaceActions,
  type PortalWorkspaceData,
} from './pages';

async function dispatchBrowserNotification(title: string, body: string, tag?: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
        });
        return;
      }
    }
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
    });
  } catch {
    // Ignore browser notification errors in restricted iframes
  }
}

const TAB_TO_PATH: Record<NavTab, string> = {
  dashboard: '/dashboard',
  subjects: '/subjects',
  study_tools: '/study-tools',
  assessments: '/assessments',
  reports: '/reports',
  timetable: '/timetable',
  curriculum: '/curriculum',
  ai_center: '/ai-center',
  analytics: '/analytics',
  calendar: '/calendar',
  announcements: '/announcements',
  chat: '/chat',
  people: '/people',
  fees: '/fees',
  community: '/community',
  help: '/help',
  maintenance: '/maintenance',
  settings: '/settings',
};

const PATH_TO_TAB: Record<string, NavTab> = {
  '/dashboard': 'dashboard',
  '/subjects': 'subjects',
  '/videos': 'subjects',
  '/study-tools': 'study_tools',
  '/study_tools': 'study_tools',
  '/assessments': 'assessments',
  '/reports': 'reports',
  '/report-cards': 'reports',
  '/timetable': 'timetable',
  '/curriculum': 'curriculum',
  '/admin': 'curriculum',
  '/streams': 'curriculum',
  '/ai-center': 'ai_center',
  '/ai_center': 'ai_center',
  '/analytics': 'analytics',
  '/calendar': 'calendar',
  '/announcements': 'announcements',
  '/chat': 'chat',
  '/people': 'people',
  '/groups': 'people',
  '/fees': 'fees',
  '/community': 'community',
  '/help': 'help',
  '/maintenance': 'maintenance',
  '/settings': 'settings',
};

const ROLE_ALLOWED_TABS: Record<UserRole, NavTab[]> = {
  admin: [
    'dashboard',
    'subjects',
    'study_tools',
    'assessments',
    'reports',
    'timetable',
    'curriculum',
    'ai_center',
    'analytics',
    'calendar',
    'announcements',
    'chat',
    'people',
    'fees',
    'community',
    'help',
    'maintenance',
    'settings',
  ],
  teacher: [
    'dashboard',
    'subjects',
    'study_tools',
    'assessments',
    'reports',
    'timetable',
    'ai_center',
    'analytics',
    'calendar',
    'announcements',
    'chat',
    'people',
    'community',
    'help',
    'settings',
  ],
  learner: [
    'dashboard',
    'subjects',
    'study_tools',
    'assessments',
    'reports',
    'timetable',
    'ai_center',
    'analytics',
    'calendar',
    'announcements',
    'chat',
    'fees',
    'community',
    'help',
    'settings',
  ],
  parent: [
    'dashboard',
    'subjects',
    'assessments',
    'reports',
    'timetable',
    'analytics',
    'calendar',
    'announcements',
    'chat',
    'fees',
    'community',
    'help',
    'settings',
  ],
};

function normalizePath(pathname: string): string {
  const clean = pathname.trim().toLowerCase().replace(/\/+$/, '');
  return clean || '/';
}

function resolveTabFromPath(pathname: string): NavTab | null {
  const norm = normalizePath(pathname);
  if (PATH_TO_TAB[norm]) return PATH_TO_TAB[norm];
  if (norm.startsWith('/admin')) return 'curriculum';
  if (norm.startsWith('/curriculum')) return 'curriculum';
  if (norm.startsWith('/people')) return 'people';
  if (norm.startsWith('/maintenance')) return 'settings';
  if (norm.startsWith('/settings')) return 'settings';
  return null;
}

function isNotFoundPath(pathname: string): boolean {
  const norm = normalizePath(pathname);
  if (norm === '/404') return true;
  if (norm === '/' || norm === '/login') return false;
  return resolveTabFromPath(norm) === null;
}

function LMSWorkspace() {
  const initialPathname =
    typeof window !== 'undefined' ? normalizePath(window.location.pathname) : '/';
  const initialIsNotFound = isNotFoundPath(initialPathname);
  const initialIsProtectedUrl =
    initialPathname !== '/' && initialPathname !== '/login' && !initialIsNotFound;

  const [backendSession, setBackendSession] = useState<BackendSessionInfo | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [signInLoading, setSignInLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authView, setAuthView] = useState<'landing' | 'login'>(
    initialPathname === '/login' || initialIsProtectedUrl ? 'login' : 'landing'
  );
  const [notFoundPath, setNotFoundPath] = useState<string | null>(
    initialIsNotFound ? initialPathname : null
  );
  const [preview404, setPreview404] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifInitializedRef = useRef<boolean>(false);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const activeTabRef = useRef<NavTab>('dashboard');
  activeTabRef.current = activeTab;
  const [routeAccessError, setRouteAccessError] = useState<string | null>(null);
  const pendingRequestedPathRef = useRef<string | null>(
    initialIsProtectedUrl ? initialPathname : null
  );
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);

  // Workspace Data state (fetched from Spring Boot + PostgreSQL REST backend)
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [gradeBundles, setGradeBundles] = useState<GradeBundle[]>([]);
  const [subjectStreams, setSubjectStreams] = useState<SubjectStream[]>([]);
  const [curriculumConfig, setCurriculumConfig] = useState<CurriculumConfig | null>(null);
  const [timetableSlots, setTimetableSlots] = useState<TimetableSlot[]>([]);
  const [directory, setDirectory] = useState<DirectoryMember[]>([]);
  const [groups, setGroups] = useState<LearningGroup[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [lessonProgress, setLessonProgress] = useState<LessonProgress[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [chatRooms, setChatRooms] = useState<ChatRoom[]>([]);
  const [moderationConfig, setModerationConfig] = useState<ModerationConfig | null>(null);
  const [maintenanceConfig, setMaintenanceConfig] = useState<MaintenanceConfig | null>(null);
  const [aiReports, setAiReports] = useState<AiReport[]>([]);
  const [studyPlan, setStudyPlan] = useState<StudyPlanItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [parentFeedback, setParentFeedback] = useState<ParentFeedback[]>([]);
  const [termReportsMeta, setTermReportsMeta] = useState<Record<string, { term: string; learnerUid: string; participationBadge: boolean; remark: string; updatedByUid?: string; updatedAt?: string }>>({});
  const [termReportsConfig, setTermReportsConfig] = useState<TermReportsConfig | null>(null);
  const [studyToolsLibrary, setStudyToolsLibrary] = useState<StudyToolsLibrary>({
    flashcards: [],
    workedExamples: [],
    glossary: [],
  });
  const [liveNotifToast, setLiveNotifToast] = useState<NotificationItem | null>(null);

  useEffect(() => {
    return subscribeBackendSession((session) => {
      setBackendSession(session);
      if (!session) {
        setProfile(null);
      }
    });
  }, []);

  const applyWorkspacePayload = useCallback((data: WorkspacePayload) => {
    if (data.profile) {
      setProfile(data.profile);
    }
    setSubjects(Array.isArray(data.subjects) ? data.subjects : []);
    setGradeBundles(Array.isArray(data.gradeBundles) ? data.gradeBundles : []);
    setSubjectStreams(Array.isArray(data.subjectStreams) ? data.subjectStreams : []);
    setCurriculumConfig(data.curriculumConfig ?? null);
    setModerationConfig(data.moderationConfig ?? null);
    if (data.maintenanceConfig !== undefined) {
      setMaintenanceConfig(data.maintenanceConfig ?? null);
    }
    setTimetableSlots(Array.isArray(data.timetableSlots) ? data.timetableSlots : []);
    setDirectory(Array.isArray(data.directory) ? data.directory : []);
    setGroups(Array.isArray(data.groups) ? data.groups : []);
    setLessons(Array.isArray(data.lessons) ? data.lessons : []);
    setLessonProgress(Array.isArray(data.lessonProgress) ? data.lessonProgress : []);
    setAssessments(Array.isArray(data.assessments) ? data.assessments : []);
    setSubmissions(Array.isArray(data.submissions) ? data.submissions : []);
    setAttendance(Array.isArray(data.attendance) ? data.attendance : []);
    setEvents(Array.isArray(data.events) ? data.events : []);
    setAnnouncements(Array.isArray(data.announcements) ? data.announcements : []);
    setFees(Array.isArray(data.fees) ? data.fees : []);
    setChatRooms(Array.isArray(data.chatRooms) ? data.chatRooms : []);
    setAiReports(Array.isArray(data.aiReports) ? data.aiReports : []);
    setStudyPlan(Array.isArray(data.studyPlan) ? data.studyPlan : []);
    setLeaderboard(Array.isArray(data.leaderboard) ? data.leaderboard : []);
    setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
    setParentFeedback(Array.isArray(data.parentFeedback) ? data.parentFeedback : []);
    setTermReportsMeta(data.termReportsMeta && typeof data.termReportsMeta === 'object' ? data.termReportsMeta : {});
    if (data.termReportsConfig !== undefined) {
      setTermReportsConfig(data.termReportsConfig ?? null);
    }
    if (data.studyToolsLibrary && typeof data.studyToolsLibrary === 'object') {
      setStudyToolsLibrary({
        flashcards: Array.isArray(data.studyToolsLibrary.flashcards) ? data.studyToolsLibrary.flashcards : [],
        workedExamples: Array.isArray(data.studyToolsLibrary.workedExamples) ? data.studyToolsLibrary.workedExamples : [],
        glossary: Array.isArray(data.studyToolsLibrary.glossary) ? data.studyToolsLibrary.glossary : [],
      });
    } else {
      setStudyToolsLibrary({ flashcards: [], workedExamples: [], glossary: [] });
    }

    const nextNotifs = Array.isArray(data.notifications) ? data.notifications : [];
    if (!notifInitializedRef.current) {
      nextNotifs.forEach((n) => seenNotifIdsRef.current.add(n.id));
      notifInitializedRef.current = true;
    } else {
      for (const n of nextNotifs) {
        if (!seenNotifIdsRef.current.has(n.id)) {
          seenNotifIdsRef.current.add(n.id);
          if (!n.read) {
            setLiveNotifToast(n);
            void dispatchBrowserNotification(n.title, n.body, n.id);
          }
        }
      }
    }
    setNotifications(nextNotifs);
  }, []);

  const refreshData = useCallback(async () => {
    const payload = await lmsApiService.fetchWorkspace();
    applyWorkspacePayload(payload);
  }, [applyWorkspacePayload]);

  // Restore active HttpOnly JWT session cookie and read public maintenance status on initial load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const statusResult = await fetchBackendAuthStatus().catch(() => null);
        if (cancelled) return;
        if (statusResult?.maintenanceConfig) {
          setMaintenanceConfig(statusResult.maintenanceConfig);
        }
        let restored: { session: BackendSessionInfo; profile?: UserProfile } | null = null;
        if (statusResult) {
          restored = hydrateSessionFromStatus(statusResult);
          if (!restored && statusResult.authenticated === undefined) {
            restored = await restoreBackendSession();
          }
        }
        if (cancelled || !restored) return;
        const resolvedProfile: UserProfile = restored.profile || {
          uid: restored.session.uid,
          email: restored.session.email,
          fullName: restored.session.fullName,
          role: restored.session.role,
          status: 'active',
        };
        setProfile(resolvedProfile);
        if (resolvedProfile.status === 'active') {
          await refreshData();
        }
      } catch {
        clearMemoryTokens();
        if (!cancelled) {
          setProfile(null);
        }
      } finally {
        if (!cancelled) {
          setAuthLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshData]);

  // Background workspace sync while signed in so new notifications & announcements surface automatically
  useEffect(() => {
    if (!profile || profile.status !== 'active' || !backendSession) {
      return;
    }
    const intervalId = window.setInterval(() => {
      void refreshData().catch(() => undefined);
    }, 30_000);
    return () => window.clearInterval(intervalId);
  }, [profile?.uid, profile?.status, backendSession, refreshData]);

  const navigateToTab = useCallback(
    (tab: NavTab, subjId?: string) => {
      setNotFoundPath(null);
      setPreview404(false);
      if (subjId) setSelectedSubjectId(subjId);
      if (profile && !ROLE_ALLOWED_TABS[profile.role].includes(tab)) {
        setRouteAccessError(
          `Access denied: your ${profile.role} account does not have permission to open "${tab}".`
        );
        setActiveTab('dashboard');
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', TAB_TO_PATH.dashboard);
        }
        return;
      }
      setRouteAccessError(null);
      setActiveTab(tab);
      if (typeof window !== 'undefined' && TAB_TO_PATH[tab]) {
        const targetPath = TAB_TO_PATH[tab];
        if (normalizePath(window.location.pathname) !== targetPath) {
          window.history.pushState({}, '', targetPath);
        }
      }
    },
    [profile]
  );

  // Enforce protected URL authorization and 404 handling on direct load, login, and back/forward
  useEffect(() => {
    const enforceCurrentRoute = () => {
      if (typeof window === 'undefined') return;
      const currentPath = normalizePath(window.location.pathname);

      if (!profile) {
        if (isNotFoundPath(currentPath)) {
          pendingRequestedPathRef.current = null;
          setNotFoundPath(currentPath);
          return;
        }
        setNotFoundPath(null);
        if (currentPath !== '/' && currentPath !== '/login') {
          pendingRequestedPathRef.current = currentPath;
          if (!authLoading) {
            setAuthView('login');
          }
        } else if (currentPath === '/login') {
          setAuthView('login');
        }
        return;
      }

      const targetPath = pendingRequestedPathRef.current || currentPath;
      pendingRequestedPathRef.current = null;

      if (isNotFoundPath(targetPath)) {
        setNotFoundPath(targetPath);
        return;
      }

      setNotFoundPath(null);

      if (targetPath === '/' || targetPath === '/login') {
        if (activeTabRef.current !== 'dashboard') {
          setActiveTab('dashboard');
        }
        setRouteAccessError(null);
        window.history.replaceState({}, '', TAB_TO_PATH.dashboard);
        return;
      }

      const requestedTab = resolveTabFromPath(targetPath);
      if (!requestedTab) {
        setNotFoundPath(targetPath);
        return;
      }

      if (!ROLE_ALLOWED_TABS[profile.role].includes(requestedTab)) {
        setRouteAccessError(
          `Access denied: your ${profile.role} account is not authorized to open "${targetPath}".`
        );
        if (activeTabRef.current !== 'dashboard') {
          setActiveTab('dashboard');
        }
        window.history.replaceState({}, '', TAB_TO_PATH.dashboard);
        return;
      }

      setRouteAccessError(null);
      if (activeTabRef.current !== requestedTab) {
        setActiveTab(requestedTab);
      }
      if (currentPath !== TAB_TO_PATH[requestedTab]) {
        window.history.replaceState({}, '', TAB_TO_PATH[requestedTab]);
      }
    };

    enforceCurrentRoute();
    window.addEventListener('popstate', enforceCurrentRoute);
    return () => window.removeEventListener('popstate', enforceCurrentRoute);
  }, [profile?.uid, profile?.role, authLoading]);

  const completeSessionSignIn = async (
    sessionInfo: BackendSessionInfo,
    initialProfile?: UserProfile
  ) => {
    setAuthLoading(true);
    try {
      const resolvedProfile: UserProfile = initialProfile ||
        (await fetchCurrentProfile()) || {
          uid: sessionInfo.uid,
          email: sessionInfo.email,
          fullName: sessionInfo.fullName,
          role: sessionInfo.role,
          status: 'active',
        };
      setProfile(resolvedProfile);
      if (resolvedProfile.status === 'active') {
        await refreshData();
      }
    } catch (err) {
      clearMemoryTokens();
      setProfile(null);
      throw err;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthError(null);
    setSignInLoading(true);
    try {
      const { session, profile: returnedProfile } = await loginWithBackend(email, password);
      await completeSessionSignIn(session, returnedProfile);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Email & password sign-in failed.');
    } finally {
      setSignInLoading(false);
    }
  };

  const handleCreateBootstrapAdmin = async (email: string, fullName: string, password: string) => {
    setAuthError(null);
    setSignInLoading(true);
    try {
      const { session, profile: returnedProfile } = await bootstrapBackendAdmin(
        email,
        fullName,
        password
      );
      await completeSessionSignIn(session, returnedProfile);
    } finally {
      setSignInLoading(false);
    }
  };

  const handleSendPasswordReset = async (email: string) => {
    await requestPasswordReset(email);
  };

  const handleSignOut = async () => {
    await revokeBackendJwt();
    notifInitializedRef.current = false;
    seenNotifIdsRef.current.clear();
    pendingRequestedPathRef.current = null;
    setProfile(null);
    setSubjects([]);
    setDirectory([]);
    setGroups([]);
    setLessons([]);
    setLessonProgress([]);
    setAssessments([]);
    setSubmissions([]);
    setAttendance([]);
    setEvents([]);
    setAnnouncements([]);
    setFees([]);
    setNotifications([]);
    setChatRooms([]);
    setAiReports([]);
    setStudyPlan([]);
    setLeaderboard([]);
    setAuditLogs([]);
    setParentFeedback([]);
    setTermReportsMeta({});
    setTermReportsConfig(null);
    setStudyToolsLibrary({ flashcards: [], workedExamples: [], glossary: [] });
    setRouteAccessError(null);
    setActiveTab('dashboard');
    setAuthView('landing');
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/');
    }
  };

  const logAudit = useCallback(
    async (action: string, target: string, details = '') => {
      if (!profile || (profile.role !== 'admin' && profile.role !== 'teacher')) return;
      try {
        const created = await lmsApiService.createAuditLog({
          actorUid: profile.uid,
          actorName: profile.fullName,
          action,
          target,
          details,
        });
        if (profile.role === 'admin') {
          setAuditLogs((prev) => [created, ...prev]);
        }
      } catch {
        // Non-blocking audit log error
      }
    },
    [profile]
  );

  const workspaceData: PortalWorkspaceData = useMemo(
    () => ({
      subjects,
      gradeBundles,
      subjectStreams,
      curriculumConfig,
      timetableSlots,
      directory,
      groups,
      lessons,
      lessonProgress,
      assessments,
      submissions,
      attendance,
      events,
      announcements,
      fees,
      notifications,
      chatRooms,
      moderationConfig,
      maintenanceConfig,
      aiReports,
      studyPlan,
      leaderboard,
      auditLogs,
      parentFeedback,
      termReportsMeta,
      termReportsConfig,
      studyToolsLibrary,
    }),
    [
      subjects,
      gradeBundles,
      subjectStreams,
      curriculumConfig,
      timetableSlots,
      directory,
      groups,
      lessons,
      lessonProgress,
      assessments,
      submissions,
      attendance,
      events,
      announcements,
      fees,
      notifications,
      chatRooms,
      moderationConfig,
      maintenanceConfig,
      aiReports,
      studyPlan,
      leaderboard,
      auditLogs,
      parentFeedback,
      termReportsMeta,
      termReportsConfig,
      studyToolsLibrary,
    ]
  );

  const workspaceActions: PortalWorkspaceActions | null = profile
    ? {
        onSelectTab: navigateToTab,
        onSelectSubject: setSelectedSubjectId,
        onSignOut: handleSignOut,
        onMarkNotificationRead: async (id) => {
          await lmsApiService.markNotificationRead(id);
          setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
        },
        onMarkAllNotificationsRead: async () => {
          const unread = notifications.filter((n) => !n.read);
          if (unread.length === 0) return;
          await lmsApiService.markAllNotificationsRead();
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
        },
        onDismissLiveToast: () => setLiveNotifToast(null),
        onDismissRouteError: () => setRouteAccessError(null),
        onChangeOwnPassword: async (newPassword, currentPassword) => {
          await changeOwnPassword(newPassword, currentPassword);
          setProfile({ ...profile, mustChangePasscode: false });
          await logAudit('Changed Account Password', profile.email);
        },
        onLogAudit: logAudit,

        onAddStudyTask: async (title, subjectId, dueDate, targetLearnerUid) => {
          const created = await lmsApiService.createStudyTask({
            learnerUid: targetLearnerUid || profile.uid,
            title,
            subjectId,
            dueDate,
            priority: 'normal',
            completed: false,
          });
          setStudyPlan((prev) => mergeById(prev, [created]));
        },
        onToggleStudyTask: async (item) => {
          const updated = await lmsApiService.updateStudyTask(item.id, {
            completed: !item.completed,
          });
          setStudyPlan((prev) =>
            prev.map((p) => (p.id === item.id ? { ...p, ...updated } : p))
          );
        },
        onDeleteStudyTask: async (id) => {
          await lmsApiService.deleteStudyTask(id);
          setStudyPlan((prev) => prev.filter((p) => p.id !== id));
        },
        onSubmitParentFeedback: async (childUid, childName, satisfaction, comment) => {
          const created = await lmsApiService.submitParentFeedback({
            parentUid: profile.uid,
            parentName: profile.fullName,
            childUid,
            childName,
            satisfaction,
            comment,
          });
          setParentFeedback((prev) => mergeById(prev, [created]));
        },

        onCreateLesson: async (payload) => {
          const created = await lmsApiService.createLesson(payload);
          setLessons((prev) => mergeById(prev, [created]));
          await logAudit('Uploaded Study Material', payload.title, payload.materialType);
        },
        onUpdateLesson: async (id, updates) => {
          const updated = await lmsApiService.updateLesson(id, updates);
          setLessons((prev) => prev.map((l) => (l.id === id ? { ...l, ...updated } : l)));
          await logAudit('Updated Study Material', updates.title || id, updates.materialType || '');
        },
        onReorderLesson: async (lesson, direction) => {
          const sameSubject = lessons
            .filter((l) => l.subjectId === lesson.subjectId)
            .sort((a, b) => a.orderIndex - b.orderIndex);
          const idx = sameSubject.findIndex((l) => l.id === lesson.id);
          const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (idx < 0 || swapIdx < 0 || swapIdx >= sameSubject.length) return;
          const neighbor = sameSubject[swapIdx];
          await Promise.all([
            lmsApiService.updateLesson(lesson.id, { orderIndex: neighbor.orderIndex }),
            lmsApiService.updateLesson(neighbor.id, { orderIndex: lesson.orderIndex }),
          ]);
          setLessons((prev) =>
            prev.map((l) =>
              l.id === lesson.id
                ? { ...l, orderIndex: neighbor.orderIndex }
                : l.id === neighbor.id
                ? { ...l, orderIndex: lesson.orderIndex }
                : l
            )
          );
        },
        onDeleteLesson: async (id) => {
          await lmsApiService.deleteLesson(id);
          setLessons((prev) => prev.filter((l) => l.id !== id));
          await logAudit('Deleted Study Material', id);
        },
        onToggleLessonComplete: async (lesson, completed) => {
          const progId = `${lesson.id}_${profile.uid}`.replace(/[^a-zA-Z0-9_-]/g, '');
          const saved = await lmsApiService.upsertLessonProgress({
            id: progId,
            lessonId: lesson.id,
            subjectId: lesson.subjectId,
            learnerUid: profile.uid,
            parentUids: profile.linkedParentUids ?? [],
            completed,
            progressPercent: completed ? 100 : 0,
          });
          setLessonProgress((prev) => mergeById(prev, [saved]));
        },

        onCreateTimetableSlot: async (slot) => {
          const created = await lmsApiService.createTimetableSlot({
            ...slot,
            createdByUid: profile.uid,
          });
          setTimetableSlots((prev) => mergeById(prev, [created]));
          await logAudit(
            'Added Timetable Slot',
            slot.subjectName || slot.subjectId,
            `${slot.grade} · ${slot.dayOfWeek} ${slot.startTime}`
          );
        },
        onUpdateTimetableSlot: async (id, updates) => {
          const updated = await lmsApiService.updateTimetableSlot(id, updates);
          setTimetableSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...updated } : s)));
          await logAudit('Updated Timetable Slot', updates.subjectName || id);
        },
        onDeleteTimetableSlot: async (id) => {
          await lmsApiService.deleteTimetableSlot(id);
          setTimetableSlots((prev) => prev.filter((s) => s.id !== id));
          await logAudit('Removed Timetable Slot', id);
        },

        onSaveSubject: async (subj, isNew) => {
          const saved = await lmsApiService.saveSubject(subj, isNew);
          setSubjects((prev) =>
            isNew ? mergeById(prev, [saved]) : prev.map((s) => (s.id === subj.id ? saved : s))
          );
          await logAudit(
            isNew ? 'Created CAPS Subject' : 'Updated CAPS Subject',
            subj.name,
            subj.code
          );
        },
        onDeleteSubject: async (id) => {
          await lmsApiService.deleteSubject(id);
          setSubjects((prev) => prev.filter((s) => s.id !== id));
          await logAudit('Deleted CAPS Subject', id);
        },
        onSaveGradeBundle: async (bundle) => {
          const saved = await lmsApiService.saveGradeBundle({
            ...bundle,
            updatedByUid: profile.uid,
          });
          setGradeBundles((prev) =>
            prev.some((b) => b.id === bundle.id)
              ? prev.map((b) => (b.id === bundle.id ? saved : b))
              : [...prev, saved]
          );
          await logAudit('Updated Grade Subject Bundle', bundle.grade);
        },
        onSaveStream: async (stream, isNew) => {
          const saved = await lmsApiService.saveSubjectStream(stream, isNew);
          setSubjectStreams((prev) =>
            isNew ? mergeById(prev, [saved]) : prev.map((s) => (s.id === stream.id ? saved : s))
          );
          await logAudit(
            isNew ? 'Created Academic Stream' : 'Updated Academic Stream',
            stream.name,
            stream.grade
          );
        },
        onDeleteStream: async (id) => {
          await lmsApiService.deleteSubjectStream(id);
          setSubjectStreams((prev) => prev.filter((s) => s.id !== id));
          await logAudit('Deleted Academic Stream', id);
        },
        onSaveCurriculumConfig: async (config) => {
          const saved = await lmsApiService.saveCurriculumConfig({
            ...config,
            updatedByUid: profile.uid,
          });
          setCurriculumConfig(saved);
          await logAudit('Updated CAPS Terms & Languages', config.activeTerm);
        },
        onUpdateMemberSubjects: async (memberId, updates) => {
          const updated = await lmsApiService.updateDirectoryMember(memberId, updates);
          setDirectory((prev) =>
            prev.map((m) => (m.id === memberId ? { ...m, ...updated } : m))
          );
          await logAudit(
            'Updated Learner Subject Combination',
            updated.fullName || memberId,
            updates.grade
          );
        },

        onCreateAssessment: async (payload) => {
          const created = await lmsApiService.createAssessment(payload);
          setAssessments((prev) => mergeById(prev, [created]));
          await logAudit('Created Assessment', payload.title, payload.status);
        },
        onUpdateAssessment: async (id, updates) => {
          const updated = await lmsApiService.updateAssessment(id, updates);
          setAssessments((prev) => prev.map((a) => (a.id === id ? { ...a, ...updated } : a)));
          await logAudit('Updated Assessment', updates.title || id, updates.status || 'edited');
        },
        onPublishAssessment: async (id) => {
          const updated = await lmsApiService.publishAssessment(id);
          setAssessments((prev) =>
            prev.map((a) => (a.id === id ? { ...a, ...updated, status: 'published' } : a))
          );
          await logAudit('Published Assessment', id);
        },
        onDeleteAssessment: async (id) => {
          const target = assessments.find((a) => a.id === id);
          await lmsApiService.deleteAssessment(id);
          setAssessments((prev) => prev.filter((a) => a.id !== id));
          setSubmissions((prev) => prev.filter((s) => s.assessmentId !== id));
          await logAudit('Deleted Assessment', target?.title || id, 'Deleted quiz and attached images.');
        },
        onAcknowledgeAssessment: async (id) => {
          const updated = await lmsApiService.acknowledgeAssessment(id);
          setAssessments((prev) => prev.map((a) => (a.id === id ? { ...a, ...updated } : a)));
          await logAudit('Acknowledged Teacher Quiz', updated.title || id);
        },
        onSubmitAttempt: async (
          assessment,
          answers: AnswerEntry[],
          autoScore,
          percentage,
          fullscreenExitCount = 0
        ) => {
          const existingSub = submissions.find(
            (s) => s.assessmentId === assessment.id && s.learnerUid === profile.uid
          );
          const deterministicId = `sub-${assessment.id}-${profile.uid}`
            .replace(/[^a-zA-Z0-9_-]/g, '')
            .slice(0, 120);
          const subId = existingSub?.id || deterministicId;
          const status: Submission['status'] = 'submitted';
          const clampedAuto = Math.max(0, Math.min(assessment.totalMarks, autoScore));
          const clampedPct =
            assessment.totalMarks > 0
              ? Math.round((clampedAuto / assessment.totalMarks) * 100)
              : Math.max(0, Math.min(100, percentage));

          const saved = await lmsApiService.submitAttempt({
            id: subId,
            assessmentId: assessment.id,
            assessmentTitle: assessment.title,
            subjectId: assessment.subjectId,
            learnerUid: profile.uid,
            learnerName: profile.fullName,
            parentUids: profile.linkedParentUids ?? [],
            answers,
            autoScore: clampedAuto,
            finalScore: undefined,
            totalMarks: assessment.totalMarks,
            percentage: clampedPct,
            fullscreenExitCount,
            integrityFlagged: fullscreenExitCount > 0,
            status,
            teacherFeedback: '',
            gradedByUid: '',
          });
          setSubmissions((prev) => mergeById(prev, [saved]));
        },
        onMarkSubmission: async (submission, finalScore, feedback) => {
          if (
            Number.isNaN(finalScore) ||
            finalScore < 0 ||
            finalScore > submission.totalMarks
          ) {
            throw new Error(
              `Final score (${finalScore}) must be between 0 and ${submission.totalMarks}.`
            );
          }
          const result = await lmsApiService.markSubmission(
            submission.id,
            finalScore,
            feedback
          );
          setSubmissions((prev) =>
            prev.map((s) => (s.id === submission.id ? result.submission : s))
          );
          if (result.leaderboardEntry) {
            setLeaderboard((prev) => mergeById(prev, [result.leaderboardEntry!]));
          }
        },
        onUpdateSubmissionBadges: async (submissionId, badges) => {
          const updated = await lmsApiService.updateSubmissionBadges(submissionId, badges);
          setSubmissions((prev) => prev.map((s) => (s.id === submissionId ? { ...s, ...updated } : s)));
          setDirectory((prev) =>
            prev.map((m) =>
              m.id === updated.learnerUid
                ? { ...m, badges: Array.from(new Set([...(m.badges || []), ...badges])) }
                : m
            )
          );
          await logAudit('Updated Test Badges', updated.learnerName, badges.join(', '));
        },
        onSaveTermReportMeta: async (payload) => {
          const saved = await lmsApiService.saveTermReportMeta(payload);
          const key = `${saved.term}::${saved.learnerUid}`;
          setTermReportsMeta((prev) => ({ ...prev, [key]: saved }));
          if (saved.participationBadge) {
            setDirectory((prev) =>
              prev.map((m) =>
                m.id === saved.learnerUid
                  ? { ...m, badges: Array.from(new Set([...(m.badges || []), 'Class Participation'])) }
                  : m
              )
            );
          }
          await logAudit('Updated Term Report', payload.learnerUid, `${payload.term}${payload.participationBadge ? ' · Participation Badge' : ''}`);
        },
        onSaveTermReportVisibility: async (term, enabled) => {
          const saved = await lmsApiService.saveTermReportVisibility(term, enabled);
          setTermReportsConfig(saved);
          await logAudit(
            enabled ? 'Turned On Term Report Cards' : 'Turned Off Term Report Cards',
            term,
            enabled ? 'Visible to learners, parents & teachers' : 'Hidden from learners; visible to parents & teachers'
          );
        },
        onAddStudyToolItem: async (kind, item) => {
          const saved = await lmsApiService.addStudyToolItem(kind, item);
          setStudyToolsLibrary((prev) => ({
            ...prev,
            [kind]: [saved as never, ...(prev[kind] ?? [])],
          }));
          await logAudit('Added Study Tool Item', kind, String((item as { title?: string; term?: string; prompt?: string }).title || (item as { term?: string }).term || (item as { prompt?: string }).prompt || kind));
        },
        onDeleteStudyToolItem: async (kind, id) => {
          await lmsApiService.deleteStudyToolItem(kind, id);
          setStudyToolsLibrary((prev) => ({
            ...prev,
            [kind]: (prev[kind] ?? []).filter((x) => x.id !== id),
          }));
          await logAudit('Deleted Study Tool Item', kind, id);
        },
        onSendHelpRequest: async (payload) => {
          await lmsApiService.sendHelpRequest(payload);
          await logAudit('Sent Help Request', payload.topic, payload.message.slice(0, 120));
        },

        onSaveAiReport: async (report) => {
          const created = await lmsApiService.saveAiReport(report);
          setAiReports((prev) => mergeById(prev, [created]));
          await logAudit('Generated AI Report', report.targetName, report.statusLabel);
        },
        onApproveAiReport: async (reportId, approved) => {
          const updated = await lmsApiService.approveAiReport(reportId, approved);
          setAiReports((prev) =>
            prev.map((r) => (r.id === reportId ? { ...r, ...updated } : r))
          );
          await logAudit(
            approved ? 'Approved Parent AI Report' : 'Revoked Parent AI Report',
            reportId
          );
        },
        onUpdateModerationConfig: async (partial) => {
          const next: ModerationConfig = {
            allowAiAnalysis: moderationConfig?.allowAiAnalysis ?? true,
            enableTeacherAiReports: moderationConfig?.enableTeacherAiReports ?? true,
            enableLearnerAiInsights: moderationConfig?.enableLearnerAiInsights ?? true,
            enableParentAiReports: moderationConfig?.enableParentAiReports ?? true,
            requireAdminApprovalForParentAi:
              moderationConfig?.requireAdminApprovalForParentAi ?? true,
            enableAiChatModeration: moderationConfig?.enableAiChatModeration ?? true,
            enableLeaderboards: moderationConfig?.enableLeaderboards ?? true,
            allowLearnerChatImages: moderationConfig?.allowLearnerChatImages ?? false,
            blockedWords: moderationConfig?.blockedWords ?? ['stupid', 'idiot', 'cheat'],
            ...partial,
            updatedByUid: profile.uid,
          };
          const saved = await lmsApiService.saveModerationConfig(next);
          setModerationConfig(saved);
          await logAudit('Updated AI/Moderation Settings', 'global');
        },
        onSaveMaintenanceConfig: async (nextConfig) => {
          const saved = await lmsApiService.saveMaintenanceConfig({
            ...nextConfig,
            updatedByUid: profile.uid,
          });
          setMaintenanceConfig(saved);
          await logAudit(
            saved.enabled ? 'Enabled Maintenance Mode' : 'Disabled Maintenance Mode',
            saved.title || 'Portal Maintenance'
          );
        },
        onPreview404: () => {
          setPreview404(true);
        },

        onCreateEvent: async (payload) => {
          const created = await lmsApiService.createCalendarEvent(payload);
          setEvents((prev) => mergeById(prev, [created]));
          await logAudit('Scheduled Calendar Event', payload.title, payload.startDate);
        },
        onDeleteEvent: async (id) => {
          await lmsApiService.deleteCalendarEvent(id);
          setEvents((prev) => prev.filter((e) => e.id !== id));
        },
        onCreateAnnouncement: async (payload) => {
          const created = await lmsApiService.createAnnouncement(payload);
          setAnnouncements((prev) => mergeById(prev, [created]));
          await logAudit('Published Announcement', payload.title, payload.category);
        },
        onDeleteAnnouncement: async (id) => {
          await lmsApiService.deleteAnnouncement(id);
          setAnnouncements((prev) => prev.filter((a) => a.id !== id));
        },

        onCreateChatRoom: async (payload) => {
          const created = await lmsApiService.createChatRoom(payload);
          setChatRooms((prev) => mergeById(prev, [created]));
          await logAudit('Created Chat Channel', payload.name, payload.type);
        },
        onToggleChatRoomLock: async (room) => {
          const updated = await lmsApiService.updateChatRoom(room.id, {
            isLocked: !room.isLocked,
          });
          setChatRooms((prev) =>
            prev.map((r) => (r.id === room.id ? { ...r, ...updated } : r))
          );
          await logAudit(
            room.isLocked ? 'Unlocked Chat Channel' : 'Locked Chat Channel',
            room.name
          );
        },
        onUpdateChatRoomMembers: async (roomId, participantUids) => {
          const updated = await lmsApiService.updateChatRoom(roomId, { participantUids });
          setChatRooms((prev) =>
            prev.map((r) => (r.id === roomId ? { ...r, ...updated } : r))
          );
          await logAudit(
            'Updated Chat Channel Members',
            roomId,
            `${participantUids.length} members`
          );
        },
        onDeleteChatRoom: async (roomId) => {
          const existing = chatRooms.find((r) => r.id === roomId);
          await lmsApiService.deleteChatRoom(roomId);
          setChatRooms((prev) => prev.filter((r) => r.id !== roomId));
          await logAudit('Deleted Chat Channel', existing?.name || roomId);
        },

        onCreateDirectoryMember: async (payload, initialPassword) => {
          const created = await lmsApiService.createDirectoryMember(payload, initialPassword);
          setDirectory((prev) => mergeById(prev, [created]));
          await refreshData().catch(() => undefined);
          await logAudit(
            'Created Account',
            payload.fullName,
            `${payload.role} · ${payload.username}`
          );
        },
        onProvisionUserPassword: async (memberId, memberEmail, password) => {
          await lmsApiService.provisionUserPassword(memberId, memberEmail, password);
          setDirectory((prev) =>
            prev.map((d) =>
              d.id === memberId
                ? { ...d, email: memberEmail.trim().toLowerCase(), mustChangePasscode: false }
                : d
            )
          );
          await logAudit('Created User Login Password', memberEmail, memberEmail);
        },
        onAdminChangeUserPassword: async (
          memberId,
          memberEmail,
          currentPassword,
          newPassword
        ) => {
          await lmsApiService.adminChangeUserPassword(
            memberId,
            memberEmail,
            currentPassword,
            newPassword
          );
          await logAudit('Changed User Login Password', memberEmail, memberEmail);
        },
        onSendUserPasswordReset: async (memberEmail) => {
          await requestPasswordReset(memberEmail);
          await logAudit('Sent Password Reset Email', memberEmail);
        },
        onBulkImportLearners: async (rows) => {
          const res = await lmsApiService.bulkImportLearners(rows);
          await refreshData();
          await logAudit('Bulk CSV Imported Learners', `${res.importedCount} learners`);
          return res.importedCount;
        },
        onUpdateDirectoryMember: async (id, partial) => {
          const updated = await lmsApiService.updateDirectoryMember(id, partial);
          setDirectory((prev) => prev.map((d) => (d.id === id ? { ...d, ...updated } : d)));
          await refreshData().catch(() => undefined);
          await logAudit('Updated Account', updated.fullName || id, partial.status || 'edited');
        },
        onDeleteDirectoryMember: async (id) => {
          const existingMember = directory.find((d) => d.id === id);
          await lmsApiService.deleteDirectoryMember(id);
          setDirectory((prev) => prev.filter((d) => d.id !== id));
          await logAudit('Deleted Account', existingMember?.fullName || id);
        },
        onCreateGroup: async (payload) => {
          const created = await lmsApiService.createGroup(payload);
          setGroups((prev) => mergeById(prev, [created]));
          await logAudit('Created Study Group', payload.name, payload.grade);
        },
        onUpdateGroup: async (id, partial) => {
          const updated = await lmsApiService.updateGroup(id, partial);
          setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, ...updated } : g)));
          await logAudit('Updated Study Group', id);
        },
        onDeleteGroup: async (id) => {
          await lmsApiService.deleteGroup(id);
          setGroups((prev) => prev.filter((g) => g.id !== id));
          await logAudit('Deleted Study Group', id);
        },
        onRecordAttendance: async (records) => {
          const createdRecords = await lmsApiService.recordAttendance(records);
          setAttendance((prev) => mergeById(prev, createdRecords));
          await logAudit('Recorded Attendance', `${createdRecords.length} learners`);
        },

        onCreateFee: async (payload) => {
          const created = await lmsApiService.createFee(payload);
          setFees((prev) => mergeById(prev, [created]));
          await logAudit('Created Fee Record', payload.learnerName, `R${payload.amountZar}`);
        },
        onUpdateFeeStatus: async (fee, status) => {
          const message =
            status === 'paid'
              ? 'Thank you! This tuition balance has been settled.'
              : fee.message || `Fee Reminder: Outstanding balance R${fee.amountZar}`;
          const updated = await lmsApiService.updateFeeStatus(fee.id, status, message);
          setFees((prev) => prev.map((f) => (f.id === fee.id ? { ...f, ...updated } : f)));
          await logAudit('Updated Fee Status', fee.learnerName, status);
        },
        onDeleteFee: async (id) => {
          await lmsApiService.deleteFee(id);
          setFees((prev) => prev.filter((f) => f.id !== id));
          await logAudit('Deleted Fee Record', id);
        },
      }
    : null;

  if (authLoading) {
    return <WorkspaceLoadingPage />;
  }

  if (preview404) {
    return (
      <NotFoundPage
        requestedPath="/404-preview"
        isAuthenticated={Boolean(backendSession && profile)}
        previewMode
        onExitPreview={() => setPreview404(false)}
        onGoHome={() => {
          setPreview404(false);
          navigateToTab('dashboard');
        }}
        onNavigateTab={(tab) => {
          setPreview404(false);
          navigateToTab(tab);
        }}
      />
    );
  }

  const maintenanceActive = Boolean(maintenanceConfig?.enabled);
  const maintenanceTargetPages =
    maintenanceConfig?.targetPages && maintenanceConfig.targetPages.length > 0
      ? maintenanceConfig.targetPages
      : ['all'];
  const isWholePortalMaintenance =
    maintenanceActive && maintenanceTargetPages.includes('all');
  const isCurrentTabInMaintenance =
    maintenanceActive &&
    !maintenanceTargetPages.includes('all') &&
    Boolean(profile) &&
    maintenanceTargetPages.includes(activeTab);
  const canAdminBypass =
    profile?.role === 'admin' && (maintenanceConfig?.allowAdminBypass ?? true);

  const shouldShowMaintenance =
    !canAdminBypass &&
    ((isWholePortalMaintenance && !(!profile && authView === 'login')) ||
      isCurrentTabInMaintenance);

  if (shouldShowMaintenance) {
    const affectedLabel = isCurrentTabInMaintenance
      ? ({
          dashboard: 'Dashboard',
          subjects: 'Lessons & Library',
          assessments: 'Quizzes & Tests',
          timetable: 'Timetable',
          ai_center: 'AI Hub',
          analytics: 'Analytics',
          calendar: 'Calendar',
          announcements: 'Announcements',
          chat: 'Messages',
          people: 'People & Groups',
          fees: 'Fees & Reminders',
          community: 'Lawley 2 Gallery',
          help: 'Help Centre',
        } as Record<string, string>)[activeTab] || 'This page'
      : undefined;

    const canGoToDashboard =
      isCurrentTabInMaintenance &&
      activeTab !== 'dashboard' &&
      !maintenanceTargetPages.includes('dashboard');

    return (
      <MaintenancePage
        config={maintenanceConfig!}
        affectedPageLabel={affectedLabel}
        onBackToDashboard={canGoToDashboard ? () => navigateToTab('dashboard') : undefined}
        isAdminSignedIn={profile?.role === 'admin'}
        onRefreshStatus={async () => {
          const status = await fetchBackendAuthStatus().catch(() => null);
          if (status?.maintenanceConfig) {
            setMaintenanceConfig(status.maintenanceConfig);
          }
          if (profile) {
            await refreshData().catch(() => undefined);
          }
        }}
        onAdminSignIn={() => {
          setAuthError(null);
          setAuthView('login');
          if (typeof window !== 'undefined') {
            window.history.pushState({}, '', '/login');
          }
        }}
        onSignOut={profile ? handleSignOut : undefined}
      />
    );
  }

  if (notFoundPath) {
    return (
      <NotFoundPage
        requestedPath={notFoundPath}
        isAuthenticated={Boolean(backendSession && profile)}
        onGoHome={() => {
          setNotFoundPath(null);
          if (backendSession && profile) {
            navigateToTab('dashboard');
          } else {
            setAuthError(null);
            setAuthView('landing');
            if (typeof window !== 'undefined') {
              window.history.pushState({}, '', '/');
            }
          }
        }}
        onGoToLogin={() => {
          setNotFoundPath(null);
          setAuthError(null);
          setAuthView('login');
          if (typeof window !== 'undefined') {
            window.history.pushState({}, '', '/login');
          }
        }}
        onNavigateTab={(tab) => {
          setNotFoundPath(null);
          if (backendSession && profile) {
            navigateToTab(tab);
          } else {
            pendingRequestedPathRef.current = TAB_TO_PATH[tab];
            setAuthError(null);
            setAuthView('login');
            if (typeof window !== 'undefined') {
              window.history.pushState({}, '', '/login');
            }
          }
        }}
      />
    );
  }

  if (!backendSession || !profile) {
    if (authView === 'landing' && !authError) {
      return (
        <LandingOverviewPage
          onGoToLogin={() => {
            setAuthError(null);
            setAuthView('login');
            if (typeof window !== 'undefined') {
              window.history.pushState({}, '', '/login');
            }
          }}
        />
      );
    }

    return (
      <LoginPortalPage
        onEmailSignIn={handleEmailSignIn}
        onSendPasswordReset={handleSendPasswordReset}
        onCreateBootstrapAdmin={handleCreateBootstrapAdmin}
        loading={signInLoading}
        error={authError}
        onBackToOverview={() => {
          setAuthError(null);
          setAuthView('landing');
          if (typeof window !== 'undefined') {
            window.history.pushState({}, '', '/');
          }
        }}
      />
    );
  }

  if (profile.status !== 'active') {
    return <AccountInactivePage profile={profile} onSignOut={handleSignOut} />;
  }

  const portalProps = {
    profile,
    activeTab,
    selectedSubjectId,
    liveNotifToast,
    routeAccessError,
    data: workspaceData,
    actions: workspaceActions!,
  };

  return (
    <>
      {profile.mustChangePasscode && (
        <ForcedPasscodeModal
          onSavePasscode={async (newPasscode) => {
            await changeOwnPassword(newPasscode);
            setProfile({ ...profile, mustChangePasscode: false });
          }}
        />
      )}

      {profile.role === 'admin' && <AdminPortalPage {...portalProps} />}
      {profile.role === 'teacher' && <TeacherPortalPage {...portalProps} />}
      {profile.role === 'parent' && <ParentPortalPage {...portalProps} />}
      {profile.role === 'learner' && <LearnerPortalPage {...portalProps} />}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LMSWorkspace />
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
