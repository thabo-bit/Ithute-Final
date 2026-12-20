import { parseApiJson } from '../lib/apiClient';
import { authFetch } from '../lib/apiSession';
import type {
  AiReport,
  Announcement,
  Assessment,
  AttendanceRecord,
  AuditLog,
  CalendarEvent,
  ChatMessage,
  ChatPoll,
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
  NotificationItem,
  ParentFeedback,
  StudyPlanItem,
  StudyToolsLibrary,
  Subject,
  SubjectStream,
  Submission,
  TermReportMetaEntry,
  TermReportsConfig,
  TermReportsMetaMap,
  TimetableSlot,
  UserProfile,
} from '../types/lms';

export interface WorkspacePayload {
  profile?: UserProfile;
  subjects: Subject[];
  gradeBundles: GradeBundle[];
  subjectStreams: SubjectStream[];
  curriculumConfig: CurriculumConfig | null;
  moderationConfig: ModerationConfig | null;
  maintenanceConfig?: MaintenanceConfig | null;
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
  aiReports: AiReport[];
  studyPlan: StudyPlanItem[];
  leaderboard: LeaderboardEntry[];
  auditLogs: AuditLog[];
  parentFeedback: ParentFeedback[];
  termReportsMeta?: TermReportsMetaMap;
  termReportsConfig?: TermReportsConfig | null;
  studyToolsLibrary?: StudyToolsLibrary | null;
}

async function requestJson<T>(url: string, init: RequestInit = {}, fallbackError: string): Promise<T> {
  const res = await authFetch(url, init);
  const data = await parseApiJson<T & { error?: string; message?: string }>(res, fallbackError);
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `${fallbackError} (HTTP ${res.status})`);
  }
  return data;
}

export const lmsApiService = {
  // Workspace bootstrap
  async fetchWorkspace(): Promise<WorkspacePayload> {
    return requestJson<WorkspacePayload>('/api/workspace', {}, 'Failed to load workspace data');
  },

  // Maintenance Configuration (Admin only)
  async saveMaintenanceConfig(config: MaintenanceConfig): Promise<MaintenanceConfig> {
    return requestJson<MaintenanceConfig>(
      '/api/maintenance-config',
      { method: 'PUT', body: JSON.stringify(config) },
      'Failed to update maintenance settings'
    );
  },

  // Study Planner
  async createStudyTask(payload: Omit<StudyPlanItem, 'id' | 'createdAt'>): Promise<StudyPlanItem> {
    return requestJson<StudyPlanItem>(
      '/api/study-planner',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to add study task'
    );
  },

  async updateStudyTask(id: string, updates: Partial<StudyPlanItem>): Promise<StudyPlanItem> {
    return requestJson<StudyPlanItem>(
      `/api/study-planner/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(updates) },
      'Failed to update study task'
    );
  },

  async deleteStudyTask(id: string): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      `/api/study-planner/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Failed to delete study task'
    );
  },

  // Parent Feedback
  async submitParentFeedback(payload: Omit<ParentFeedback, 'id' | 'createdAt'>): Promise<ParentFeedback> {
    return requestJson<ParentFeedback>(
      '/api/parent-feedback',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to submit feedback'
    );
  },

  // Subjects & Curriculum
  async saveSubject(subject: Subject, isNew: boolean): Promise<Subject> {
    return requestJson<Subject>(
      isNew ? '/api/subjects' : `/api/subjects/${encodeURIComponent(subject.id)}`,
      { method: isNew ? 'POST' : 'PUT', body: JSON.stringify(subject) },
      'Failed to save subject'
    );
  },

  async deleteSubject(id: string): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      `/api/subjects/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Failed to delete subject'
    );
  },

  async saveGradeBundle(bundle: GradeBundle): Promise<GradeBundle> {
    return requestJson<GradeBundle>(
      `/api/grade-bundles/${encodeURIComponent(bundle.id)}`,
      { method: 'PUT', body: JSON.stringify(bundle) },
      'Failed to save grade bundle'
    );
  },

  async saveSubjectStream(stream: SubjectStream, isNew: boolean): Promise<SubjectStream> {
    return requestJson<SubjectStream>(
      isNew ? '/api/subject-streams' : `/api/subject-streams/${encodeURIComponent(stream.id)}`,
      { method: isNew ? 'POST' : 'PUT', body: JSON.stringify(stream) },
      'Failed to save academic stream'
    );
  },

  async deleteSubjectStream(id: string): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      `/api/subject-streams/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Failed to delete academic stream'
    );
  },

  async saveCurriculumConfig(config: CurriculumConfig): Promise<CurriculumConfig> {
    return requestJson<CurriculumConfig>(
      '/api/curriculum-config',
      { method: 'PUT', body: JSON.stringify(config) },
      'Failed to save curriculum configuration'
    );
  },

  async saveModerationConfig(config: ModerationConfig): Promise<ModerationConfig> {
    return requestJson<ModerationConfig>(
      '/api/moderation-config',
      { method: 'PUT', body: JSON.stringify(config) },
      'Failed to save moderation settings'
    );
  },

  // Lessons & Progress
  async createLesson(payload: Omit<Lesson, 'id' | 'createdAt' | 'updatedAt'>): Promise<Lesson> {
    return requestJson<Lesson>(
      '/api/lessons',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to create lesson'
    );
  },

  async updateLesson(id: string, updates: Partial<Lesson>): Promise<Lesson> {
    return requestJson<Lesson>(
      `/api/lessons/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(updates) },
      'Failed to update lesson'
    );
  },

  async deleteLesson(id: string): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      `/api/lessons/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Failed to delete lesson'
    );
  },

  async upsertLessonProgress(payload: LessonProgress): Promise<LessonProgress> {
    return requestJson<LessonProgress>(
      '/api/lesson-progress',
      { method: 'PUT', body: JSON.stringify(payload) },
      'Failed to update lesson progress'
    );
  },

  // Timetable
  async createTimetableSlot(payload: Omit<TimetableSlot, 'id' | 'createdAt'>): Promise<TimetableSlot> {
    return requestJson<TimetableSlot>(
      '/api/timetable-slots',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to create timetable slot'
    );
  },

  async updateTimetableSlot(id: string, updates: Partial<TimetableSlot>): Promise<TimetableSlot> {
    return requestJson<TimetableSlot>(
      `/api/timetable-slots/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(updates) },
      'Failed to update timetable slot'
    );
  },

  async deleteTimetableSlot(id: string): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      `/api/timetable-slots/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Failed to delete timetable slot'
    );
  },

  // Assessments & Submissions
  async createAssessment(payload: Omit<Assessment, 'id' | 'createdAt' | 'updatedAt'>): Promise<Assessment> {
    return requestJson<Assessment>(
      '/api/assessments',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to create assessment'
    );
  },

  async updateAssessment(id: string, updates: Partial<Assessment>): Promise<Assessment> {
    return requestJson<Assessment>(
      `/api/assessments/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(updates) },
      'Failed to update assessment'
    );
  },

  async publishAssessment(id: string): Promise<Assessment> {
    return requestJson<Assessment>(
      `/api/assessments/${encodeURIComponent(id)}/publish`,
      { method: 'POST' },
      'Failed to publish assessment'
    );
  },

  async deleteAssessment(
    id: string
  ): Promise<{ ok: boolean; deletedId?: string; deletedImagesCount?: number; deletedSubmissionsCount?: number }> {
    return requestJson<{ ok: boolean; deletedId?: string; deletedImagesCount?: number; deletedSubmissionsCount?: number }>(
      `/api/assessments/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Failed to delete assessment'
    );
  },

  async acknowledgeAssessment(id: string): Promise<Assessment> {
    return requestJson<Assessment>(
      `/api/assessments/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ adminAcknowledged: true }) },
      'Failed to acknowledge quiz'
    );
  },

  async uploadQuizImage(
    file: File
  ): Promise<{ url: string; fileName: string; objectPath?: string; bucket?: string }> {
    const fd = new FormData();
    fd.append('file', file);
    const res = await authFetch('/api/materials/upload', { method: 'POST', body: fd });
    const data = await parseApiJson<{
      url?: string;
      fileName?: string;
      objectPath?: string;
      bucket?: string;
      error?: string;
    }>(res, 'Failed to upload quiz image');
    if (!res.ok || !data.url) {
      throw new Error(data.error || 'Failed to upload quiz image.');
    }
    return {
      url: data.url,
      fileName: data.fileName || file.name,
      objectPath: data.objectPath,
      bucket: data.bucket,
    };
  },

  async submitAttempt(payload: Submission): Promise<Submission> {
    return requestJson<Submission>(
      '/api/submissions',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to submit assessment'
    );
  },

  async markSubmission(
    submissionId: string,
    finalScore: number,
    teacherFeedback: string
  ): Promise<{ submission: Submission; leaderboardEntry?: LeaderboardEntry }> {
    return requestJson<{ submission: Submission; leaderboardEntry?: LeaderboardEntry }>(
      `/api/submissions/${encodeURIComponent(submissionId)}/mark`,
      { method: 'PATCH', body: JSON.stringify({ finalScore, teacherFeedback }) },
      'Failed to mark submission'
    );
  },

  async updateSubmissionBadges(submissionId: string, badges: string[]): Promise<Submission> {
    return requestJson<Submission>(
      `/api/submissions/${encodeURIComponent(submissionId)}/badges`,
      { method: 'PATCH', body: JSON.stringify({ badges }) },
      'Failed to update test badges'
    );
  },

  async saveTermReportMeta(payload: {
    term: string;
    learnerUid: string;
    participationBadge: boolean;
    remark: string;
  }): Promise<TermReportMetaEntry> {
    return requestJson<TermReportMetaEntry>(
      '/api/term-reports/meta',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to save term report details'
    );
  },

  async saveTermReportVisibility(term: string, enabled: boolean): Promise<TermReportsConfig> {
    return requestJson<TermReportsConfig>(
      '/api/term-reports/visibility',
      { method: 'PUT', body: JSON.stringify({ term, enabled }) },
      'Failed to update report card visibility'
    );
  },

  async addStudyToolItem<T extends Record<string, unknown>>(
    kind: 'flashcards' | 'workedExamples' | 'glossary',
    item: T
  ): Promise<T & { id: string; createdByUid?: string; createdByName?: string; createdByRole?: string; custom?: boolean }> {
    return requestJson(
      '/api/study-tools',
      { method: 'POST', body: JSON.stringify({ kind, item }) },
      'Failed to save study tool item'
    );
  },

  async deleteStudyToolItem(
    kind: 'flashcards' | 'workedExamples' | 'glossary',
    id: string
  ): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      `/api/study-tools/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Failed to delete study tool item'
    );
  },

  async generateWorkedExample(payload: {
    subject: string;
    grade: string;
    topic: string;
    difficulty: string;
  }): Promise<{
    subject: string;
    topic: string;
    problem: string;
    hint: string;
    steps: string[];
    answer: string;
  }> {
    return requestJson(
      '/api/gemini/generate-worked-example',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to generate worked example with AI'
    );
  },

  async generateGlossaryEntry(payload: {
    term: string;
    subject: string;
    grade: string;
  }): Promise<{
    term: string;
    subject: string;
    en: string;
    zu: string;
    st: string;
    nso: string;
    af: string;
  }> {
    return requestJson(
      '/api/gemini/generate-glossary',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to generate glossary definition with AI'
    );
  },

  async sendHelpRequest(payload: {
    topic: string;
    subjectId?: string;
    message: string;
    linkTab?: string;
  }): Promise<{ ok: boolean; notifiedCount?: number }> {
    return requestJson<{ ok: boolean; notifiedCount?: number }>(
      '/api/help-request',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to send help request'
    );
  },

  // Calendar & Announcements
  async createCalendarEvent(payload: Omit<CalendarEvent, 'id' | 'createdAt'>): Promise<CalendarEvent> {
    return requestJson<CalendarEvent>(
      '/api/calendar-events',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to create calendar event'
    );
  },

  async deleteCalendarEvent(id: string): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      `/api/calendar-events/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Failed to delete calendar event'
    );
  },

  async createAnnouncement(payload: Omit<Announcement, 'id' | 'createdAt'>): Promise<Announcement> {
    return requestJson<Announcement>(
      '/api/announcements',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to publish announcement'
    );
  },

  async deleteAnnouncement(id: string): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      `/api/announcements/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Failed to delete announcement'
    );
  },

  // Directory, Groups & Attendance
  async createDirectoryMember(
    member: Omit<DirectoryMember, 'id' | 'createdAt' | 'updatedAt'>,
    initialPassword?: string
  ): Promise<DirectoryMember> {
    return requestJson<DirectoryMember>(
      '/api/directory',
      {
        method: 'POST',
        body: JSON.stringify({ member, ...(initialPassword ? { initialPassword } : {}) }),
      },
      'Failed to create account'
    );
  },

  async updateDirectoryMember(id: string, partial: Partial<DirectoryMember>): Promise<DirectoryMember> {
    return requestJson<DirectoryMember>(
      `/api/directory/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(partial) },
      'Failed to update account'
    );
  },

  async deleteDirectoryMember(id: string): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      `/api/directory/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Failed to delete account'
    );
  },

  async bulkImportLearners(
    rows: Array<{
      fullName: string;
      grade: string;
      homeLanguageId?: string;
      subjectIds: string[];
      parentHint: string;
    }>
  ): Promise<{ importedCount: number; members?: DirectoryMember[] }> {
    return requestJson<{ importedCount: number; members?: DirectoryMember[] }>(
      '/api/directory/bulk-import',
      { method: 'POST', body: JSON.stringify({ rows }) },
      'Failed to import learners'
    );
  },

  async provisionUserPassword(memberId: string, email: string, password: string): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      '/api/auth/register-portal-user',
      {
        method: 'POST',
        body: JSON.stringify({ uid: memberId, email: email.trim().toLowerCase(), password }),
      },
      'Failed to provision password'
    );
  },

  async adminChangeUserPassword(
    memberId: string,
    email: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      '/api/auth/admin-change-user-password',
      {
        method: 'POST',
        body: JSON.stringify({
          memberId,
          email: email.trim().toLowerCase(),
          currentPassword,
          newPassword,
        }),
      },
      'Failed to change user password'
    );
  },

  async createGroup(payload: Omit<LearningGroup, 'id' | 'createdAt' | 'updatedAt'>): Promise<LearningGroup> {
    return requestJson<LearningGroup>(
      '/api/groups',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to create study group'
    );
  },

  async updateGroup(id: string, partial: Partial<LearningGroup>): Promise<LearningGroup> {
    return requestJson<LearningGroup>(
      `/api/groups/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(partial) },
      'Failed to update study group'
    );
  },

  async deleteGroup(id: string): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      `/api/groups/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Failed to delete study group'
    );
  },

  async recordAttendance(
    records: Array<Omit<AttendanceRecord, 'id' | 'createdAt'>>
  ): Promise<AttendanceRecord[]> {
    return requestJson<AttendanceRecord[]>(
      '/api/attendance/batch',
      { method: 'POST', body: JSON.stringify({ records }) },
      'Failed to record attendance'
    );
  },

  // Fees
  async createFee(payload: Omit<FeeRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<FeeRecord> {
    return requestJson<FeeRecord>(
      '/api/fees',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to create fee record'
    );
  },

  async updateFeeStatus(id: string, status: FeeRecord['status'], message: string): Promise<FeeRecord> {
    return requestJson<FeeRecord>(
      `/api/fees/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ status, message }) },
      'Failed to update fee status'
    );
  },

  async deleteFee(id: string): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      `/api/fees/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Failed to delete fee record'
    );
  },

  // Notifications
  async markNotificationRead(id: string): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      `/api/notifications/${encodeURIComponent(id)}/read`,
      { method: 'PATCH' },
      'Failed to mark notification read'
    );
  },

  async markAllNotificationsRead(): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      '/api/notifications/mark-all-read',
      { method: 'POST' },
      'Failed to mark notifications read'
    );
  },

  // Chat Rooms & Messages
  async createChatRoom(payload: Omit<ChatRoom, 'id' | 'createdAt' | 'updatedAt'>): Promise<ChatRoom> {
    return requestJson<ChatRoom>(
      '/api/chat-rooms',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to create chat channel'
    );
  },

  async updateChatRoom(id: string, partial: Partial<ChatRoom>): Promise<ChatRoom> {
    return requestJson<ChatRoom>(
      `/api/chat-rooms/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(partial) },
      'Failed to update chat channel'
    );
  },

  async deleteChatRoom(id: string): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      `/api/chat-rooms/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Failed to delete chat channel'
    );
  },

  async uploadChatAttachment(
    file: File
  ): Promise<{ url: string; fileName: string; kind: 'pdf' | 'image'; mime: string }> {
    const fd = new FormData();
    fd.append('file', file);
    const res = await authFetch('/api/materials/upload', { method: 'POST', body: fd });
    const data = await parseApiJson<{
      url?: string;
      fileName?: string;
      materialType?: string;
      kind?: string;
      mime?: string;
      error?: string;
    }>(res, 'Failed to upload chat file');
    if (!res.ok || !data.url) {
      throw new Error(data.error || 'Failed to upload PDF or image.');
    }
    const isPdf =
      data.kind === 'pdf' ||
      data.materialType === 'pdf' ||
      file.type === 'application/pdf' ||
      /\.pdf$/i.test(data.fileName || file.name);
    return {
      url: data.url,
      fileName: data.fileName || file.name,
      kind: isPdf ? 'pdf' : 'image',
      mime: data.mime || file.type || (isPdf ? 'application/pdf' : 'image/png'),
    };
  },

  async fetchChatMessages(roomId: string): Promise<ChatMessage[]> {
    return requestJson<ChatMessage[]>(
      `/api/chat-rooms/${encodeURIComponent(roomId)}/messages`,
      {},
      'Failed to load chat messages'
    );
  },

  async sendChatMessage(roomId: string, payload: Omit<ChatMessage, 'id' | 'createdAt'>): Promise<ChatMessage> {
    return requestJson<ChatMessage>(
      `/api/chat-rooms/${encodeURIComponent(roomId)}/messages`,
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to send chat message'
    );
  },

  async updateChatMessage(
    roomId: string,
    messageId: string,
    partial: Partial<ChatMessage>
  ): Promise<ChatMessage> {
    return requestJson<ChatMessage>(
      `/api/chat-rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}`,
      { method: 'PATCH', body: JSON.stringify(partial) },
      'Failed to update chat message'
    );
  },

  // Strictly Anonymous Polls in Chat
  async fetchRoomPolls(roomId: string): Promise<ChatPoll[]> {
    return requestJson<ChatPoll[]>(
      `/api/chat-rooms/${encodeURIComponent(roomId)}/polls`,
      {},
      'Failed to load channel polls'
    );
  },

  async createRoomPoll(
    roomId: string,
    payload: { question: string; options: string[]; allowMultiple: boolean }
  ): Promise<ChatPoll> {
    return requestJson<ChatPoll>(
      `/api/chat-rooms/${encodeURIComponent(roomId)}/polls`,
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to create anonymous poll'
    );
  },

  async voteRoomPoll(roomId: string, pollId: string, optionIds: string[]): Promise<ChatPoll> {
    return requestJson<ChatPoll>(
      `/api/chat-rooms/${encodeURIComponent(roomId)}/polls/${encodeURIComponent(pollId)}/vote`,
      { method: 'POST', body: JSON.stringify({ optionIds }) },
      'Failed to record vote'
    );
  },

  async toggleCloseRoomPoll(roomId: string, pollId: string): Promise<ChatPoll> {
    return requestJson<ChatPoll>(
      `/api/chat-rooms/${encodeURIComponent(roomId)}/polls/${encodeURIComponent(pollId)}/close`,
      { method: 'PATCH' },
      'Failed to update poll status'
    );
  },

  async deleteRoomPoll(roomId: string, pollId: string): Promise<void> {
    await requestJson<{ ok?: boolean }>(
      `/api/chat-rooms/${encodeURIComponent(roomId)}/polls/${encodeURIComponent(pollId)}`,
      { method: 'DELETE' },
      'Failed to delete poll'
    );
  },

  // AI Reports & Audit Logs
  async saveAiReport(payload: Omit<AiReport, 'id' | 'createdAt' | 'updatedAt'>): Promise<AiReport> {
    return requestJson<AiReport>(
      '/api/ai-reports',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to save AI report'
    );
  },

  async approveAiReport(reportId: string, approvedForParent: boolean): Promise<AiReport> {
    return requestJson<AiReport>(
      `/api/ai-reports/${encodeURIComponent(reportId)}/approve`,
      { method: 'PATCH', body: JSON.stringify({ approvedForParent }) },
      'Failed to update AI report approval'
    );
  },

  async createAuditLog(payload: Omit<AuditLog, 'id' | 'createdAt'>): Promise<AuditLog> {
    return requestJson<AuditLog>(
      '/api/audit-logs',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to record audit log'
    );
  },
};
