/**
 * @file AdminPortalPage.tsx
 * @description Custom Administrator Portal page for Ithuteng Extra Lessons.
 * Wraps the shared AppShell navigation and renders every Admin-authorized workspace module:
 * AdminDashboardPage, Subjects & Videos, Timetable, CAPS Curriculum Admin, Assessments,
 * Gemini AI Hub & Governance, Analytics, Calendar, Announcements, Chat Moderation, People & Groups,
 * Tuition Fees, Community Gallery, Help, and Profile Settings.
 */

import React from 'react';
import { Wrench } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { SubjectsAndVideosView } from '../../components/SubjectsAndVideosView';
import { TimetableView } from '../../components/TimetableView';
import { CurriculumAdminView } from '../../components/CurriculumAdminView';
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
import { AdminDashboardPage } from './AdminDashboardPage';

export function AdminPortalPage({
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
      {data.maintenanceConfig?.enabled && activeTab !== 'settings' && (
        <div className="mb-5 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium">
            <Wrench className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Maintenance Mode is currently active
              {data.maintenanceConfig.targetPages &&
              data.maintenanceConfig.targetPages.length > 0 &&
              !data.maintenanceConfig.targetPages.includes('all')
                ? ` for ${data.maintenanceConfig.targetPages.length} selected page${data.maintenanceConfig.targetPages.length === 1 ? '' : 's'}.`
                : ' for the entire portal.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => actions.onSelectTab('settings')}
            className="px-3.5 py-1.5 rounded-xl bg-amber-900 text-white text-xs font-semibold hover:bg-amber-950 transition-colors cursor-pointer"
          >
            Manage in Settings
          </button>
        </div>
      )}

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
        <AdminDashboardPage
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

      {activeTab === 'curriculum' && (
        <CurriculumAdminView
          profile={profile}
          subjects={data.subjects}
          gradeBundles={data.gradeBundles}
          subjectStreams={data.subjectStreams}
          curriculumConfig={data.curriculumConfig}
          directory={data.directory}
          onSaveSubject={actions.onSaveSubject}
          onDeleteSubject={actions.onDeleteSubject}
          onSaveGradeBundle={actions.onSaveGradeBundle}
          onSaveStream={actions.onSaveStream}
          onDeleteStream={actions.onDeleteStream}
          onSaveCurriculumConfig={actions.onSaveCurriculumConfig}
          onUpdateMemberSubjects={actions.onUpdateMemberSubjects}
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
          activeRole="admin"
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
          activeRole="admin"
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
          activeRole="admin"
          isActualAdmin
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

      {(activeTab === 'fees' || activeTab === 'community' || activeTab === 'help') && (
        <FeesCommunityHelpView
          mode={activeTab}
          profile={profile}
          activeRole="admin"
          directory={data.directory}
          fees={data.fees}
          onCreateFee={actions.onCreateFee}
          onUpdateFeeStatus={actions.onUpdateFeeStatus}
          onDeleteFee={actions.onDeleteFee}
        />
      )}

      {(activeTab === 'settings' || activeTab === 'maintenance') && (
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
          maintenanceConfig={data.maintenanceConfig}
          onSaveMaintenanceConfig={async (next) => {
            if (actions.onSaveMaintenanceConfig) {
              await actions.onSaveMaintenanceConfig(next);
            }
          }}
          onPreview404Page={() => {
            actions.onPreview404?.();
          }}
          onChangeAccountPassword={actions.onChangeOwnPassword}
        />
      )}
    </AppShell>
  );
}
