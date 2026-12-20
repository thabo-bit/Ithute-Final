/**
 * @file PortalWorkspaceProps.ts
 * @description Shared TypeScript contracts defining workspace state, backend action callbacks,
 * and props passed into the dedicated Admin, Teacher, Parent, and Learner portal and dashboard pages.
 */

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
  TermReportsMetaMap,
  TimetableSlot,
  UserProfile,
} from '../../types/lms';

/**
 * Props expected by individual role dashboard pages (AdminDashboardPage, TeacherDashboardPage,
 * ParentDashboardPage, LearnerDashboardPage).
 */
export interface RoleDashboardProps {
  profile: UserProfile;
  subjects: Subject[];
  subjectStreams?: SubjectStream[];
  directory: DirectoryMember[];
  groups: LearningGroup[];
  lessons: Lesson[];
  lessonProgress: LessonProgress[];
  assessments: Assessment[];
  submissions: Submission[];
  attendance: AttendanceRecord[];
  events: CalendarEvent[];
  announcements: Announcement[];
  fees: FeeRecord[];
  aiReports: AiReport[];
  studyPlan: StudyPlanItem[];
  leaderboard: LeaderboardEntry[];
  auditLogs: AuditLog[];
  parentFeedback?: ParentFeedback[];
  timetableSlots?: TimetableSlot[];
  curriculumConfig?: CurriculumConfig | null;
  onNavigate: (tab: NavTab, subjectId?: string) => void;
  onAddStudyTask: (
    title: string,
    subjectId: string,
    dueDate: string,
    learnerUid?: string
  ) => Promise<void>;
  onToggleStudyTask: (item: StudyPlanItem) => Promise<void>;
  onDeleteStudyTask: (id: string) => Promise<void>;
  onSubmitParentFeedback: (
    childUid: string,
    childName: string,
    satisfaction: ParentFeedback['satisfaction'],
    comment: string
  ) => Promise<void>;
}

/**
 * Complete workspace data fetched from the PHP + MySQL REST API.
 */
export interface PortalWorkspaceData {
  subjects: Subject[];
  gradeBundles: GradeBundle[];
  subjectStreams: SubjectStream[];
  curriculumConfig: CurriculumConfig | null;
  timetableSlots: TimetableSlot[];
  directory: DirectoryMember[];
  groups: LearningGroup[];
  lessons: Lesson[];
  lessonProgress: LessonProgress[];
  assessments: Assessment[];
  submissions: Submission[];
  attendance: AttendanceRecord[];
  events: CalendarEvent[];
  announcements: Announcement[];
  fees: FeeRecord[];
  notifications: NotificationItem[];
  chatRooms: ChatRoom[];
  moderationConfig: ModerationConfig | null;
  maintenanceConfig: MaintenanceConfig | null;
  aiReports: AiReport[];
  studyPlan: StudyPlanItem[];
  leaderboard: LeaderboardEntry[];
  auditLogs: AuditLog[];
  parentFeedback: ParentFeedback[];
  termReportsMeta: TermReportsMetaMap;
  termReportsConfig: TermReportsConfig | null;
  studyToolsLibrary: StudyToolsLibrary;
}

/**
 * Complete set of PHP backend mutations and navigation callbacks passed into each Role Portal page.
 */
export interface PortalWorkspaceActions {
  onSelectTab: (tab: NavTab, subjectId?: string) => void;
  onSelectSubject: (subjectId: string | null) => void;
  onSignOut: () => Promise<void>;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onMarkAllNotificationsRead: () => Promise<void>;
  onDismissLiveToast: () => void;
  onDismissRouteError: () => void;
  onChangeOwnPassword: (newPassword: string, currentPassword?: string) => Promise<void>;
  onLogAudit: (action: string, target: string, details?: string) => Promise<void>;

  // Study Planner & Parent Feedback
  onAddStudyTask: (
    title: string,
    subjectId: string,
    dueDate: string,
    targetLearnerUid?: string
  ) => Promise<void>;
  onToggleStudyTask: (item: StudyPlanItem) => Promise<void>;
  onDeleteStudyTask: (id: string) => Promise<void>;
  onSubmitParentFeedback: (
    childUid: string,
    childName: string,
    satisfaction: ParentFeedback['satisfaction'],
    comment: string
  ) => Promise<void>;

  // Subjects & Lessons
  onCreateLesson: (
    payload: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateLesson: (id: string, updates: Partial<Lesson>) => Promise<void>;
  onReorderLesson: (lesson: Lesson, direction: 'up' | 'down') => Promise<void>;
  onDeleteLesson: (id: string) => Promise<void>;
  onToggleLessonComplete: (lesson: Lesson, completed: boolean) => Promise<void>;

  // Timetable
  onCreateTimetableSlot: (
    slot: Omit<TimetableSlot, 'id' | 'createdAt' | 'createdByUid'>
  ) => Promise<void>;
  onUpdateTimetableSlot: (id: string, updates: Partial<TimetableSlot>) => Promise<void>;
  onDeleteTimetableSlot: (id: string) => Promise<void>;

  // Curriculum Administration (Admin only)
  onSaveSubject: (subj: Subject, isNew: boolean) => Promise<void>;
  onDeleteSubject: (id: string) => Promise<void>;
  onSaveGradeBundle: (bundle: Omit<GradeBundle, 'updatedAt' | 'updatedByUid'>) => Promise<void>;
  onSaveStream: (stream: SubjectStream, isNew: boolean) => Promise<void>;
  onDeleteStream: (id: string) => Promise<void>;
  onSaveCurriculumConfig: (
    config: Omit<CurriculumConfig, 'updatedAt' | 'updatedByUid'>
  ) => Promise<void>;
  onUpdateMemberSubjects: (
    memberId: string,
    updates: Partial<DirectoryMember>
  ) => Promise<void>;

  // Assessments & Grading
  onCreateAssessment: (
    payload: Omit<Assessment, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateAssessment: (id: string, updates: Partial<Assessment>) => Promise<void>;
  onPublishAssessment: (id: string) => Promise<void>;
  onDeleteAssessment: (id: string) => Promise<void>;
  onAcknowledgeAssessment: (id: string) => Promise<void>;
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
  onUpdateSubmissionBadges: (submissionId: string, badges: string[]) => Promise<void>;
  onSaveTermReportMeta: (payload: {
    term: string;
    learnerUid: string;
    participationBadge: boolean;
    remark: string;
  }) => Promise<void>;
  onSaveTermReportVisibility: (term: string, enabled: boolean) => Promise<void>;
  onAddStudyToolItem: (
    kind: 'flashcards' | 'workedExamples' | 'glossary',
    item: Record<string, unknown>
  ) => Promise<void>;
  onDeleteStudyToolItem: (
    kind: 'flashcards' | 'workedExamples' | 'glossary',
    id: string
  ) => Promise<void>;
  onSendHelpRequest: (payload: {
    topic: string;
    subjectId?: string;
    message: string;
    linkTab?: string;
  }) => Promise<void>;

  // AI Hub, Moderation & Site Maintenance
  onSaveAiReport: (report: Omit<AiReport, 'id' | 'createdAt'>) => Promise<void>;
  onApproveAiReport: (reportId: string, approved: boolean) => Promise<void>;
  onUpdateModerationConfig: (partial: Partial<ModerationConfig>) => Promise<void>;
  onSaveMaintenanceConfig?: (config: MaintenanceConfig) => Promise<void>;
  onPreview404?: () => void;

  // Calendar & Announcements
  onCreateEvent: (payload: Omit<CalendarEvent, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  onCreateAnnouncement: (payload: Omit<Announcement, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteAnnouncement: (id: string) => Promise<void>;

  // Chat Rooms
  onCreateChatRoom: (
    payload: Omit<ChatRoom, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onToggleChatRoomLock: (room: ChatRoom) => Promise<void>;
  onUpdateChatRoomMembers: (roomId: string, participantUids: string[]) => Promise<void>;
  onDeleteChatRoom: (roomId: string) => Promise<void>;

  // People, Accounts, Groups & Attendance
  onCreateDirectoryMember: (
    payload: Omit<DirectoryMember, 'id' | 'createdAt' | 'updatedAt'>,
    initialPassword?: string
  ) => Promise<void>;
  onProvisionUserPassword: (
    memberId: string,
    memberEmail: string,
    password: string
  ) => Promise<void>;
  onAdminChangeUserPassword: (
    memberId: string,
    memberEmail: string,
    currentPassword: string,
    newPassword: string
  ) => Promise<void>;
  onSendUserPasswordReset: (memberEmail: string) => Promise<void>;
  onBulkImportLearners: (
    rows: Array<{
      fullName: string;
      grade: string;
      homeLanguageId?: string;
      subjectIds: string[];
      parentHint: string;
    }>
  ) => Promise<number>;
  onUpdateDirectoryMember: (id: string, partial: Partial<DirectoryMember>) => Promise<void>;
  onDeleteDirectoryMember: (id: string) => Promise<void>;
  onCreateGroup: (payload: Omit<LearningGroup, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateGroup: (id: string, partial: Partial<LearningGroup>) => Promise<void>;
  onDeleteGroup: (id: string) => Promise<void>;
  onRecordAttendance: (
    records: Array<Omit<AttendanceRecord, 'id' | 'createdAt'>>
  ) => Promise<void>;

  // Fees
  onCreateFee: (payload: Omit<FeeRecord, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateFeeStatus: (fee: FeeRecord, status: FeeRecord['status']) => Promise<void>;
  onDeleteFee: (id: string) => Promise<void>;
}

/**
 * Common props accepted by AdminPortalPage, TeacherPortalPage, ParentPortalPage, and LearnerPortalPage.
 */
export interface RolePortalPageProps {
  profile: UserProfile;
  activeTab: NavTab;
  selectedSubjectId: string | null;
  liveNotifToast: NotificationItem | null;
  routeAccessError: string | null;
  data: PortalWorkspaceData;
  actions: PortalWorkspaceActions;
}
