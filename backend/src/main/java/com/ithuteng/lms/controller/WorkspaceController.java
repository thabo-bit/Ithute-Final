package com.ithuteng.lms.controller;

import com.ithuteng.lms.config.JsonHelper;
import com.ithuteng.lms.exception.ApiException;
import com.ithuteng.lms.model.*;
import com.ithuteng.lms.repository.*;
import com.ithuteng.lms.security.JwtPrincipal;
import com.ithuteng.lms.service.AnalyticsService;
import com.ithuteng.lms.service.PortalMapperService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api")
public class WorkspaceController {

    private final LmsUserRepository userRepo;
    private final SubjectRepository subjectRepo;
    private final GradeBundleRepository bundleRepo;
    private final SubjectStreamRepository streamRepo;
    private final TimetableSlotRepository timetableRepo;
    private final LearningGroupRepository groupRepo;
    private final LessonRepository lessonRepo;
    private final LessonProgressRepository progressRepo;
    private final AssessmentRepository assessmentRepo;
    private final SubmissionRepository submissionRepo;
    private final AttendanceRecordRepository attendanceRepo;
    private final CalendarEventRepository eventRepo;
    private final AnnouncementRepository announcementRepo;
    private final FeeRecordRepository feeRepo;
    private final NotificationRepository notificationRepo;
    private final ChatRoomRepository chatRoomRepo;
    private final AiReportRepository aiReportRepo;
    private final StudyPlanItemRepository studyPlanRepo;
    private final LeaderboardEntryRepository leaderboardRepo;
    private final AuditLogRepository auditLogRepo;
    private final ParentFeedbackRepository feedbackRepo;
    private final JsonHelper json;
    private final PortalMapperService mapper;
    private final AnalyticsService analyticsService;

    public WorkspaceController(
            LmsUserRepository userRepo,
            SubjectRepository subjectRepo,
            GradeBundleRepository bundleRepo,
            SubjectStreamRepository streamRepo,
            TimetableSlotRepository timetableRepo,
            LearningGroupRepository groupRepo,
            LessonRepository lessonRepo,
            LessonProgressRepository progressRepo,
            AssessmentRepository assessmentRepo,
            SubmissionRepository submissionRepo,
            AttendanceRecordRepository attendanceRepo,
            CalendarEventRepository eventRepo,
            AnnouncementRepository announcementRepo,
            FeeRecordRepository feeRepo,
            NotificationRepository notificationRepo,
            ChatRoomRepository chatRoomRepo,
            AiReportRepository aiReportRepo,
            StudyPlanItemRepository studyPlanRepo,
            LeaderboardEntryRepository leaderboardRepo,
            AuditLogRepository auditLogRepo,
            ParentFeedbackRepository feedbackRepo,
            JsonHelper json,
            PortalMapperService mapper,
            AnalyticsService analyticsService
    ) {
        this.userRepo = userRepo;
        this.subjectRepo = subjectRepo;
        this.bundleRepo = bundleRepo;
        this.streamRepo = streamRepo;
        this.timetableRepo = timetableRepo;
        this.groupRepo = groupRepo;
        this.lessonRepo = lessonRepo;
        this.progressRepo = progressRepo;
        this.assessmentRepo = assessmentRepo;
        this.submissionRepo = submissionRepo;
        this.attendanceRepo = attendanceRepo;
        this.eventRepo = eventRepo;
        this.announcementRepo = announcementRepo;
        this.feeRepo = feeRepo;
        this.notificationRepo = notificationRepo;
        this.chatRoomRepo = chatRoomRepo;
        this.aiReportRepo = aiReportRepo;
        this.studyPlanRepo = studyPlanRepo;
        this.leaderboardRepo = leaderboardRepo;
        this.auditLogRepo = auditLogRepo;
        this.feedbackRepo = feedbackRepo;
        this.json = json;
        this.mapper = mapper;
        this.analyticsService = analyticsService;
    }

    @GetMapping("/workspace")
    public ResponseEntity<Map<String, Object>> workspace(@AuthenticationPrincipal JwtPrincipal principal) {
        LmsUser me = userRepo.findById(principal.uid())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User profile not found."));
        String role = me.getRole().toLowerCase();
        boolean isStaff = "admin".equals(role) || "teacher".equals(role);
        boolean isAdmin = "admin".equals(role);
        boolean isTeacher = "teacher".equals(role);
        List<LmsUser> allUsers = userRepo.findAllByOrderByFullNameAsc();

        Set<String> childIds = new HashSet<>(json.toStringList(me.getChildIdsJson()));
        if ("parent".equals(role)) {
            for (LmsUser u : allUsers) {
                if ("learner".equalsIgnoreCase(u.getRole())
                        && json.toStringList(u.getParentIdsJson()).contains(me.getId())) {
                    childIds.add(u.getId());
                }
            }
        }

        List<Map<String, Object>> directory = isStaff
                ? allUsers.stream().map(mapper::toDirectoryMember).toList()
                : allUsers.stream()
                        .filter(u -> u.getId().equals(me.getId())
                                || childIds.contains(u.getId())
                                || "teacher".equalsIgnoreCase(u.getRole()))
                        .map(mapper::toDirectoryMember)
                        .toList();

        List<AssessmentEntity> allAssessments = assessmentRepo.findAllByOrderByCreatedAtDesc();
        Set<String> teacherAssessmentIds = new HashSet<>();
        if (isTeacher) {
            for (AssessmentEntity a : allAssessments) {
                if (me.getId().equals(a.getTeacherUid())) {
                    teacherAssessmentIds.add(a.getId());
                }
            }
        }

        List<Map<String, Object>> assessments = allAssessments.stream()
                .filter(a -> isAdmin
                        || (isTeacher && me.getId().equals(a.getTeacherUid()))
                        || (!isStaff && "published".equalsIgnoreCase(a.getStatus())))
                .map(a -> mapper.toAssessment(a, isStaff))
                .toList();

        List<Map<String, Object>> submissions = submissionRepo.findAllByOrderBySubmittedAtDesc().stream()
                .filter(s -> isAdmin
                        || (isTeacher && teacherAssessmentIds.contains(s.getAssessmentId()))
                        || (!isStaff && (me.getId().equals(s.getLearnerUid())
                                || childIds.contains(s.getLearnerUid())
                                || json.toStringList(s.getParentUidsJson()).contains(me.getId()))))
                .map(s -> mapper.toSubmission(s, isStaff || "marked".equalsIgnoreCase(s.getStatus())))
                .toList();

        List<Map<String, Object>> attendance = attendanceRepo.findAllByOrderByDateDescCreatedAtDesc().stream()
                .filter(a -> isStaff
                        || me.getId().equals(a.getLearnerUid())
                        || childIds.contains(a.getLearnerUid())
                        || json.toStringList(a.getParentUidsJson()).contains(me.getId()))
                .map(mapper::toAttendance)
                .toList();

        List<Map<String, Object>> fees = feeRepo.findAllByOrderByCreatedAtDesc().stream()
                .filter(f -> "admin".equals(role)
                        || me.getId().equals(f.getLearnerUid())
                        || childIds.contains(f.getLearnerUid())
                        || json.toStringList(f.getParentUidsJson()).contains(me.getId()))
                .map(mapper::toFee)
                .toList();

        List<Map<String, Object>> progress = (isStaff
                ? progressRepo.findAll()
                : progressRepo.findByLearnerUid(me.getId()))
                .stream().map(mapper::toLessonProgress).toList();

        List<Map<String, Object>> aiReports = aiReportRepo.findAllByOrderByCreatedAtDesc().stream()
                .filter(r -> isStaff
                        || me.getId().equals(r.getTargetUid())
                        || (r.isApprovedForParent() && (childIds.contains(r.getTargetUid())
                                || json.toStringList(r.getParentUidsJson()).contains(me.getId()))))
                .map(mapper::toAiReport)
                .toList();

        List<Map<String, Object>> studyPlan = (isStaff
                ? studyPlanRepo.findAllByOrderByDueDateAsc()
                : studyPlanRepo.findByLearnerUidOrderByDueDateAsc(me.getId()))
                .stream().map(mapper::toStudyPlanItem).toList();

        List<Map<String, Object>> parentFeedback = (isStaff
                ? feedbackRepo.findAllByOrderByCreatedAtDesc()
                : feedbackRepo.findByParentUidOrderByCreatedAtDesc(me.getId()))
                .stream().map(mapper::toParentFeedback).toList();

        List<Map<String, Object>> auditLogs = "admin".equals(role)
                ? auditLogRepo.findTop150ByOrderByCreatedAtDesc().stream().map(mapper::toAuditLog).toList()
                : List.of();

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("profile", mapper.toProfile(me));
        payload.put("subjects", subjectRepo.findAllByOrderByNameAsc().stream().map(mapper::toSubject).toList());
        payload.put("gradeBundles", bundleRepo.findAll().stream().map(mapper::toGradeBundle).toList());
        payload.put("subjectStreams", streamRepo.findAllByOrderByGradeAscNameAsc().stream().map(mapper::toSubjectStream).toList());
        payload.put("curriculumConfig", mapper.getCurriculumConfig());
        payload.put("moderationConfig", mapper.getModerationConfig());
        payload.put("maintenanceConfig", mapper.getMaintenanceConfig());
        payload.put("timetableSlots", timetableRepo.findAllByOrderByDayOfWeekAscStartTimeAsc().stream().map(mapper::toTimetableSlot).toList());
        payload.put("directory", directory);
        payload.put("groups", groupRepo.findAllByOrderByGradeAscNameAsc().stream().map(mapper::toGroup).toList());
        payload.put("lessons", lessonRepo.findAllByOrderByOrderIndexAscCreatedAtDesc().stream()
                .filter(l -> isStaff || l.isPublished())
                .map(mapper::toLesson).toList());
        payload.put("lessonProgress", progress);
        payload.put("assessments", assessments);
        payload.put("submissions", submissions);
        payload.put("attendance", attendance);
        payload.put("events", eventRepo.findAllByOrderByStartDateAsc().stream().map(mapper::toCalendarEvent).toList());
        payload.put("announcements", announcementRepo.findAllByOrderByPinnedDescCreatedAtDesc().stream().map(mapper::toAnnouncement).toList());
        payload.put("fees", fees);
        payload.put("notifications", notificationRepo.findByRecipientUidOrderByCreatedAtDesc(me.getId()).stream()
                .map(mapper::toNotification).toList());
        payload.put("chatRooms", chatRoomRepo.findAllByOrderByCreatedAtDesc().stream().map(mapper::toChatRoom).toList());
        payload.put("aiReports", aiReports);
        payload.put("studyPlan", studyPlan);
        payload.put("leaderboard", leaderboardRepo.findAllByOrderByAverageScoreDesc().stream().map(mapper::toLeaderboard).toList());
        payload.put("auditLogs", auditLogs);
        payload.put("parentFeedback", parentFeedback);
        payload.put("termReportsMeta", mapper.getTermReportsMeta());
        payload.put("termReportsConfig", mapper.getTermReportsConfig());
        List<SubjectEntity> allSubjects = subjectRepo.findAllByOrderByNameAsc();
        payload.put("studyToolsLibrary", mapper.getStudyToolsLibraryForUser(me, allUsers, allSubjects));

        return ResponseEntity.ok(payload);
    }

    @PostMapping("/study-tools")
    public ResponseEntity<Map<String, Object>> addStudyToolItem(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        String kind = nonEmpty(req.get("kind"), "flashcards");
        Object rawItem = req.get("item");
        if (!(rawItem instanceof Map<?, ?> itemMap)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Study tool item payload is required.");
        }
        @SuppressWarnings("unchecked")
        Map<String, Object> item = new LinkedHashMap<>((Map<String, Object>) itemMap);
        Map<String, Object> saved = mapper.addStudyToolItem(
                kind,
                item,
                principal.uid(),
                principal.fullName(),
                principal.role()
        );
        return ResponseEntity.ok(saved);
    }

    @DeleteMapping("/study-tools/{kind}/{id}")
    public ResponseEntity<Map<String, Object>> deleteStudyToolItem(
            @PathVariable String kind,
            @PathVariable String id,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        String status = mapper.deleteStudyToolItem(kind, id, principal.uid(), principal.role());
        if ("admin_only".equals(status)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only an administrator can delete admin-created study items.");
        }
        if ("forbidden".equals(status)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only delete study items you created.");
        }
        if (!"deleted".equals(status)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Study item not found.");
        }
        return ResponseEntity.ok(Map.of("ok", true, "id", id));
    }

    @PutMapping("/maintenance-config")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> saveMaintenanceConfig(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        return ResponseEntity.ok(mapper.saveMaintenanceConfig(req, principal.uid()));
    }

    // --- Timetable ---
    @PostMapping("/timetable-slots")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> createSlot(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        TimetableSlotEntity s = new TimetableSlotEntity();
        s.setId(mapper.newId("slot"));
        s.setDayOfWeek(nonEmpty(req.get("dayOfWeek"), "Monday"));
        s.setStartTime(nonEmpty(req.get("startTime"), "14:00"));
        s.setEndTime(nonEmpty(req.get("endTime"), "15:00"));
        s.setGrade(nonEmpty(req.get("grade"), "Grade 10"));
        s.setPhase(nonEmpty(req.get("phase"), mapper.getPhaseForGrade(s.getGrade())));
        s.setSubjectId(str(req.get("subjectId")));
        s.setSubjectName(nullable(req.get("subjectName")));
        s.setTeacherName(nullable(req.get("teacherName")));
        s.setRoomOrLink(nullable(req.get("roomOrLink")));
        s.setInstructions(nullable(req.get("instructions")));
        s.setGroupId(nullable(req.get("groupId")));
        s.setCreatedByUid(principal.uid());
        s.setCreatedAt(Instant.now());
        timetableRepo.save(s);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toTimetableSlot(s));
    }

    @RequestMapping(value = "/timetable-slots/{id}", method = {RequestMethod.PATCH, RequestMethod.PUT})
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> updateSlot(
            @PathVariable String id,
            @RequestBody Map<String, Object> updates
    ) {
        TimetableSlotEntity s = timetableRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Timetable slot not found."));
        if (updates.containsKey("dayOfWeek")) s.setDayOfWeek(nonEmpty(updates.get("dayOfWeek"), s.getDayOfWeek()));
        if (updates.containsKey("startTime")) s.setStartTime(nonEmpty(updates.get("startTime"), s.getStartTime()));
        if (updates.containsKey("endTime")) s.setEndTime(nonEmpty(updates.get("endTime"), s.getEndTime()));
        if (updates.containsKey("grade")) s.setGrade(nonEmpty(updates.get("grade"), s.getGrade()));
        if (updates.containsKey("phase")) s.setPhase(nullable(updates.get("phase")));
        if (updates.containsKey("subjectId")) s.setSubjectId(nonEmpty(updates.get("subjectId"), s.getSubjectId()));
        if (updates.containsKey("subjectName")) s.setSubjectName(nullable(updates.get("subjectName")));
        if (updates.containsKey("teacherName")) s.setTeacherName(nullable(updates.get("teacherName")));
        if (updates.containsKey("roomOrLink")) s.setRoomOrLink(nullable(updates.get("roomOrLink")));
        if (updates.containsKey("instructions")) s.setInstructions(nullable(updates.get("instructions")));
        if (updates.containsKey("groupId")) s.setGroupId(nullable(updates.get("groupId")));
        timetableRepo.save(s);
        return ResponseEntity.ok(mapper.toTimetableSlot(s));
    }

    @DeleteMapping("/timetable-slots/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> deleteSlot(@PathVariable String id) {
        timetableRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    // --- Attendance ---
    @SuppressWarnings("unchecked")
    @PostMapping("/attendance/batch")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<List<Map<String, Object>>> recordAttendance(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        List<Map<String, Object>> records = req.get("records") instanceof List<?> l
                ? (List<Map<String, Object>>) l
                : List.of();
        List<LmsUser> allUsers = userRepo.findAllByOrderByFullNameAsc();
        Map<String, LmsUser> usersById = new HashMap<>();
        for (LmsUser u : allUsers) {
            usersById.put(u.getId(), u);
        }

        List<Map<String, Object>> saved = new ArrayList<>();
        for (Map<String, Object> rec : records) {
            String learnerUid = str(rec.get("learnerUid"));
            LmsUser learner = usersById.get(learnerUid);
            Set<String> resolvedParents = new LinkedHashSet<>();
            if (rec.get("parentUids") instanceof List<?> rawParents) {
                for (Object p : rawParents) {
                    String pid = str(p);
                    if (!pid.isEmpty()) resolvedParents.add(pid);
                }
            }
            if (learner != null) {
                for (String pid : json.toStringList(learner.getParentIdsJson())) {
                    if (pid != null && !pid.isBlank()) resolvedParents.add(pid.trim());
                }
                for (LmsUser u : allUsers) {
                    if ("parent".equalsIgnoreCase(u.getRole())
                            && json.toStringList(u.getChildIdsJson()).contains(learner.getId())) {
                        resolvedParents.add(u.getId());
                    }
                }
            }

            AttendanceRecordEntity a = new AttendanceRecordEntity();
            a.setId(mapper.newId("att"));
            a.setDate(nonEmpty(rec.get("date"), Instant.now().toString().substring(0, 10)));
            a.setGroupId(nullable(rec.get("groupId")));
            a.setSubjectId(nonEmpty(rec.get("subjectId"), "general"));
            a.setLearnerUid(learnerUid);
            a.setLearnerName(learner != null ? learner.getFullName() : nullable(rec.get("learnerName")));
            a.setParentUidsJson(json.toJson(new ArrayList<>(resolvedParents)));
            a.setStatus(nonEmpty(rec.get("status"), "present").toLowerCase());
            a.setNotes(nullable(rec.get("notes")));
            a.setRecordedByUid(principal.uid());
            a.setCreatedAt(Instant.now());
            attendanceRepo.save(a);
            saved.add(mapper.toAttendance(a));
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    // --- Calendar Events ---
    @PostMapping("/calendar-events")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> createEvent(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        CalendarEventEntity e = new CalendarEventEntity();
        e.setId(mapper.newId("evt"));
        e.setTitle(nonEmpty(req.get("title"), "Event"));
        e.setDescription(nullable(req.get("description")));
        e.setEventType(nonEmpty(req.get("eventType"), "notice"));
        e.setStartDate(nonEmpty(req.get("startDate"), Instant.now().toString().substring(0, 10)));
        e.setEndDate(nullable(req.get("endDate")));
        e.setSubjectId(nullable(req.get("subjectId")));
        e.setAudience(nonEmpty(req.get("audience"), "all"));
        e.setGroupIdsJson(json.toJson(req.getOrDefault("groupIds", List.of())));
        e.setCreatedByUid(principal.uid());
        e.setCreatedAt(Instant.now());
        eventRepo.save(e);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toCalendarEvent(e));
    }

    @DeleteMapping("/calendar-events/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> deleteEvent(@PathVariable String id) {
        eventRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    // --- Announcements ---
    @PostMapping("/announcements")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> createAnnouncement(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        AnnouncementEntity a = new AnnouncementEntity();
        a.setId(mapper.newId("ann"));
        a.setTitle(nonEmpty(req.get("title"), "Announcement"));
        a.setBody(rawStr(req.get("body")));
        a.setCategory(nonEmpty(req.get("category"), "general"));
        a.setImageUrl(nullable(req.get("imageUrl")));
        a.setAttachmentName(nullable(req.get("attachmentName")));
        a.setTargetAudience(nonEmpty(req.get("targetAudience"), "all"));
        a.setGroupIdsJson(json.toJson(req.getOrDefault("groupIds", List.of())));
        a.setPublishDate(nullable(req.get("publishDate")));
        a.setExpiryDate(nullable(req.get("expiryDate")));
        a.setPinned(Boolean.TRUE.equals(req.get("pinned")));
        a.setAuthorUid(principal.uid());
        a.setAuthorName(nonEmpty(req.get("authorName"), principal.fullName()));
        a.setCreatedAt(Instant.now());
        announcementRepo.save(a);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toAnnouncement(a));
    }

    @DeleteMapping("/announcements/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> deleteAnnouncement(@PathVariable String id) {
        announcementRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    // --- Fees ---
    @PostMapping("/fees")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> createFee(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        FeeRecordEntity f = new FeeRecordEntity();
        f.setId(mapper.newId("fee"));
        f.setLearnerUid(str(req.get("learnerUid")));
        f.setLearnerName(nonEmpty(req.get("learnerName"), "Learner"));
        f.setParentUidsJson(json.toJson(req.getOrDefault("parentUids", List.of())));
        f.setAmountZar(req.get("amountZar") instanceof Number n ? n.doubleValue() : 0);
        f.setDescription(nullable(req.get("description")));
        f.setDueDate(nonEmpty(req.get("dueDate"), Instant.now().toString().substring(0, 10)));
        f.setStatus(nonEmpty(req.get("status"), "unpaid"));
        f.setMessage(nullable(req.get("message")));
        f.setCreatedByUid(principal.uid());
        f.setCreatedAt(Instant.now());
        f.setUpdatedAt(Instant.now());
        feeRepo.save(f);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toFee(f));
    }

    @PatchMapping("/fees/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> updateFee(
            @PathVariable String id,
            @RequestBody Map<String, Object> req
    ) {
        FeeRecordEntity f = feeRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Fee record not found."));
        if (req.containsKey("status")) f.setStatus(nonEmpty(req.get("status"), f.getStatus()));
        if (req.containsKey("message")) f.setMessage(nullable(req.get("message")));
        f.setUpdatedAt(Instant.now());
        feeRepo.save(f);
        return ResponseEntity.ok(mapper.toFee(f));
    }

    @DeleteMapping("/fees/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> deleteFee(@PathVariable String id) {
        feeRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    // --- Notifications ---
    @PatchMapping("/notifications/{id}/read")
    public ResponseEntity<Map<String, Object>> markNotificationRead(
            @PathVariable String id,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        NotificationEntity n = notificationRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Notification not found."));
        if (principal.uid().equals(n.getRecipientUid()) || "admin".equalsIgnoreCase(principal.role())) {
            n.setRead(true);
            notificationRepo.save(n);
        }
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @PostMapping("/notifications/mark-all-read")
    public ResponseEntity<Map<String, Object>> markAllNotificationsRead(@AuthenticationPrincipal JwtPrincipal principal) {
        List<NotificationEntity> items = notificationRepo.findByRecipientUidOrderByCreatedAtDesc(principal.uid());
        for (NotificationEntity n : items) {
            if (!n.isRead()) {
                n.setRead(true);
                notificationRepo.save(n);
            }
        }
        return ResponseEntity.ok(Map.of("ok", true));
    }

    // --- Study Planner ---
    @PostMapping("/study-planner")
    public ResponseEntity<Map<String, Object>> createStudyTask(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        StudyPlanItemEntity s = new StudyPlanItemEntity();
        s.setId(mapper.newId("task"));
        s.setLearnerUid(nonEmpty(req.get("learnerUid"), principal.uid()));
        s.setTitle(nonEmpty(req.get("title"), "Study task"));
        s.setSubjectId(nonEmpty(req.get("subjectId"), "general"));
        s.setDueDate(nonEmpty(req.get("dueDate"), Instant.now().toString().substring(0, 10)));
        s.setPriority(nonEmpty(req.get("priority"), "normal"));
        s.setCompleted(Boolean.TRUE.equals(req.get("completed")));
        s.setCreatedAt(Instant.now());
        studyPlanRepo.save(s);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toStudyPlanItem(s));
    }

    @PatchMapping("/study-planner/{id}")
    public ResponseEntity<Map<String, Object>> updateStudyTask(
            @PathVariable String id,
            @RequestBody Map<String, Object> updates
    ) {
        StudyPlanItemEntity s = studyPlanRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Study task not found."));
        if (updates.containsKey("title")) s.setTitle(nonEmpty(updates.get("title"), s.getTitle()));
        if (updates.containsKey("subjectId")) s.setSubjectId(nonEmpty(updates.get("subjectId"), s.getSubjectId()));
        if (updates.containsKey("dueDate")) s.setDueDate(nonEmpty(updates.get("dueDate"), s.getDueDate()));
        if (updates.containsKey("priority")) s.setPriority(nonEmpty(updates.get("priority"), s.getPriority()));
        if (updates.containsKey("completed")) s.setCompleted(Boolean.TRUE.equals(updates.get("completed")));
        studyPlanRepo.save(s);
        return ResponseEntity.ok(mapper.toStudyPlanItem(s));
    }

    @DeleteMapping("/study-planner/{id}")
    public ResponseEntity<Map<String, Object>> deleteStudyTask(@PathVariable String id) {
        studyPlanRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    // --- Parent Feedback ---
    @PostMapping("/parent-feedback")
    public ResponseEntity<Map<String, Object>> submitParentFeedback(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        ParentFeedbackEntity f = new ParentFeedbackEntity();
        f.setId(mapper.newId("fb"));
        f.setParentUid(nonEmpty(req.get("parentUid"), principal.uid()));
        f.setParentName(nonEmpty(req.get("parentName"), principal.fullName()));
        f.setChildUid(str(req.get("childUid")));
        f.setChildName(nullable(req.get("childName")));
        f.setSatisfaction(nonEmpty(req.get("satisfaction"), "satisfied"));
        f.setComment(nullable(req.get("comment")));
        f.setCreatedAt(Instant.now());
        feedbackRepo.save(f);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toParentFeedback(f));
    }

    // --- AI Reports ---
    @PostMapping("/ai-reports")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> saveAiReport(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        AiReportEntity r = new AiReportEntity();
        r.setId(mapper.newId("ai"));
        r.setTargetType(nonEmpty(req.get("targetType"), "learner"));
        r.setTargetUid(str(req.get("targetUid")));
        r.setTargetName(nonEmpty(req.get("targetName"), "Learner"));
        r.setParentUidsJson(json.toJson(req.getOrDefault("parentUids", List.of())));
        r.setSubjectId(nullable(req.get("subjectId")));
        r.setStatusLabel(nonEmpty(req.get("statusLabel"), "Needs additional support"));
        r.setSummary(rawStr(req.get("summary")));
        r.setRecommendationsJson(json.toJson(req.getOrDefault("recommendations", List.of())));
        r.setApprovedForParent(Boolean.TRUE.equals(req.get("approvedForParent")));
        r.setGeneratedByUid(nonEmpty(req.get("generatedByUid"), principal.uid()));
        r.setCreatedAt(Instant.now());
        r.setUpdatedAt(Instant.now());
        aiReportRepo.save(r);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toAiReport(r));
    }

    @PatchMapping("/ai-reports/{id}/approve")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> approveAiReport(
            @PathVariable String id,
            @RequestBody Map<String, Object> req
    ) {
        AiReportEntity r = aiReportRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "AI report not found."));
        r.setApprovedForParent(Boolean.TRUE.equals(req.get("approvedForParent")));
        r.setUpdatedAt(Instant.now());
        aiReportRepo.save(r);
        return ResponseEntity.ok(mapper.toAiReport(r));
    }

    // --- Audit Logs ---
    @PostMapping("/audit-logs")
    public ResponseEntity<Map<String, Object>> createAuditLog(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        AuditLogEntity a = new AuditLogEntity();
        a.setId(mapper.newId("audit"));
        a.setActorUid(nonEmpty(req.get("actorUid"), principal.uid()));
        a.setActorName(nonEmpty(req.get("actorName"), principal.fullName()));
        a.setAction(nonEmpty(req.get("action"), "Portal Action"));
        a.setTarget(nonEmpty(req.get("target"), "Workspace"));
        a.setDetails(nullable(req.get("details")));
        a.setCreatedAt(Instant.now());
        auditLogRepo.save(a);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toAuditLog(a));
    }

    // --- 1-Tap "I'm Stuck" Help Request ---
    @PostMapping("/help-request")
    public ResponseEntity<Map<String, Object>> sendHelpRequest(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        String topic = nonEmpty(req.get("topic"), "Lesson / Quiz Question");
        String subjectId = str(req.get("subjectId"));
        String message = nonEmpty(req.get("message"), "I am stuck on this question and would appreciate extra help.");
        String linkTab = nonEmpty(req.get("linkTab"), "subjects");

        Set<String> recipients = new LinkedHashSet<>();
        if (!subjectId.isEmpty()) {
            subjectRepo.findById(subjectId).ifPresent(subj ->
                    recipients.addAll(json.toStringList(subj.getTeacherUidsJson())));
        }
        if (recipients.isEmpty()) {
            for (LmsUser u : userRepo.findAllByOrderByFullNameAsc()) {
                if (("teacher".equalsIgnoreCase(u.getRole()) || "admin".equalsIgnoreCase(u.getRole()))
                        && !"suspended".equalsIgnoreCase(u.getStatus())
                        && !u.getId().equals(principal.uid())) {
                    recipients.add(u.getId());
                }
            }
        }
        recipients.remove(principal.uid());

        int notified = 0;
        for (String uid : recipients) {
            NotificationEntity n = new NotificationEntity();
            n.setId(mapper.newId("notif"));
            n.setRecipientUid(uid);
            n.setTitle("Help Needed: " + topic);
            n.setBody(principal.fullName() + " flagged \"I'm Stuck\" on " + topic + ": " + message);
            n.setType("help");
            n.setRead(false);
            n.setLinkTab(linkTab);
            n.setCreatedByUid(principal.uid());
            n.setCreatedAt(Instant.now());
            notificationRepo.save(n);
            notified++;
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "ok", true,
                "notifiedCount", notified
        ));
    }

    // --- Analytics Compute ---
    @PostMapping("/analytics/compute")
    public ResponseEntity<Map<String, Object>> computeAnalytics(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        boolean isStaff = "admin".equalsIgnoreCase(principal.role()) || "teacher".equalsIgnoreCase(principal.role());
        return ResponseEntity.ok(analyticsService.compute(req, isStaff));
    }

    private static String str(Object o) {
        return o == null ? "" : String.valueOf(o).trim();
    }

    private static String rawStr(Object o) {
        return o == null ? "" : String.valueOf(o);
    }

    private static String nonEmpty(Object o, String fallback) {
        String s = str(o);
        return s.isEmpty() ? fallback : s;
    }

    private static String nullable(Object o) {
        String s = str(o);
        return s.isEmpty() ? null : s;
    }
}
