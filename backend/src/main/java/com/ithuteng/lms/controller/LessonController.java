package com.ithuteng.lms.controller;

import com.ithuteng.lms.config.JsonHelper;
import com.ithuteng.lms.exception.ApiException;
import com.ithuteng.lms.model.LessonEntity;
import com.ithuteng.lms.model.LessonProgressEntity;
import com.ithuteng.lms.repository.LessonProgressRepository;
import com.ithuteng.lms.repository.LessonRepository;
import com.ithuteng.lms.security.JwtPrincipal;
import com.ithuteng.lms.service.PortalMapperService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class LessonController {

    private final LessonRepository lessonRepo;
    private final LessonProgressRepository progressRepo;
    private final JsonHelper json;
    private final PortalMapperService mapper;

    public LessonController(
            LessonRepository lessonRepo,
            LessonProgressRepository progressRepo,
            JsonHelper json,
            PortalMapperService mapper
    ) {
        this.lessonRepo = lessonRepo;
        this.progressRepo = progressRepo;
        this.json = json;
        this.mapper = mapper;
    }

    @GetMapping("/lessons")
    public ResponseEntity<List<Map<String, Object>>> listLessons() {
        return ResponseEntity.ok(
                lessonRepo.findAllByOrderByOrderIndexAscCreatedAtDesc().stream()
                        .map(mapper::toLesson)
                        .toList()
        );
    }

    @PostMapping("/lessons")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> createLesson(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        String title = str(req.get("title"));
        String subjectId = str(req.get("subjectId"));
        String grade = str(req.get("grade"));
        if (title.isEmpty() || subjectId.isEmpty() || grade.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Lesson title, subjectId, and grade are required.");
        }

        LessonEntity l = new LessonEntity();
        l.setId(mapper.newId("lesson"));
        l.setSubjectId(subjectId);
        l.setGrade(grade);
        l.setTerm(nonEmpty(req.get("term"), "Term 1"));
        l.setTopic(nonEmpty(req.get("topic"), "General"));
        l.setModuleTitle(nonEmpty(req.get("moduleTitle"), "Module 1"));
        l.setTitle(title);
        l.setDescription(nullable(req.get("description")));
        l.setContent(nullable(req.get("content")));
        l.setMaterialType(nonEmpty(req.get("materialType"), "lesson"));
        l.setFileName(nullable(req.get("fileName")));
        l.setFileUrl(nullable(req.get("fileUrl")));
        l.setMemoFileName(nullable(req.get("memoFileName")));
        l.setMemoUrl(nullable(req.get("memoUrl")));
        l.setMemoNotes(nullable(req.get("memoNotes")));
        l.setVideoUrl(nullable(req.get("videoUrl")));
        l.setVideoPlatform(nonEmpty(req.get("videoPlatform"), "none"));
        l.setPriority(nonEmpty(req.get("priority"), "normal"));
        l.setOrderIndex(req.get("orderIndex") instanceof Number n ? n.intValue() : 0);
        l.setPublished(!Boolean.FALSE.equals(req.get("isPublished")));
        l.setTeacherUid(nonEmpty(req.get("teacherUid"), principal.uid()));
        l.setTeacherName(nonEmpty(req.get("teacherName"), principal.fullName()));
        l.setGroupIdsJson(json.toJson(req.getOrDefault("groupIds", List.of())));
        l.setCreatedAt(Instant.now());
        l.setUpdatedAt(Instant.now());

        lessonRepo.save(l);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toLesson(l));
    }

    @RequestMapping(value = "/lessons/{id}", method = {RequestMethod.PATCH, RequestMethod.PUT})
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> updateLesson(
            @PathVariable String id,
            @RequestBody Map<String, Object> updates
    ) {
        LessonEntity l = lessonRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Lesson not found."));

        if (updates.containsKey("subjectId")) l.setSubjectId(str(updates.get("subjectId")));
        if (updates.containsKey("grade")) l.setGrade(str(updates.get("grade")));
        if (updates.containsKey("term")) l.setTerm(nonEmpty(updates.get("term"), l.getTerm()));
        if (updates.containsKey("topic")) l.setTopic(nonEmpty(updates.get("topic"), l.getTopic()));
        if (updates.containsKey("moduleTitle")) l.setModuleTitle(nonEmpty(updates.get("moduleTitle"), l.getModuleTitle()));
        if (updates.containsKey("title")) l.setTitle(nonEmpty(updates.get("title"), l.getTitle()));
        if (updates.containsKey("description")) l.setDescription(nullable(updates.get("description")));
        if (updates.containsKey("content")) l.setContent(nullable(updates.get("content")));
        if (updates.containsKey("materialType")) l.setMaterialType(nonEmpty(updates.get("materialType"), l.getMaterialType()));
        if (updates.containsKey("fileName")) l.setFileName(nullable(updates.get("fileName")));
        if (updates.containsKey("fileUrl")) l.setFileUrl(nullable(updates.get("fileUrl")));
        if (updates.containsKey("memoFileName")) l.setMemoFileName(nullable(updates.get("memoFileName")));
        if (updates.containsKey("memoUrl")) l.setMemoUrl(nullable(updates.get("memoUrl")));
        if (updates.containsKey("memoNotes")) l.setMemoNotes(nullable(updates.get("memoNotes")));
        if (updates.containsKey("videoUrl")) l.setVideoUrl(nullable(updates.get("videoUrl")));
        if (updates.containsKey("videoPlatform")) l.setVideoPlatform(nonEmpty(updates.get("videoPlatform"), "none"));
        if (updates.containsKey("priority")) l.setPriority(nonEmpty(updates.get("priority"), "normal"));
        if (updates.get("orderIndex") instanceof Number n) l.setOrderIndex(n.intValue());
        if (updates.containsKey("isPublished")) l.setPublished(Boolean.TRUE.equals(updates.get("isPublished")));
        if (updates.containsKey("groupIds")) l.setGroupIdsJson(json.toJson(updates.get("groupIds")));
        l.setUpdatedAt(Instant.now());

        lessonRepo.save(l);
        return ResponseEntity.ok(mapper.toLesson(l));
    }

    @DeleteMapping("/lessons/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> deleteLesson(@PathVariable String id) {
        lessonRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @PutMapping("/lesson-progress")
    public ResponseEntity<Map<String, Object>> upsertProgress(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        String lessonId = str(req.get("lessonId"));
        String subjectId = str(req.get("subjectId"));
        String learnerUid = "learner".equalsIgnoreCase(principal.role())
                ? principal.uid()
                : nonEmpty(req.get("learnerUid"), principal.uid());
        if (lessonId.isEmpty() || subjectId.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "lessonId and subjectId are required.");
        }
        String id = nonEmpty(req.get("id"), learnerUid + "__" + lessonId);

        LessonProgressEntity p = progressRepo.findById(id).orElseGet(LessonProgressEntity::new);
        p.setId(id);
        p.setLessonId(lessonId);
        p.setSubjectId(subjectId);
        p.setLearnerUid(learnerUid);
        p.setParentUidsJson(json.toJson(req.getOrDefault("parentUids", List.of())));
        p.setCompleted(Boolean.TRUE.equals(req.get("completed")));
        int pct = req.get("progressPercent") instanceof Number n ? n.intValue() : (p.isCompleted() ? 100 : 0);
        p.setProgressPercent(Math.max(0, Math.min(100, pct)));
        p.setUpdatedAt(Instant.now());

        progressRepo.save(p);
        return ResponseEntity.ok(mapper.toLessonProgress(p));
    }

    private static String str(Object o) {
        return o == null ? "" : String.valueOf(o).trim();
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
