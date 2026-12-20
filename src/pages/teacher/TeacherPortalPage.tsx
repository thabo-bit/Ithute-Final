/**
 * @file TeacherPortalPage.tsx
 * @description Custom Educator (Teacher) Portal page for Ithuteng Extra Lessons.
 * Wraps AppShell navigation and renders Teacher-permitted modules: TeacherDashboardPage,
 * Subjects & Lesson Uploads, Timetable, Assessments & Marking, Gemini AI Insights,
 * Class Analytics, Calendar, Announcements, Class Chat, People/Attendance/Groups,
 * Community Gallery, Help, and Profile Settings.
 */

import React from 'react';
import { AppShell } from '../../components/AppShell';
import { SubjectsAndVideosView } from '../../components/SubjectsAndVideosView';
import { TimetableView } from '../../components/TimetableView';
import { AssessmentsView } from '../../components/AssessmentsView';
import { GeminiAiHub } from '../../components/GeminiAiHub';
import { AnalyticsAndLeaderboardView } from '../../components/AnalyticsAndLeaderboardView';
import { CalendarAndAnnouncementsView } from '../../components/CalendarAndAnnouncementsView';
import { ChatAndModerationView } from '../../components/ChatAndModerationView';
import { PeopleAndGroupsView } from '../../components/PeopleAndGroupsView';
import { FeesCommunityHelpView } from '../../components/FeesCommunityHelpView';
import { SettingsView } from '../../components/SettingsView';
import { TermReportView } from '../../components/TermReportView';
import { StudyToolsView } from '../../components/StudyToolsView';
import type { NavTab } from '../../types/lms';
import { PortalStatusBanners } from '../shared/PortalAccessGatePage';
import type { RolePortalPageProps } from '../shared/PortalWorkspaceProps';
import { TeacherDashboardPage } from './TeacherDashboardPage';

export function TeacherPortalPage({
  profile,
  activeTab,
  selectedSubjectId,
  liveNotifToast,
  routeAccessError,
  data,
  actions,
}: RolePortalPageProps) {
  return (
    <AppShell
      profile={profile}
      activeTab={activeTab}
      onSelectTab={(tab) => actions.onSelectTab(tab)}
      notifications={data.notifications}
      onMarkNotificationRead={actions.onMarkNotificationRead}
      onMarkAllNotificationsRead={actions.onMarkAllNotificationsRead}
      onSignOut={actions.onSignOut}
    >
      <PortalStatusBanners
        liveNotifToast={liveNotifToast}
        routeAccessError={routeAccessError}
        onOpenNotificationTab={(tab) => {
          actions.onDismissLiveToast();
          actions.onSelectTab(tab as NavTab);
        }}
        onDismissToast={actions.onDismissLiveToast}
        onDismissRouteError={actions.onDismissRouteError}
      />

      {activeTab === 'dashboard' && (
        <TeacherDashboardPage
          profile={profile}
          subjects={data.subjects}
          subjectStreams={data.subjectStreams}
          directory={data.directory}
          groups={data.groups}
          lessons={data.lessons}
          lessonProgress={data.lessonProgress}
          assessments={data.assessments}
          submissions={data.submissions}
          attendance={data.attendance}
          events={data.events}
          announcements={data.announcements}
          fees={data.fees}
          aiReports={data.aiReports}
          studyPlan={data.studyPlan}
          leaderboard={data.leaderboard}
          auditLogs={data.auditLogs}
          parentFeedback={data.parentFeedback}
          timetableSlots={data.timetableSlots}
          curriculumConfig={data.curriculumConfig}
          onNavigate={actions.onSelectTab}
          onAddStudyTask={actions.onAddStudyTask}
          onToggleStudyTask={actions.onToggleStudyTask}
          onDeleteStudyTask={actions.onDeleteStudyTask}
          onSubmitParentFeedback={actions.onSubmitParentFeedback}
        />
      )}

      {activeTab === 'subjects' && (
        <SubjectsAndVideosView
          profile={profile}
          subjects={data.subjects}
          directory={data.directory}
          selectedSubjectId={selectedSubjectId}
          onSelectSubject={actions.onSelectSubject}
          lessons={data.lessons}
          lessonProgress={data.lessonProgress}
          assessments={data.assessments}
          submissions={data.submissions}
          calendarEvents={data.events}
          onNavigate={(tab) => actions.onSelectTab(tab)}
          onCreateLesson={actions.onCreateLesson}
          onUpdateLesson={actions.onUpdateLesson}
          onReorderLesson={actions.onReorderLesson}
          onDeleteLesson={actions.onDeleteLesson}
          onToggleLessonComplete={actions.onToggleLessonComplete}
          onSendHelpRequest={actions.onSendHelpRequest}
        />
      )}

      {activeTab === 'timetable' && (
        <TimetableView
          profile={profile}
          subjects={data.subjects}
          directory={data.directory}
          timetableSlots={data.timetableSlots}
          curriculumConfig={data.curriculumConfig}
          onCreateSlot={actions.onCreateTimetableSlot}
          onUpdateSlot={actions.onUpdateTimetableSlot}
          onDeleteSlot={actions.onDeleteTimetableSlot}
        />
      )}

      {activeTab === 'assessments' && (
        <AssessmentsView
          profile={profile}
          subjects={data.subjects}
          directory={data.directory}
          groups={data.groups}
          assessments={data.assessments}
          submissions={data.submissions}
          onCreateAssessment={actions.onCreateAssessment}
          onUpdateAssessment={actions.onUpdateAssessment}
          onPublishAssessment={actions.onPublishAssessment}
          onDeleteAssessment={actions.onDeleteAssessment}
          onAcknowledgeAssessment={actions.onAcknowledgeAssessment}
          onUpdateSubmissionBadges={actions.onUpdateSubmissionBadges}
          onSendHelpRequest={actions.onSendHelpRequest}
          onSubmitAttempt={actions.onSubmitAttempt}
          onMarkSubmission={actions.onMarkSubmission}
        />
      )}

      {activeTab === 'study_tools' && (
        <StudyToolsView
          profile={profile}
          subjects={data.subjects}
          directory={data.directory}
          library={data.studyToolsLibrary}
          onAddStudyToolItem={actions.onAddStudyToolItem}
          onDeleteStudyToolItem={actions.onDeleteStudyToolItem}
        />
      )}

      {activeTab === 'reports' && (
        <TermReportView
          profile={profile}
          subjects={data.subjects}
          directory={data.directory}
          assessments={data.assessments}
          submissions={data.submissions}
          attendance={data.attendance}
          curriculumConfig={data.curriculumConfig}
          termReportsMeta={data.termReportsMeta}
          termReportsConfig={data.termReportsConfig}
          onSaveTermReportMeta={actions.onSaveTermReportMeta}
          onSaveTermReportVisibility={actions.onSaveTermReportVisibility}
          onNavigate={actions.onSelectTab}
        />
      )}

      {activeTab === 'ai_center' && (
        <GeminiAiHub
          profile={profile}
          subjects={data.subjects}
          directory={data.directory}
          submissions={data.submissions}
          attendance={data.attendance}
          lessonProgress={data.lessonProgress}
          aiReports={data.aiReports}
          moderationConfig={data.moderationConfig}
          onSaveAiReport={actions.onSaveAiReport}
          onApproveAiReport={actions.onApproveAiReport}
          onUpdateConfig={actions.onUpdateModerationConfig}
        />
      )}

      {activeTab === 'analytics' && (
        <AnalyticsAndLeaderboardView
          profile={profile}
          activeRole="teacher"
          subjects={data.subjects}
          lessons={data.lessons}
          lessonProgress={data.lessonProgress}
          assessments={data.assessments}
          submissions={data.submissions}
          attendance={data.attendance}
          directory={data.directory}
          leaderboard={data.leaderboard}
          moderationConfig={data.moderationConfig}
        />
      )}

      {(activeTab === 'calendar' || activeTab === 'announcements') && (
        <CalendarAndAnnouncementsView
          mode={activeTab}
          profile={profile}
          activeRole="teacher"
          subjects={data.subjects}
          events={data.events}
          announcements={data.announcements}
          onCreateEvent={actions.onCreateEvent}
          onDeleteEvent={actions.onDeleteEvent}
          onCreateAnnouncement={actions.onCreateAnnouncement}
          onDeleteAnnouncement={actions.onDeleteAnnouncement}
        />
      )}

      {activeTab === 'chat' && (
        <ChatAndModerationView
          profile={profile}
          activeRole="teacher"
          isActualAdmin={false}
          subjects={data.subjects}
          directory={data.directory}
          chatRooms={data.chatRooms}
          moderationConfig={data.moderationConfig}
          onCreateRoom={actions.onCreateChatRoom}
          onToggleRoomLock={actions.onToggleChatRoomLock}
          onUpdateRoomMembers={actions.onUpdateChatRoomMembers}
          onDeleteRoom={actions.onDeleteChatRoom}
          onUpdateModerationConfig={actions.onUpdateModerationConfig}
          onLogAudit={actions.onLogAudit}
        />
      )}

      {activeTab === 'people' && (
        <PeopleAndGroupsView
          profile={profile}
          subjects={data.subjects}
          gradeBundles={data.gradeBundles}
          subjectStreams={data.subjectStreams}
          directory={data.directory}
          groups={data.groups}
          attendance={data.attendance}
          onCreateDirectoryMember={actions.onCreateDirectoryMember}
          onProvisionUserPassword={actions.onProvisionUserPassword}
          onAdminChangeUserPassword={actions.onAdminChangeUserPassword}
          onSendUserPasswordReset={actions.onSendUserPasswordReset}
          onBulkImportLearners={actions.onBulkImportLearners}
          onUpdateDirectoryMember={actions.onUpdateDirectoryMember}
          onDeleteDirectoryMember={actions.onDeleteDirectoryMember}
          onCreateGroup={actions.onCreateGroup}
          onUpdateGroup={actions.onUpdateGroup}
          onDeleteGroup={actions.onDeleteGroup}
          onRecordAttendance={actions.onRecordAttendance}
        />
      )}

      {(activeTab === 'community' || activeTab === 'help') && (
        <FeesCommunityHelpView
          mode={activeTab}
          profile={profile}
          activeRole="teacher"
          directory={data.directory}
          fees={data.fees}
          onCreateFee={actions.onCreateFee}
          onUpdateFeeStatus={actions.onUpdateFeeStatus}
          onDeleteFee={actions.onDeleteFee}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsView
          profile={profile}
          counts={{
            subjects: data.subjects.length,
            users: data.directory.length,
            lessons: data.lessons.length,
            tasks: data.studyPlan.length,
            timetableSlots: data.timetableSlots.length,
            chatRooms: data.chatRooms.length,
          }}
          onChangeAccountPassword={actions.onChangeOwnPassword}
        />
      )}
    </AppShell>
  );
}
