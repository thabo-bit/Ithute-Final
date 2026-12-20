package com.ithuteng.lms.controller;

import com.ithuteng.lms.config.JsonHelper;
import com.ithuteng.lms.exception.ApiException;
import com.ithuteng.lms.model.AssessmentEntity;
import com.ithuteng.lms.model.AuditLogEntity;
import com.ithuteng.lms.model.LeaderboardEntryEntity;
import com.ithuteng.lms.model.LmsUser;
import com.ithuteng.lms.model.NotificationEntity;
import com.ithuteng.lms.model.SubmissionEntity;
import com.ithuteng.lms.repository.AssessmentRepository;
import com.ithuteng.lms.repository.AuditLogRepository;
import com.ithuteng.lms.repository.LeaderboardEntryRepository;
import com.ithuteng.lms.repository.LmsUserRepository;
import com.ithuteng.lms.repository.NotificationRepository;
import com.ithuteng.lms.repository.SubmissionRepository;
import com.ithuteng.lms.security.JwtPrincipal;
import com.ithuteng.lms.service.PortalMapperService;
import com.ithuteng.lms.service.SupabaseStorageService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api")
public class AssessmentController {

    private final AssessmentRepository assessmentRepo;
    private final SubmissionRepository submissionRepo;
    private final LeaderboardEntryRepository leaderboardRepo;
    private final LmsUserRepository userRepo;
    private final NotificationRepository notificationRepo;
    private final AuditLogRepository auditLogRepo;
    private final SupabaseStorageService storageService;
    private final JsonHelper json;
    private final PortalMapperService mapper;

    public AssessmentController(
            AssessmentRepository assessmentRepo,
            SubmissionRepository submissionRepo,
            LeaderboardEntryRepository leaderboardRepo,
            LmsUserRepository userRepo,
            NotificationRepository notificationRepo,
            AuditLogRepository auditLogRepo,
            SupabaseStorageService storageService,
            JsonHelper json,
            PortalMapperService mapper
    ) {
        this.assessmentRepo = assessmentRepo;
        this.submissionRepo = submissionRepo;
        this.leaderboardRepo = leaderboardRepo;
        this.userRepo = userRepo;
        this.notificationRepo = notificationRepo;
        this.auditLogRepo = auditLogRepo;
        this.storageService = storageService;
        this.json = json;
        this.mapper = mapper;
    }

    @PostMapping("/assessments")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> createAssessment(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        String title = str(req.get("title"));
        String subjectId = str(req.get("subjectId"));
        String grade = str(req.get("grade"));
        if (title.isEmpty() || subjectId.isEmpty() || grade.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Assessment title, subjectId, and grade are required.");
        }

        AssessmentEntity a = new AssessmentEntity();
        a.setId(mapper.newId("assess"));
        a.setTitle(title);
        a.setType(nonEmpty(req.get("type"), "quiz"));
        a.setTerm(nonEmpty(req.get("term"), "Term 1"));
        a.setSubjectId(subjectId);
        a.setGrade(grade);
        a.setSchoolPhase(nonEmpty(req.get("schoolPhase"), mapper.getPhaseForGrade(grade)));
        a.setTopic(nullable(req.get("topic")));
        a.setInstructions(nullable(req.get("instructions")));
        a.setImageUrl(nullable(req.get("imageUrl")));
        a.setImageName(nullable(req.get("imageName")));
        a.setImageObjectPath(nullable(req.get("imageObjectPath")));
        a.setImageBucket(nullable(req.get("imageBucket")));
        Object rawQuestions = req.getOrDefault("questions", List.of());
        int summedMarks = sumQuestionMarks(rawQuestions);
        int requestedTotal = req.get("totalMarks") instanceof Number n ? n.intValue() : 10;
        a.setTotalMarks(summedMarks > 0 ? summedMarks : Math.max(1, requestedTotal));
        int rawPassPct = req.get("passMark") instanceof Number n ? n.intValue() : 50;
        a.setPassMark(Math.max(1, Math.min(100, rawPassPct)));
        if (req.get("timeLimitMinutes") instanceof Number n) {
            a.setTimeLimitMinutes(n.intValue());
        }
        a.setOpenDate(nullable(req.get("openDate")));
        a.setCloseDate(nullable(req.get("closeDate")));
        a.setDueDate(nullable(req.get("dueDate")));
        a.setStatus(nonEmpty(req.get("status"), "draft"));
        a.setAiGenerated(Boolean.TRUE.equals(req.get("aiGenerated")));
        a.setAllowRetry(Boolean.TRUE.equals(req.get("allowRetry")));
        a.setRandomizeQuestions(Boolean.TRUE.equals(req.get("randomizeQuestions")));
        boolean isAdmin = "admin".equalsIgnoreCase(principal.role());
        a.setAdminAcknowledged(isAdmin);
        if (isAdmin) {
            a.setAdminAcknowledgedBy(principal.fullName());
            a.setAdminAcknowledgedAt(Instant.now());
        }
        a.setQuestionsJson(json.toJson(req.getOrDefault("questions", List.of())));
        a.setTeacherUid(nonEmpty(req.get("teacherUid"), principal.uid()));
        a.setTeacherName(nonEmpty(req.get("teacherName"), principal.fullName()));
        a.setGroupIdsJson(json.toJson(req.getOrDefault("groupIds", List.of())));
        a.setCreatedAt(Instant.now());
        a.setUpdatedAt(Instant.now());

        assessmentRepo.save(a);

        // Notify all active admins when a teacher creates a new quiz/assessment
        if ("teacher".equalsIgnoreCase(principal.role())) {
            for (LmsUser u : userRepo.findAllByOrderByFullNameAsc()) {
                if ("admin".equalsIgnoreCase(u.getRole()) && !"suspended".equalsIgnoreCase(u.getStatus())) {
                    NotificationEntity n = new NotificationEntity();
                    n.setId(mapper.newId("notif"));
                    n.setRecipientUid(u.getId());
                    n.setTitle("New Quiz Created — Action Required");
                    n.setBody(principal.fullName() + " created \"" + a.getTitle() + "\" (" + a.getGrade() + " · " + a.getTerm() + "). Please review and acknowledge.");
                    n.setType("assessment");
                    n.setRead(false);
                    n.setLinkTab("assessments");
                    n.setCreatedByUid(principal.uid());
                    n.setCreatedAt(Instant.now());
                    notificationRepo.save(n);
                }
            }
            writeAudit(principal, "Created Assessment", a.getTitle(), "Teacher quiz awaiting admin acknowledgement (" + a.getGrade() + ").");
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toAssessment(a, true));
    }

    @PatchMapping("/assessments/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> updateAssessment(
            @PathVariable String id,
            @RequestBody Map<String, Object> updates,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        AssessmentEntity a = assessmentRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Assessment not found."));

        boolean isAdmin = "admin".equalsIgnoreCase(principal.role());
        if (!isAdmin && !principal.uid().equals(a.getTeacherUid())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only edit assessments that you created.");
        }

        // Capture previous image refs so replaced/removed pictures are purged from Supabase Storage
        String prevImageUrl = a.getImageUrl();
        String prevImagePath = a.getImageObjectPath();
        String prevImageBucket = a.getImageBucket();
        List<Map<String, Object>> prevQuestions = json.toMapList(a.getQuestionsJson());

        if (updates.containsKey("title")) a.setTitle(nonEmpty(updates.get("title"), a.getTitle()));
        if (updates.containsKey("type")) a.setType(nonEmpty(updates.get("type"), a.getType()));
        if (updates.containsKey("term")) a.setTerm(nonEmpty(updates.get("term"), a.getTerm()));
        if (updates.containsKey("subjectId")) a.setSubjectId(nonEmpty(updates.get("subjectId"), a.getSubjectId()));
        if (updates.containsKey("grade")) a.setGrade(nonEmpty(updates.get("grade"), a.getGrade()));
        if (updates.containsKey("schoolPhase")) a.setSchoolPhase(nullable(updates.get("schoolPhase")));
        if (updates.containsKey("topic")) a.setTopic(nullable(updates.get("topic")));
        if (updates.containsKey("instructions")) a.setInstructions(nullable(updates.get("instructions")));
        if (updates.containsKey("imageUrl")) a.setImageUrl(nullable(updates.get("imageUrl")));
        if (updates.containsKey("imageName")) a.setImageName(nullable(updates.get("imageName")));
        if (updates.containsKey("imageObjectPath")) a.setImageObjectPath(nullable(updates.get("imageObjectPath")));
        if (updates.containsKey("imageBucket")) a.setImageBucket(nullable(updates.get("imageBucket")));
        if (updates.get("passMark") instanceof Number n) a.setPassMark(Math.max(1, Math.min(100, n.intValue())));
        if (updates.get("timeLimitMinutes") instanceof Number n) a.setTimeLimitMinutes(n.intValue());
        if (updates.containsKey("openDate")) a.setOpenDate(nullable(updates.get("openDate")));
        if (updates.containsKey("closeDate")) a.setCloseDate(nullable(updates.get("closeDate")));
        if (updates.containsKey("dueDate")) a.setDueDate(nullable(updates.get("dueDate")));
        if (updates.containsKey("status")) a.setStatus(nonEmpty(updates.get("status"), a.getStatus()));
        if (updates.containsKey("allowRetry")) a.setAllowRetry(Boolean.TRUE.equals(updates.get("allowRetry")));
        if (updates.containsKey("randomizeQuestions")) a.setRandomizeQuestions(Boolean.TRUE.equals(updates.get("randomizeQuestions")));
        if (updates.containsKey("questions")) {
            a.setQuestionsJson(json.toJson(updates.get("questions")));
            int summedMarks = sumQuestionMarks(updates.get("questions"));
            if (summedMarks > 0) {
                a.setTotalMarks(summedMarks);
            } else if (updates.get("totalMarks") instanceof Number n) {
                a.setTotalMarks(Math.max(1, n.intValue()));
            }
        } else if (updates.get("totalMarks") instanceof Number n) {
            a.setTotalMarks(Math.max(1, n.intValue()));
        }
        if (updates.containsKey("groupIds")) a.setGroupIdsJson(json.toJson(updates.get("groupIds")));

        boolean newlyAcknowledged = false;
        if ("admin".equalsIgnoreCase(principal.role()) && updates.containsKey("adminAcknowledged")) {
            boolean ack = Boolean.TRUE.equals(updates.get("adminAcknowledged"));
            newlyAcknowledged = ack && !a.isAdminAcknowledged();
            a.setAdminAcknowledged(ack);
            a.setAdminAcknowledgedBy(ack ? principal.fullName() : null);
           a.setAdminAcknowledgedAt(ack ? Instant.now() : null);
        }

        a.setUpdatedAt(Instant.now());
        assessmentRepo.save(a);

        // Delete replaced or removed cover image
        boolean coverChanged = (updates.containsKey("imageUrl") || updates.containsKey("imageObjectPath"))
                && !Objects.equals(prevImageUrl, a.getImageUrl())
                && !Objects.equals(prevImagePath, a.getImageObjectPath());
        if (coverChanged && (prevImageUrl != null || prevImagePath != null)) {
            storageService.deleteByUrlOrPath(prevImageUrl, prevImagePath, prevImageBucket);
        }

        // Delete removed question images
        if (updates.containsKey("questions")) {
            List<Map<String, Object>> nextQuestions = json.toMapList(a.getQuestionsJson());
            Set<String> keptRefs = new HashSet<>();
            for (Map<String, Object> q : nextQuestions) {
                String path = str(q.get("imageObjectPath"));
                String url = str(q.get("imageUrl"));
                if (!path.isEmpty()) keptRefs.add(path);
                if (!url.isEmpty()) keptRefs.add(url);
            }
            for (Map<String, Object> q : prevQuestions) {
                String oldPath = nullable(q.get("imageObjectPath"));
                String oldUrl = nullable(q.get("imageUrl"));
                String oldBucket = nullable(q.get("imageBucket"));
                boolean stillUsed = (oldPath != null && keptRefs.contains(oldPath)) || (oldUrl != null && keptRefs.contains(oldUrl));
                if (!stillUsed && (oldPath != null || oldUrl != null)) {
                    storageService.deleteByUrlOrPath(oldUrl, oldPath, oldBucket);
                }
            }
        }

        if (newlyAcknowledged && a.getTeacherUid() != null && !a.getTeacherUid().isBlank() && !a.getTeacherUid().equals(principal.uid())) {
            NotificationEntity n = new NotificationEntity();
            n.setId(mapper.newId("notif"));
            n.setRecipientUid(a.getTeacherUid());
            n.setTitle("Quiz Acknowledged by Admin");
            n.setBody(principal.fullName() + " acknowledged your quiz \"" + a.getTitle() + "\".");
            n.setType("assessment");
            n.setRead(false);
            n.setLinkTab("assessments");
            n.setCreatedByUid(principal.uid());
            n.setCreatedAt(Instant.now());
            notificationRepo.save(n);
            writeAudit(principal, "Acknowledged Quiz", a.getTitle(), "Confirmed teacher-created quiz.");
        }

        return ResponseEntity.ok(mapper.toAssessment(a, true));
    }

    @DeleteMapping("/assessments/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> deleteAssessment(
            @PathVariable String id,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        AssessmentEntity a = assessmentRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Assessment not found."));

        boolean isAdmin = "admin".equalsIgnoreCase(principal.role());
        if (!isAdmin && !principal.uid().equals(a.getTeacherUid())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only delete assessments that you created.");
        }

        int deletedImages = 0;
        if (a.getImageUrl() != null || a.getImageObjectPath() != null) {
            if (storageService.deleteByUrlOrPath(a.getImageUrl(), a.getImageObjectPath(), a.getImageBucket())) {
                deletedImages++;
            }
        }

        List<Map<String, Object>> questions = json.toMapList(a.getQuestionsJson());
        for (Map<String, Object> q : questions) {
            String qUrl = nullable(q.get("imageUrl"));
            String qPath = nullable(q.get("imageObjectPath"));
            String qBucket = nullable(q.get("imageBucket"));
            if ((qUrl != null || qPath != null) && storageService.deleteByUrlOrPath(qUrl, qPath, qBucket)) {
                deletedImages++;
            }
        }

        List<SubmissionEntity> subs = submissionRepo.findByAssessmentId(id);
        if (!subs.isEmpty()) {
            submissionRepo.deleteAll(subs);
        }
        assessmentRepo.delete(a);

        writeAudit(principal, "Deleted Assessment", a.getTitle(),
                "Removed quiz, " + subs.size() + " submission(s), and " + deletedImages + " stored image(s).");

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("ok", true);
        res.put("deletedId", id);
        res.put("deletedSubmissionsCount", subs.size());
        res.put("deletedImagesCount", deletedImages);
        return ResponseEntity.ok(res);
    }

    @PostMapping("/assessments/{id}/publish")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> publishAssessment(
            @PathVariable String id,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        AssessmentEntity a = assessmentRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Assessment not found."));
        boolean isAdmin = "admin".equalsIgnoreCase(principal.role());
        if (!isAdmin && !principal.uid().equals(a.getTeacherUid())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only publish assessments that you created.");
        }
        a.setStatus("published");
        a.setUpdatedAt(Instant.now());
        assessmentRepo.save(a);
        return ResponseEntity.ok(mapper.toAssessment(a, true));
    }

    @SuppressWarnings("unchecked")
    @PostMapping("/submissions")
    @PreAuthorize("hasAnyRole('LEARNER','ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> submitAttempt(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        String assessmentId = str(req.get("assessmentId"));
        if (assessmentId.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "assessmentId is required.");
        }

        Optional<AssessmentEntity> assessOpt = assessmentRepo.findById(assessmentId);
        String learnerUid = "learner".equalsIgnoreCase(principal.role())
                ? principal.uid()
                : nonEmpty(req.get("learnerUid"), principal.uid());
        Optional<LmsUser> learnerUser = userRepo.findById(learnerUid);

        List<Map<String, Object>> submittedAnswers = req.get("answers") instanceof List<?> l
                ? (List<Map<String, Object>>) l
                : List.of();

        int autoScore = req.get("autoScore") instanceof Number n ? n.intValue() : 0;
        int totalMarks = req.get("totalMarks") instanceof Number n ? n.intValue() : 10;
        List<Map<String, Object>> gradedAnswers = new ArrayList<>();

        if (assessOpt.isPresent()) {
            AssessmentEntity assess = assessOpt.get();
            totalMarks = Math.max(1, assess.getTotalMarks());
            List<Map<String, Object>> questions = json.toMapList(assess.getQuestionsJson());
            Map<String, String> responseByQid = new HashMap<>();
            for (Map<String, Object> ans : submittedAnswers) {
                responseByQid.put(str(ans.get("questionId")), rawStr(ans.get("response")));
            }

            int computedAuto = 0;
            for (Map<String, Object> q : questions) {
                String qid = str(q.get("id"));
                int qMarks = q.get("marks") instanceof Number n ? n.intValue() : 1;
                String correct = rawStr(q.get("correctAnswer")).trim();
                String resp = responseByQid.getOrDefault(qid, "").trim();

                int awarded = 0;
                if (!correct.isEmpty() && resp.equalsIgnoreCase(correct)) {
                    awarded = qMarks;
                }
                computedAuto += awarded;
                Map<String, Object> entry = new LinkedHashMap<>();
                entry.put("questionId", qid);
                entry.put("response", resp);
                entry.put("marksAwarded", awarded);
                gradedAnswers.add(entry);
            }
            if (!questions.isEmpty()) {
                autoScore = computedAuto;
            }
        } else {
            gradedAnswers = submittedAnswers;
        }

        SubmissionEntity sub = new SubmissionEntity();
        sub.setId(nonEmpty(req.get("id"), mapper.newId("sub")));
        sub.setAssessmentId(assessmentId);
        sub.setAssessmentTitle(assessOpt.map(AssessmentEntity::getTitle).orElse(nullable(req.get("assessmentTitle"))));
        sub.setSubjectId(assessOpt.map(AssessmentEntity::getSubjectId).orElse(str(req.get("subjectId"))));
        sub.setLearnerUid(learnerUid);
        sub.setLearnerName(learnerUser.map(LmsUser::getFullName).orElse(nonEmpty(req.get("learnerName"), principal.fullName())));
        sub.setParentUidsJson(json.toJson(learnerUser.map(u -> json.toStringList(u.getParentIdsJson()))
                .orElse(json.toStringList(json.toJson(req.getOrDefault("parentUids", List.of()))))));
        sub.setAnswersJson(json.toJson(gradedAnswers));
        sub.setAutoScore(autoScore);
        sub.setTotalMarks(Math.max(1, totalMarks));
        sub.setFullscreenExitCount(req.get("fullscreenExitCount") instanceof Number n ? n.intValue() : 0);
        sub.setIntegrityFlagged(Boolean.TRUE.equals(req.get("integrityFlagged")));
        sub.setSubmittedAt(Instant.now());
        sub.setUpdatedAt(Instant.now());

        // Always save submitted attempts as waiting for teacher review (never auto-release marks)
        sub.setFinalScore(null);
        sub.setPercentage((int) Math.round((autoScore * 100.0) / Math.max(1, sub.getTotalMarks())));
        sub.setStatus("submitted");

        submissionRepo.save(sub);

        boolean callerIsStaff = "admin".equalsIgnoreCase(principal.role()) || "teacher".equalsIgnoreCase(principal.role());
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toSubmission(sub, callerIsStaff));
    }

    @PatchMapping("/submissions/{id}/mark")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> markSubmission(
            @PathVariable String id,
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        SubmissionEntity sub = submissionRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Submission not found."));
        assertTeacherOwnsAssessment(principal, sub.getAssessmentId());

        int finalScore = req.get("finalScore") instanceof Number n ? n.intValue() : (sub.getAutoScore() != null ? sub.getAutoScore() : 0);
        finalScore = Math.max(0, Math.min(sub.getTotalMarks(), finalScore));
        String feedback = nullable(req.get("teacherFeedback"));

        sub.setFinalScore(finalScore);
        sub.setPercentage((int) Math.round((finalScore * 100.0) / Math.max(1, sub.getTotalMarks())));
        sub.setTeacherFeedback(feedback);
        sub.setGradedByUid(principal.uid());
        sub.setStatus("marked");
        sub.setUpdatedAt(Instant.now());
        submissionRepo.save(sub);

        String grade = assessmentRepo.findById(sub.getAssessmentId())
                .map(AssessmentEntity::getGrade)
                .orElseGet(() -> userRepo.findById(sub.getLearnerUid()).map(LmsUser::getGrade).orElse("CAPS"));
        LeaderboardEntryEntity lb = upsertLeaderboard(sub, grade);

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("submission", mapper.toSubmission(sub));
        resp.put("leaderboardEntry", mapper.toLeaderboard(lb));
        return ResponseEntity.ok(resp);
    }

    @PatchMapping("/submissions/{id}/badges")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> updateSubmissionBadges(
            @PathVariable String id,
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        SubmissionEntity sub = submissionRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Submission not found."));
        assertTeacherOwnsAssessment(principal, sub.getAssessmentId());

        List<String> normalized = normalizeBadges(req.get("badges"));
        List<String> previous = json.toStringList(sub.getBadgesJson());
        sub.setBadgesJson(json.toJson(normalized));
        sub.setUpdatedAt(Instant.now());
        submissionRepo.save(sub);

        // Merge newly awarded badges into the learner's profile badges list
        userRepo.findById(sub.getLearnerUid()).ifPresent(learner -> {
            Set<String> userBadges = new LinkedHashSet<>(json.toStringList(learner.getBadgesJson()));
            boolean addedAny = false;
            for (String b : normalized) {
                if (!previous.contains(b) && userBadges.add(b)) {
                    addedAny = true;
                }
            }
            if (addedAny) {
                learner.setBadgesJson(json.toJson(new ArrayList<>(userBadges)));
                learner.setUpdatedAt(Instant.now());
                userRepo.save(learner);

                NotificationEntity n = new NotificationEntity();
                n.setId(mapper.newId("notif"));
                n.setRecipientUid(learner.getId());
                n.setTitle("New Badge Earned!");
                n.setBody(principal.fullName() + " awarded badge(s) (" + String.join(", ", normalized) + ") for \"" + nonEmpty(sub.getAssessmentTitle(), "your assessment") + "\".");
                n.setType("badge");
                n.setRead(false);
                n.setLinkTab("reports");
                n.setCreatedByUid(principal.uid());
                n.setCreatedAt(Instant.now());
                notificationRepo.save(n);
            }
        });

        return ResponseEntity.ok(mapper.toSubmission(sub));
    }

    @PostMapping("/term-reports/meta")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> saveTermReportMeta(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        String term = nonEmpty(req.get("term"), "Term 1");
        String learnerUid = str(req.get("learnerUid"));
        if (learnerUid.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "learnerUid is required.");
        }
        boolean participationBadge = Boolean.TRUE.equals(req.get("participationBadge"));
        String remark = rawStr(req.get("remark"));

        LmsUser actor = userRepo.findById(principal.uid()).orElse(null);
        LmsUser targetLearner = userRepo.findById(learnerUid).orElse(null);
        if ("TEACHER".equalsIgnoreCase(principal.role()) && actor != null && targetLearner != null) {
            if (!mapper.teacherTeachesLearner(actor, targetLearner)) {
                throw new ApiException(HttpStatus.FORBIDDEN, "You can only create or update report cards for learners you teach.");
            }
        }

        Map<String, Object> saved = mapper.saveTermReportMeta(term, learnerUid, participationBadge, remark, principal.uid());

        // Sync Class Participation badge on learner profile and notify when newly awarded
        userRepo.findById(learnerUid).ifPresent(learner -> {
            Set<String> userBadges = new LinkedHashSet<>(json.toStringList(learner.getBadgesJson()));
            String badgeName = "Class Participation";
            if (participationBadge && userBadges.add(badgeName)) {
                learner.setBadgesJson(json.toJson(new ArrayList<>(userBadges)));
                learner.setUpdatedAt(Instant.now());
                userRepo.save(learner);

                NotificationEntity n = new NotificationEntity();
                n.setId(mapper.newId("notif"));
                n.setRecipientUid(learner.getId());
                n.setTitle("Class Participation Badge Awarded!");
                n.setBody(principal.fullName() + " awarded you the Class Participation badge for " + term + ". View it on your End-of-Term Report Card.");
                n.setType("badge");
                n.setRead(false);
                n.setLinkTab("reports");
                n.setCreatedByUid(principal.uid());
                n.setCreatedAt(Instant.now());
                notificationRepo.save(n);
            }
        });

        return ResponseEntity.ok(saved);
    }

    @PutMapping("/term-reports/visibility")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> saveTermReportVisibility(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        String term = nonEmpty(req.get("term"), "Term 1");
        boolean enabled = Boolean.TRUE.equals(req.get("enabled"));
        Map<String, Object> saved = mapper.saveTermReportVisibility(term, enabled, principal.uid());
        writeAudit(principal, enabled ? "Released Term Reports" : "Hid Term Reports", term,
                enabled ? "Turned ON report cards for learners" : "Turned OFF report cards for learners");
        return ResponseEntity.ok(saved);
    }

    private void writeAudit(JwtPrincipal principal, String action, String target, String details) {
        AuditLogEntity log = new AuditLogEntity();
        log.setId(mapper.newId("audit"));
        log.setActorUid(principal.uid());
        log.setActorName(principal.fullName());
        log.setAction(action);
        log.setTarget(target);
        log.setDetails(details);
        log.setCreatedAt(Instant.now());
        auditLogRepo.save(log);
    }

    private List<String> normalizeBadges(Object raw) {
        Set<String> clean = new LinkedHashSet<>();
        if (raw instanceof Collection<?> col) {
            for (Object item : col) {
                String b = str(item);
                if (!b.isEmpty() && b.length() <= 60) {
                    clean.add(b);
                }
            }
        }
        return new ArrayList<>(clean);
    }

    private LeaderboardEntryEntity upsertLeaderboard(SubmissionEntity sub, String grade) {
        List<SubmissionEntity> markedSubs = submissionRepo.findByLearnerUidAndSubjectIdAndStatus(
                sub.getLearnerUid(),
                sub.getSubjectId(),
                "marked"
        );
        int avg = markedSubs.isEmpty()
                ? (sub.getPercentage() != null ? sub.getPercentage() : 0)
                : (int) Math.round(markedSubs.stream()
                        .mapToInt(s -> s.getPercentage() != null ? s.getPercentage() : 0)
                        .average()
                        .orElse(0));

        String lbId = "lb__" + sub.getSubjectId() + "__" + sub.getLearnerUid();
        LeaderboardEntryEntity entry = leaderboardRepo.findById(lbId).orElseGet(LeaderboardEntryEntity::new);
        entry.setId(lbId);
        entry.setSubjectId(sub.getSubjectId());
        entry.setGrade(grade != null ? grade : "CAPS");
        entry.setLearnerUid(sub.getLearnerUid());
        entry.setMaskedName(mapper.computeMaskedName(sub.getLearnerName()));
        entry.setAverageScore(avg);
        entry.setAssessmentsCount(Math.max(1, markedSubs.size()));
        entry.setUpdatedAt(Instant.now());
        return leaderboardRepo.save(entry);
    }

    private void assertTeacherOwnsAssessment(JwtPrincipal principal, String assessmentId) {
        if ("admin".equalsIgnoreCase(principal.role())) {
            return;
        }
        AssessmentEntity a = assessmentRepo.findById(assessmentId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Parent assessment not found."));
        if (!principal.uid().equals(a.getTeacherUid())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only manage submissions for assessments that you created.");
        }
    }

    private static int sumQuestionMarks(Object rawQuestions) {
        if (!(rawQuestions instanceof List<?> list) || list.isEmpty()) {
            return 0;
        }
        int total = 0;
        for (Object item : list) {
            if (item instanceof Map<?, ?> q) {
                Object marksVal = q.get("marks");
                if (marksVal instanceof Number n) {
                    total += Math.max(0, n.intValue());
                } else if (marksVal != null) {
                    try {
                        total += Math.max(0, Integer.parseInt(String.valueOf(marksVal).trim()));
                    } catch (NumberFormatException ignored) {
                    }
                }
            }
        }
        return total;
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
