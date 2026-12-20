package com.ithuteng.lms.service;

import com.ithuteng.lms.config.JsonHelper;
import com.ithuteng.lms.model.*;
import com.ithuteng.lms.repository.PortalSettingRepository;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;

/**
 * Formats JPA entities into the exact camelCase JSON payloads expected by the React portal,
 * and provides shared curriculum, anonymization, and ID helpers.
 */
@Service
public class PortalMapperService {

    private final JsonHelper json;
    private final PortalSettingRepository settingRepo;

    public PortalMapperService(JsonHelper json, PortalSettingRepository settingRepo) {
        this.json = json;
        this.settingRepo = settingRepo;
    }

    public String newId(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }

    public String getPhaseForGrade(String grade) {
        if (grade == null) return "FET";
        String g = grade.trim();
        if (g.equalsIgnoreCase("Grade R") || g.equalsIgnoreCase("Grade 1")
                || g.equalsIgnoreCase("Grade 2") || g.equalsIgnoreCase("Grade 3")) {
            return "Foundation";
        }
        if (g.equalsIgnoreCase("Grade 4") || g.equalsIgnoreCase("Grade 5") || g.equalsIgnoreCase("Grade 6")) {
            return "Intermediate";
        }
        if (g.equalsIgnoreCase("Grade 7") || g.equalsIgnoreCase("Grade 8") || g.equalsIgnoreCase("Grade 9")) {
            return "Senior";
        }
        return "FET";
    }

    public String computeMaskedName(String fullName) {
        if (fullName == null || fullName.isBlank()) return "Learner ***";
        String[] parts = fullName.trim().split("\\s+");
        String first = parts[0];
        String maskedFirst = first.length() > 1 ? first.charAt(0) + "***" : first + "***";
        if (parts.length > 1) {
            return maskedFirst + " " + parts[parts.length - 1].charAt(0) + ".";
        }
        return maskedFirst;
    }

    public Map<String, Object> toProfile(LmsUser u) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("uid", u.getId());
        m.put("email", u.getEmail());
        m.put("fullName", u.getFullName());
        m.put("username", u.getUsername());
        m.put("role", u.getRole());
        m.put("schoolPhase", u.getSchoolPhase());
        m.put("grade", u.getGrade());
        m.put("streamId", u.getStreamId());
        m.put("streamName", u.getStreamName());
        m.put("homeLanguageId", u.getHomeLanguageId());
        m.put("phone", u.getPhone());
        m.put("status", u.getStatus());
        m.put("mustChangePasscode", u.isMustChangePasscode());
        m.put("subjectIds", json.toStringList(u.getSubjectIdsJson()));
        m.put("teachingAssignments", json.toMapList(u.getTeachingAssignmentsJson()));
        m.put("groupIds", json.toStringList(u.getGroupIdsJson()));
        m.put("linkedParentUids", json.toStringList(u.getParentIdsJson()));
        m.put("linkedChildUids", json.toStringList(u.getChildIdsJson()));
        m.put("streakDays", u.getStreakDays());
        m.put("badges", json.toStringList(u.getBadgesJson()));
        m.put("createdAt", iso(u.getCreatedAt()));
        m.put("updatedAt", iso(u.getUpdatedAt()));
        return m;
    }

    public Map<String, Object> toDirectoryMember(LmsUser u) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", u.getId());
        m.put("authUid", u.getId());
        m.put("email", u.getEmail());
        m.put("fullName", u.getFullName());
        m.put("username", u.getUsername() != null ? u.getUsername() : "");
        m.put("role", u.getRole());
        m.put("schoolPhase", u.getSchoolPhase());
        m.put("grade", u.getGrade());
        m.put("streamId", u.getStreamId());
        m.put("streamName", u.getStreamName());
        m.put("homeLanguageId", u.getHomeLanguageId());
        m.put("status", u.getStatus());
        m.put("subjectIds", json.toStringList(u.getSubjectIdsJson()));
        m.put("teachingAssignments", json.toMapList(u.getTeachingAssignmentsJson()));
        m.put("groupIds", json.toStringList(u.getGroupIdsJson()));
        m.put("teacherIds", json.toStringList(u.getTeacherIdsJson()));
        m.put("parentIds", json.toStringList(u.getParentIdsJson()));
        m.put("childIds", json.toStringList(u.getChildIdsJson()));
        m.put("mustChangePasscode", u.isMustChangePasscode());
        m.put("streakDays", u.getStreakDays());
        m.put("badges", json.toStringList(u.getBadgesJson()));
        m.put("createdByUid", u.getCreatedByUid() != null ? u.getCreatedByUid() : "");
        m.put("createdAt", iso(u.getCreatedAt()));
        m.put("updatedAt", iso(u.getUpdatedAt()));
        return m;
    }

    public Map<String, Object> toSubject(SubjectEntity s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("name", s.getName());
        m.put("code", s.getCode());
        m.put("phase", s.getPhase());
        m.put("grades", json.toStringList(s.getGradesJson()));
        m.put("category", s.getCategory());
        m.put("isHomeLanguage", s.isHomeLanguage());
        m.put("languageLevel", s.getLanguageLevel());
        m.put("officialLanguageName", s.getOfficialLanguageName());
        m.put("learningAreas", json.toStringList(s.getLearningAreasJson()));
        m.put("topicsByGrade", json.toMap(s.getTopicsByGradeJson()));
        m.put("description", s.getDescription());
        m.put("status", s.getStatus());
        m.put("accentColor", s.getAccentColor());
        m.put("teacherUids", json.toStringList(s.getTeacherUidsJson()));
        m.put("createdAt", iso(s.getCreatedAt()));
        m.put("updatedAt", iso(s.getUpdatedAt()));
        return m;
    }

    public Map<String, Object> toGradeBundle(GradeBundleEntity b) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", b.getId());
        m.put("grade", b.getGrade());
        m.put("phase", b.getPhase());
        m.put("autoSubjectIds", json.toStringList(b.getAutoSubjectIdsJson()));
        m.put("updatedByUid", b.getUpdatedByUid() != null ? b.getUpdatedByUid() : "");
        m.put("updatedAt", iso(b.getUpdatedAt()));
        return m;
    }

    public Map<String, Object> toSubjectStream(SubjectStreamEntity s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("name", s.getName());
        m.put("grade", s.getGrade());
        m.put("phase", s.getPhase());
        m.put("compulsorySubjectIds", json.toStringList(s.getCompulsorySubjectIdsJson()));
        m.put("streamSubjectIds", json.toStringList(s.getStreamSubjectIdsJson()));
        m.put("subjectIds", json.toStringList(s.getSubjectIdsJson()));
        m.put("description", s.getDescription());
        m.put("createdByUid", s.getCreatedByUid() != null ? s.getCreatedByUid() : "");
        m.put("createdAt", iso(s.getCreatedAt()));
        m.put("updatedAt", iso(s.getUpdatedAt()));
        return m;
    }

    public Map<String, Object> toLesson(LessonEntity l) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", l.getId());
        m.put("subjectId", l.getSubjectId());
        m.put("grade", l.getGrade());
        m.put("term", l.getTerm());
        m.put("topic", l.getTopic());
        m.put("moduleTitle", l.getModuleTitle());
        m.put("title", l.getTitle());
        m.put("description", l.getDescription());
        m.put("content", l.getContent());
        m.put("materialType", l.getMaterialType());
        m.put("fileName", l.getFileName());
        m.put("fileUrl", l.getFileUrl());
        m.put("memoFileName", l.getMemoFileName());
        m.put("memoUrl", l.getMemoUrl());
        m.put("memoNotes", l.getMemoNotes());
        m.put("videoUrl", l.getVideoUrl());
        m.put("videoPlatform", l.getVideoPlatform());
        m.put("priority", l.getPriority());
        m.put("orderIndex", l.getOrderIndex());
        m.put("isPublished", l.isPublished());
        m.put("teacherUid", l.getTeacherUid() != null ? l.getTeacherUid() : "");
        m.put("teacherName", l.getTeacherName());
        m.put("groupIds", json.toStringList(l.getGroupIdsJson()));
        m.put("createdAt", iso(l.getCreatedAt()));
        m.put("updatedAt", iso(l.getUpdatedAt()));
        return m;
    }

    public Map<String, Object> toLessonProgress(LessonProgressEntity p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.getId());
        m.put("lessonId", p.getLessonId());
        m.put("subjectId", p.getSubjectId());
        m.put("learnerUid", p.getLearnerUid());
        m.put("parentUids", json.toStringList(p.getParentUidsJson()));
        m.put("completed", p.isCompleted());
        m.put("progressPercent", p.getProgressPercent());
        m.put("updatedAt", iso(p.getUpdatedAt()));
        return m;
    }

    public Map<String, Object> toTimetableSlot(TimetableSlotEntity t) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", t.getId());
        m.put("dayOfWeek", t.getDayOfWeek());
        m.put("startTime", t.getStartTime());
        m.put("endTime", t.getEndTime());
        m.put("grade", t.getGrade());
        m.put("phase", t.getPhase());
        m.put("subjectId", t.getSubjectId());
        m.put("subjectName", t.getSubjectName());
        m.put("teacherName", t.getTeacherName());
        m.put("roomOrLink", t.getRoomOrLink());
        m.put("instructions", t.getInstructions());
        m.put("groupId", t.getGroupId());
        m.put("createdByUid", t.getCreatedByUid() != null ? t.getCreatedByUid() : "");
        m.put("createdAt", iso(t.getCreatedAt()));
        return m;
    }

    public Map<String, Object> toGroup(LearningGroupEntity g) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", g.getId());
        m.put("name", g.getName());
        m.put("grade", g.getGrade());
        m.put("description", g.getDescription());
        m.put("subjectIds", json.toStringList(g.getSubjectIdsJson()));
        m.put("teacherIds", json.toStringList(g.getTeacherIdsJson()));
        m.put("learnerIds", json.toStringList(g.getLearnerIdsJson()));
        m.put("createdByUid", g.getCreatedByUid() != null ? g.getCreatedByUid() : "");
        m.put("createdAt", iso(g.getCreatedAt()));
        m.put("updatedAt", iso(g.getUpdatedAt()));
        return m;
    }

    public Map<String, Object> toAssessment(AssessmentEntity a, boolean includeAnswers) {
        List<Map<String, Object>> questions = json.toMapList(a.getQuestionsJson());
        if (!includeAnswers) {
            questions = questions.stream().map(q -> {
                Map<String, Object> copy = new LinkedHashMap<>(q);
                copy.remove("correctAnswer");
                return copy;
            }).toList();
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getId());
        m.put("title", a.getTitle());
        m.put("type", a.getType());
        m.put("term", a.getTerm());
        m.put("subjectId", a.getSubjectId());
        m.put("grade", a.getGrade());
        m.put("schoolPhase", a.getSchoolPhase());
        m.put("topic", a.getTopic());
        m.put("instructions", a.getInstructions());
        m.put("imageUrl", a.getImageUrl());
        m.put("imageName", a.getImageName());
        m.put("imageObjectPath", a.getImageObjectPath());
        m.put("imageBucket", a.getImageBucket());
        m.put("totalMarks", a.getTotalMarks());
        m.put("passMark", a.getPassMark());
        m.put("timeLimitMinutes", a.getTimeLimitMinutes());
        m.put("openDate", a.getOpenDate());
        m.put("closeDate", a.getCloseDate());
        m.put("dueDate", a.getDueDate());
        m.put("status", a.getStatus());
        m.put("aiGenerated", a.isAiGenerated());
        m.put("allowRetry", a.isAllowRetry());
        m.put("randomizeQuestions", a.isRandomizeQuestions());
        m.put("adminAcknowledged", a.isAdminAcknowledged());
        m.put("adminAcknowledgedBy", a.getAdminAcknowledgedBy());
        m.put("adminAcknowledgedAt", a.getAdminAcknowledgedAt());
        m.put("questions", questions);
        m.put("teacherUid", a.getTeacherUid() != null ? a.getTeacherUid() : "");
        m.put("teacherName", a.getTeacherName());
        m.put("groupIds", json.toStringList(a.getGroupIdsJson()));
        m.put("createdAt", iso(a.getCreatedAt()));
        m.put("updatedAt", iso(a.getUpdatedAt()));
        return m;
    }

    public Map<String, Object> toSubmission(SubmissionEntity s) {
        return toSubmission(s, true);
    }

    public Map<String, Object> toSubmission(SubmissionEntity s, boolean includeScores) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("assessmentId", s.getAssessmentId());
        m.put("assessmentTitle", s.getAssessmentTitle());
        m.put("subjectId", s.getSubjectId());
        m.put("learnerUid", s.getLearnerUid());
        m.put("learnerName", s.getLearnerName());
        m.put("parentUids", json.toStringList(s.getParentUidsJson()));
        List<Map<String, Object>> answers = json.toMapList(s.getAnswersJson());
        if (!includeScores) {
            List<Map<String, Object>> masked = new ArrayList<>();
            for (Map<String, Object> ans : answers) {
                Map<String, Object> copy = new LinkedHashMap<>(ans);
                copy.remove("marksAwarded");
                masked.add(copy);
            }
            answers = masked;
        }
        m.put("answers", answers);
        m.put("autoScore", includeScores ? s.getAutoScore() : null);
        m.put("finalScore", includeScores ? s.getFinalScore() : null);
        m.put("totalMarks", s.getTotalMarks());
        m.put("percentage", includeScores ? s.getPercentage() : null);
        m.put("fullscreenExitCount", s.getFullscreenExitCount());
        m.put("integrityFlagged", s.isIntegrityFlagged());
        m.put("status", s.getStatus());
        m.put("teacherFeedback", includeScores ? s.getTeacherFeedback() : null);
        m.put("badges", json.toStringList(s.getBadgesJson()));
        m.put("gradedByUid", s.getGradedByUid());
        m.put("submittedAt", iso(s.getSubmittedAt()));
        m.put("updatedAt", iso(s.getUpdatedAt()));
        return m;
    }

    public Map<String, Object> toAttendance(AttendanceRecordEntity a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getId());
        m.put("date", a.getDate());
        m.put("groupId", a.getGroupId());
        m.put("subjectId", a.getSubjectId());
        m.put("learnerUid", a.getLearnerUid());
        m.put("learnerName", a.getLearnerName());
        m.put("parentUids", json.toStringList(a.getParentUidsJson()));
        m.put("status", a.getStatus());
        m.put("notes", a.getNotes());
        m.put("recordedByUid", a.getRecordedByUid() != null ? a.getRecordedByUid() : "");
        m.put("createdAt", iso(a.getCreatedAt()));
        return m;
    }

    public Map<String, Object> toCalendarEvent(CalendarEventEntity e) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", e.getId());
        m.put("title", e.getTitle());
        m.put("description", e.getDescription());
        m.put("eventType", e.getEventType());
        m.put("startDate", e.getStartDate());
        m.put("endDate", e.getEndDate());
        m.put("subjectId", e.getSubjectId());
        m.put("audience", e.getAudience());
        m.put("groupIds", json.toStringList(e.getGroupIdsJson()));
        m.put("createdByUid", e.getCreatedByUid() != null ? e.getCreatedByUid() : "");
        m.put("createdAt", iso(e.getCreatedAt()));
        return m;
    }

    public Map<String, Object> toAnnouncement(AnnouncementEntity a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getId());
        m.put("title", a.getTitle());
        m.put("body", a.getBody());
        m.put("category", a.getCategory());
        m.put("imageUrl", a.getImageUrl());
        m.put("attachmentName", a.getAttachmentName());
        m.put("targetAudience", a.getTargetAudience());
        m.put("groupIds", json.toStringList(a.getGroupIdsJson()));
        m.put("publishDate", a.getPublishDate());
        m.put("expiryDate", a.getExpiryDate());
        m.put("pinned", a.isPinned());
        m.put("authorUid", a.getAuthorUid() != null ? a.getAuthorUid() : "");
        m.put("authorName", a.getAuthorName());
        m.put("createdAt", iso(a.getCreatedAt()));
        return m;
    }

    public Map<String, Object> toFee(FeeRecordEntity f) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", f.getId());
        m.put("learnerUid", f.getLearnerUid());
        m.put("learnerName", f.getLearnerName());
        m.put("parentUids", json.toStringList(f.getParentUidsJson()));
        m.put("amountZar", f.getAmountZar());
        m.put("description", f.getDescription());
        m.put("dueDate", f.getDueDate());
        m.put("status", f.getStatus());
        m.put("message", f.getMessage());
        m.put("createdByUid", f.getCreatedByUid() != null ? f.getCreatedByUid() : "");
        m.put("createdAt", iso(f.getCreatedAt()));
        m.put("updatedAt", iso(f.getUpdatedAt()));
        return m;
    }

    public Map<String, Object> toNotification(NotificationEntity n) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", n.getId());
        m.put("recipientUid", n.getRecipientUid());
        m.put("title", n.getTitle());
        m.put("body", n.getBody());
        m.put("type", n.getType());
        m.put("read", n.isRead());
        m.put("linkTab", n.getLinkTab());
        m.put("createdByUid", n.getCreatedByUid() != null ? n.getCreatedByUid() : "");
        m.put("createdAt", iso(n.getCreatedAt()));
        return m;
    }

    public Map<String, Object> toChatRoom(ChatRoomEntity r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("name", r.getName());
        m.put("type", r.getType());
        m.put("subjectId", r.getSubjectId());
        m.put("participantUids", json.toStringList(r.getParticipantUidsJson()));
        m.put("isLocked", r.isLocked());
        m.put("createdByUid", r.getCreatedByUid() != null ? r.getCreatedByUid() : "");
        m.put("createdAt", iso(r.getCreatedAt()));
        m.put("updatedAt", iso(r.getUpdatedAt()));
        return m;
    }

    public Map<String, Object> toChatMessage(ChatMessageEntity msg) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", msg.getId());
        m.put("senderUid", msg.getSenderUid());
        m.put("senderName", msg.getSenderName());
        m.put("senderRole", msg.getSenderRole());
        m.put("text", msg.getText());
        m.put("attachmentUrl", msg.getAttachmentUrl());
        m.put("attachmentName", msg.getAttachmentName());
        m.put("attachmentKind", msg.getAttachmentKind());
        m.put("attachmentMime", msg.getAttachmentMime());
        m.put("replyToId", msg.getReplyToId());
        m.put("replyToSender", msg.getReplyToSender());
        m.put("replyToText", msg.getReplyToText());
        m.put("reactions", json.toMap(msg.getReactionsJson()));
        m.put("deleted", msg.isDeleted());
        m.put("deletedByUid", msg.getDeletedByUid());
        m.put("edited", msg.isEdited());
        m.put("editedAt", iso(msg.getEditedAt()));
        m.put("flagged", msg.isFlagged());
        m.put("flagReason", msg.getFlagReason());
        m.put("moderationStatus", msg.getModerationStatus());
        m.put("createdAt", iso(msg.getCreatedAt()));
        return m;
    }

    public Map<String, Object> toAiReport(AiReportEntity r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("targetType", r.getTargetType());
        m.put("targetUid", r.getTargetUid());
        m.put("targetName", r.getTargetName());
        m.put("parentUids", json.toStringList(r.getParentUidsJson()));
        m.put("subjectId", r.getSubjectId());
        m.put("statusLabel", r.getStatusLabel());
        m.put("summary", r.getSummary());
        m.put("recommendations", json.toStringList(r.getRecommendationsJson()));
        m.put("approvedForParent", r.isApprovedForParent());
        m.put("generatedByUid", r.getGeneratedByUid() != null ? r.getGeneratedByUid() : "");
        m.put("createdAt", iso(r.getCreatedAt()));
        m.put("updatedAt", iso(r.getUpdatedAt()));
        return m;
    }

    public Map<String, Object> toStudyPlanItem(StudyPlanItemEntity s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("learnerUid", s.getLearnerUid());
        m.put("title", s.getTitle());
        m.put("subjectId", s.getSubjectId());
        m.put("dueDate", s.getDueDate());
        m.put("priority", s.getPriority());
        m.put("completed", s.isCompleted());
        m.put("createdAt", iso(s.getCreatedAt()));
        return m;
    }

    public Map<String, Object> toLeaderboard(LeaderboardEntryEntity e) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", e.getId());
        m.put("subjectId", e.getSubjectId());
        m.put("grade", e.getGrade());
        m.put("learnerUid", e.getLearnerUid());
        m.put("maskedName", e.getMaskedName());
        m.put("averageScore", e.getAverageScore());
        m.put("assessmentsCount", e.getAssessmentsCount());
        m.put("updatedAt", iso(e.getUpdatedAt()));
        return m;
    }

    public Map<String, Object> toAuditLog(AuditLogEntity a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getId());
        m.put("actorUid", a.getActorUid());
        m.put("actorName", a.getActorName());
        m.put("action", a.getAction());
        m.put("target", a.getTarget());
        m.put("details", a.getDetails());
        m.put("createdAt", iso(a.getCreatedAt()));
        return m;
    }

    public Map<String, Object> toParentFeedback(ParentFeedbackEntity f) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", f.getId());
        m.put("parentUid", f.getParentUid());
        m.put("parentName", f.getParentName());
        m.put("childUid", f.getChildUid());
        m.put("childName", f.getChildName());
        m.put("satisfaction", f.getSatisfaction());
        m.put("comment", f.getComment());
        m.put("createdAt", iso(f.getCreatedAt()));
        return m;
    }

    public Map<String, Object> getCurriculumConfig() {
        return settingRepo.findById("curriculum_config")
                .map(s -> json.toMap(s.getSettingValue()))
                .filter(m -> !m.isEmpty())
                .orElseGet(this::defaultCurriculumConfig);
    }

    public Map<String, Object> getModerationConfig() {
        return settingRepo.findById("moderation_config")
                .map(s -> json.toMap(s.getSettingValue()))
                .filter(m -> !m.isEmpty())
                .orElseGet(this::defaultModerationConfig);
    }

    public Map<String, Object> getMaintenanceConfig() {
        return settingRepo.findById("maintenance_config")
                .map(s -> json.toMap(s.getSettingValue()))
                .filter(m -> !m.isEmpty())
                .orElseGet(this::defaultMaintenanceConfig);
    }

    public Map<String, Object> saveMaintenanceConfig(Map<String, Object> req, String actorUid) {
        Map<String, Object> copy = new LinkedHashMap<>(defaultMaintenanceConfig());
        if (req != null) {
            copy.putAll(req);
        }
        copy.put("enabled", Boolean.TRUE.equals(copy.get("enabled")));
        copy.put("allowAdminBypass", !Boolean.FALSE.equals(copy.get("allowAdminBypass")));
        Object rawPages = copy.get("targetPages");
        List<String> normalizedPages = new ArrayList<>();
        if (rawPages instanceof Collection<?> col) {
            for (Object item : col) {
                if (item != null && !item.toString().trim().isEmpty()) {
                    normalizedPages.add(item.toString().trim().toLowerCase(Locale.ROOT));
                }
            }
        }
        if (normalizedPages.isEmpty() || normalizedPages.contains("all")) {
            normalizedPages = List.of("all");
        }
        copy.put("targetPages", normalizedPages);
        copy.put("updatedByUid", actorUid);
        copy.put("updatedAt", Instant.now().toString());
        settingRepo.save(new PortalSettingEntity("maintenance_config", json.toJson(copy)));
        return copy;
    }

    public Map<String, Object> getTermReportsMeta() {
        return settingRepo.findById("term_reports_meta")
                .map(s -> json.toMap(s.getSettingValue()))
                .orElseGet(LinkedHashMap::new);
    }

    public Map<String, Object> saveTermReportMeta(
            String term,
            String learnerUid,
            boolean participationBadge,
            String remark,
            String actorUid
    ) {
        Map<String, Object> all = new LinkedHashMap<>(getTermReportsMeta());
        String key = term.trim() + "::" + learnerUid.trim();
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("term", term.trim());
        entry.put("learnerUid", learnerUid.trim());
        entry.put("participationBadge", participationBadge);
        entry.put("remark", remark != null ? remark.trim() : "");
        entry.put("updatedByUid", actorUid);
        entry.put("updatedAt", Instant.now().toString());
        all.put(key, entry);
        settingRepo.save(new PortalSettingEntity("term_reports_meta", json.toJson(all)));
        return entry;
    }

    public Map<String, Object> getTermReportsConfig() {
        return settingRepo.findById("term_reports_config")
                .map(s -> json.toMap(s.getSettingValue()))
                .filter(m -> !m.isEmpty())
                .orElseGet(() -> {
                    Map<String, Object> def = new LinkedHashMap<>();
                    def.put("enabledByTerm", new LinkedHashMap<String, Object>());
                    def.put("updatedByUid", "system");
                    return def;
                });
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> saveTermReportVisibility(String term, boolean enabled, String actorUid) {
        Map<String, Object> current = new LinkedHashMap<>(getTermReportsConfig());
        Map<String, Object> enabledByTerm = new LinkedHashMap<>();
        Object rawMap = current.get("enabledByTerm");
        if (rawMap instanceof Map<?, ?> m) {
            m.forEach((k, v) -> {
                if (k != null) enabledByTerm.put(String.valueOf(k), Boolean.TRUE.equals(v));
            });
        }
        enabledByTerm.put(term.trim(), enabled);
        current.put("enabledByTerm", enabledByTerm);
        current.put("updatedByUid", actorUid);
        current.put("updatedAt", Instant.now().toString());
        settingRepo.save(new PortalSettingEntity("term_reports_config", json.toJson(current)));
        return current;
    }

    public boolean teacherTeachesLearner(LmsUser teacher, LmsUser learner) {
        if (teacher == null || learner == null) return false;
        if ("admin".equalsIgnoreCase(teacher.getRole())) return true;
        String teacherId = teacher.getId();

        // Explicit teacher link on learner
        List<String> learnerTeachers = json.toStringList(learner.getTeacherIdsJson());
        if (teacherId != null && learnerTeachers.contains(teacherId)) return true;

        // Shared learning group
        Set<String> teacherGroups = new HashSet<>(json.toStringList(teacher.getGroupIdsJson()));
        List<String> learnerGroups = json.toStringList(learner.getGroupIdsJson());
        for (String gid : learnerGroups) {
            if (gid != null && !gid.isBlank() && teacherGroups.contains(gid)) {
                return true;
            }
        }

        // Teaching assignment match (grade + subjectId or homeLanguageId)
        Set<String> learnerSubjs = new HashSet<>(json.toStringList(learner.getSubjectIdsJson()));
        if (learner.getHomeLanguageId() != null && !learner.getHomeLanguageId().isBlank()) {
            learnerSubjs.add(learner.getHomeLanguageId());
        }
        String learnerGrade = learner.getGrade() != null ? learner.getGrade().trim() : "";
        List<Map<String, Object>> assignments = json.toMapList(teacher.getTeachingAssignmentsJson());
        for (Map<String, Object> a : assignments) {
            String ag = a.get("grade") != null ? String.valueOf(a.get("grade")).trim() : "";
            String as = a.get("subjectId") != null ? String.valueOf(a.get("subjectId")).trim() : "";
            if (!ag.isEmpty() && ag.equalsIgnoreCase(learnerGrade) && !as.isEmpty() && learnerSubjs.contains(as)) {
                return true;
            }
        }
        return false;
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> getStudyToolsLibrary() {
        Map<String, Object> raw = settingRepo.findById("study_tools_library")
                .map(s -> json.toMap(s.getSettingValue()))
                .orElseGet(LinkedHashMap::new);
        Map<String, Object> normalized = new LinkedHashMap<>();
        normalized.put("flashcards", raw.get("flashcards") instanceof List<?> ? raw.get("flashcards") : new ArrayList<>());
        normalized.put("workedExamples", raw.get("workedExamples") instanceof List<?> ? raw.get("workedExamples") : new ArrayList<>());
        normalized.put("glossary", raw.get("glossary") instanceof List<?> ? raw.get("glossary") : new ArrayList<>());
        return normalized;
    }

    /**
     * Filters study tools so learners only see:
     * 1) items they created themselves,
     * 2) official admin-created items, and
     * 3) items created by their subject teacher(s).
     * Teachers see admin items, their own items, other staff items, and items created by learners they teach.
     * Admins see everything.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> getStudyToolsLibraryForUser(
            LmsUser viewer,
            List<LmsUser> allUsers,
            List<SubjectEntity> allSubjects
    ) {
        Map<String, Object> full = getStudyToolsLibrary();
        if (viewer == null || "admin".equalsIgnoreCase(viewer.getRole())) {
            return full;
        }
        Map<String, LmsUser> usersById = new HashMap<>();
        for (LmsUser u : allUsers) {
            if (u.getId() != null) usersById.put(u.getId(), u);
        }
        Map<String, SubjectEntity> subjectsById = new HashMap<>();
        Map<String, SubjectEntity> subjectsByNameLower = new HashMap<>();
        for (SubjectEntity s : allSubjects) {
            if (s.getId() != null) subjectsById.put(s.getId(), s);
            if (s.getName() != null && !s.getName().isBlank()) {
                subjectsByNameLower.put(s.getName().trim().toLowerCase(Locale.ROOT), s);
            }
        }
        Map<String, Object> filtered = new LinkedHashMap<>();
        for (String kind : List.of("flashcards", "workedExamples", "glossary")) {
            List<Map<String, Object>> out = new ArrayList<>();
            Object rawListObj = full.get(kind);
            if (rawListObj instanceof List<?> rawList) {
                for (Object entry : rawList) {
                    if (!(entry instanceof Map<?, ?> em)) continue;
                    Map<String, Object> copy = new LinkedHashMap<>((Map<String, Object>) em);
                    if (canViewerAccessStudyToolItem(viewer, copy, usersById, subjectsById, subjectsByNameLower)) {
                        out.add(copy);
                    }
                }
            }
            filtered.put(kind, out);
        }
        return filtered;
    }

    private boolean canViewerAccessStudyToolItem(
            LmsUser viewer,
            Map<String, Object> item,
            Map<String, LmsUser> usersById,
            Map<String, SubjectEntity> subjectsById,
            Map<String, SubjectEntity> subjectsByNameLower
    ) {
        String viewerId = viewer.getId() != null ? viewer.getId() : "";
        String viewerRole = viewer.getRole() != null ? viewer.getRole().trim().toLowerCase(Locale.ROOT) : "";
        String creatorUid = String.valueOf(item.getOrDefault("createdByUid", "")).trim();
        String creatorRole = String.valueOf(item.getOrDefault("createdByRole", "")).trim().toLowerCase(Locale.ROOT);

        if ("admin".equals(viewerRole)) return true;
        if (!creatorUid.isEmpty() && creatorUid.equals(viewerId)) return true;
        if ("admin".equals(creatorRole)) return true;

        if ("teacher".equals(viewerRole)) {
            if ("teacher".equals(creatorRole)) return true;
            if ("learner".equals(creatorRole)) {
                LmsUser creator = usersById.get(creatorUid);
                return creator != null && teacherTeachesLearner(viewer, creator);
            }
            return false;
        }

        if ("learner".equals(viewerRole)) {
            // Learners can only see their own items, admin items, or items created by their subject teacher
            if (!"teacher".equals(creatorRole)) return false;
            LmsUser teacher = usersById.get(creatorUid);
            if (teacher == null) return false;
            return isSubjectTeacherForLearnerItem(teacher, viewer, item, subjectsById, subjectsByNameLower);
        }

        return false;
    }

    private boolean isSubjectTeacherForLearnerItem(
            LmsUser teacher,
            LmsUser learner,
            Map<String, Object> item,
            Map<String, SubjectEntity> subjectsById,
            Map<String, SubjectEntity> subjectsByNameLower
    ) {
        Set<String> learnerSubjectIds = new HashSet<>(json.toStringList(learner.getSubjectIdsJson()));
        if (learner.getHomeLanguageId() != null && !learner.getHomeLanguageId().isBlank()) {
            learnerSubjectIds.add(learner.getHomeLanguageId().trim());
        }

        String itemSubjectId = String.valueOf(item.getOrDefault("subjectId", "")).trim();
        String itemSubjectName = String.valueOf(item.getOrDefault("subject", "")).trim().toLowerCase(Locale.ROOT);

        SubjectEntity resolvedSubject = null;
        if (!itemSubjectId.isEmpty()) {
            resolvedSubject = subjectsById.get(itemSubjectId);
        }
        if (resolvedSubject == null && !itemSubjectName.isEmpty()) {
            resolvedSubject = subjectsByNameLower.get(itemSubjectName);
        }

        // If the learner has enrolled subjects and the item targets a specific CAPS subject the learner does not take, exclude it
        if (resolvedSubject != null && !learnerSubjectIds.isEmpty() && !learnerSubjectIds.contains(resolvedSubject.getId())) {
            return false;
        }

        // Check if this teacher teaches the specific subject for this learner
        if (resolvedSubject != null) {
            String targetSubjId = resolvedSubject.getId();
            List<String> subjectTeachers = json.toStringList(resolvedSubject.getTeacherUidsJson());
            if (teacher.getId() != null && subjectTeachers.contains(teacher.getId())) {
                return true;
            }
            String learnerGrade = learner.getGrade() != null ? learner.getGrade().trim() : "";
            for (Map<String, Object> a : json.toMapList(teacher.getTeachingAssignmentsJson())) {
                String ag = a.get("grade") != null ? String.valueOf(a.get("grade")).trim() : "";
                String as = a.get("subjectId") != null ? String.valueOf(a.get("subjectId")).trim() : "";
                if (!ag.isEmpty() && ag.equalsIgnoreCase(learnerGrade) && targetSubjId.equals(as)) {
                    return true;
                }
            }
        }

        // Fall back to direct learner-teacher link or shared learning group / teaching assignment
        return teacherTeachesLearner(teacher, learner);
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> addStudyToolItem(
            String kind,
            Map<String, Object> item,
            String creatorUid,
            String creatorName,
            String creatorRole
    ) {
        String safeKind = normalizeStudyToolKind(kind);
        Map<String, Object> lib = new LinkedHashMap<>(getStudyToolsLibrary());
        List<Map<String, Object>> list = new ArrayList<>();
        Object existing = lib.get(safeKind);
        if (existing instanceof List<?> rawList) {
            for (Object entry : rawList) {
                if (entry instanceof Map<?, ?> em) {
                    list.add(new LinkedHashMap<>((Map<String, Object>) em));
                }
            }
        }
        Map<String, Object> saved = new LinkedHashMap<>(item);
        String prefix = "flashcards".equals(safeKind) ? "fc" : "workedExamples".equals(safeKind) ? "we" : "gl";
        saved.put("id", newId(prefix));
        saved.put("createdByUid", creatorUid);
        saved.put("createdByName", creatorName);
        saved.put("createdByRole", creatorRole);
        saved.put("createdAt", Instant.now().toString());
        saved.put("custom", true);
        list.add(0, saved);
        lib.put(safeKind, list);
        settingRepo.save(new PortalSettingEntity("study_tools_library", json.toJson(lib)));
        return saved;
    }

    /**
     * Delete rules:
     * - Admin-created items can ONLY be deleted by an admin.
     * - Student-created and teacher-created items can be deleted by their creator or an admin.
     * Returns "deleted", "admin_only", "forbidden", or "not_found".
     */
    @SuppressWarnings("unchecked")
    public String deleteStudyToolItem(String kind, String itemId, String actorUid, String actorRole) {
        String safeKind = normalizeStudyToolKind(kind);
        Map<String, Object> lib = new LinkedHashMap<>(getStudyToolsLibrary());
        List<Map<String, Object>> list = new ArrayList<>();
        Object existing = lib.get(safeKind);
        boolean isAdminActor = "admin".equalsIgnoreCase(actorRole);
        String status = "not_found";
        if (existing instanceof List<?> rawList) {
            for (Object entry : rawList) {
                if (!(entry instanceof Map<?, ?> em)) continue;
                Map<String, Object> copy = new LinkedHashMap<>((Map<String, Object>) em);
                String id = String.valueOf(copy.getOrDefault("id", ""));
                if (id.equals(itemId)) {
                    String owner = String.valueOf(copy.getOrDefault("createdByUid", ""));
                    String creatorRole = String.valueOf(copy.getOrDefault("createdByRole", ""));
                    if ("admin".equalsIgnoreCase(creatorRole) && !isAdminActor) {
                        status = "admin_only";
                        list.add(copy);
                        continue;
                    }
                    if (isAdminActor || (!owner.isEmpty() && owner.equals(actorUid))) {
                        status = "deleted";
                        continue;
                    }
                    status = "forbidden";
                }
                list.add(copy);
            }
        }
        if ("deleted".equals(status)) {
            lib.put(safeKind, list);
            settingRepo.save(new PortalSettingEntity("study_tools_library", json.toJson(lib)));
        }
        return status;
    }

    private String normalizeStudyToolKind(String kind) {
        if (kind == null) return "flashcards";
        return switch (kind.trim()) {
            case "workedExamples", "worked_examples", "worked" -> "workedExamples";
            case "glossary" -> "glossary";
            default -> "flashcards";
        };
    }

    private Map<String, Object> defaultCurriculumConfig() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", "curriculum-default");
        m.put("activeTerm", "Term 1");
        m.put("terms", List.of(
                Map.of("name", "Term 1", "startDate", "2026-01-14", "endDate", "2026-03-27"),
                Map.of("name", "Term 2", "startDate", "2026-04-08", "endDate", "2026-06-26"),
                Map.of("name", "Term 3", "startDate", "2026-07-21", "endDate", "2026-09-23"),
                Map.of("name", "Term 4", "startDate", "2026-10-05", "endDate", "2026-12-09")
        ));
        m.put("enabledLanguages", List.of(
                Map.of("name", "English", "code", "ENG", "hlEnabled", true, "falEnabled", true),
                Map.of("name", "isiZulu", "code", "ZUL", "hlEnabled", true, "falEnabled", true),
                Map.of("name", "Sesotho", "code", "SOT", "hlEnabled", true, "falEnabled", true),
                Map.of("name", "Sepedi", "code", "SEP", "hlEnabled", true, "falEnabled", true),
                Map.of("name", "Afrikaans", "code", "AFR", "hlEnabled", true, "falEnabled", true)
        ));
        m.put("updatedByUid", "system");
        return m;
    }

    private Map<String, Object> defaultModerationConfig() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("allowAiAnalysis", true);
        m.put("enableTeacherAiReports", true);
        m.put("enableLearnerAiInsights", true);
        m.put("enableParentAiReports", true);
        m.put("requireAdminApprovalForParentAi", true);
        m.put("enableAiChatModeration", true);
        m.put("enableLeaderboards", true);
        m.put("allowLearnerChatImages", true);
        m.put("blockedWords", List.of("stupid", "idiot", "hate"));
        m.put("updatedByUid", "system");
        return m;
    }

    private Map<String, Object> defaultMaintenanceConfig() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("enabled", false);
        m.put("title", "Scheduled Portal Maintenance");
        m.put("reason", "System & Curriculum Upgrade");
        m.put("message", "The Ithuteng Extra Lessons learning portal is temporarily paused while our Administrator completes scheduled curriculum updates and storage optimization. All learner marks, lessons, and study files remain safe.");
        m.put("estimatedEnd", "");
        m.put("contactEmail", "admin@ithuteng.co.za");
        m.put("contactPhone", "Lawley 2 Campus Office");
        m.put("allowAdminBypass", true);
        m.put("targetPages", List.of("all"));
        m.put("updatedByUid", "system");
        return m;
    }

    private static String iso(Instant instant) {
        return instant != null ? instant.toString() : null;
    }
}
