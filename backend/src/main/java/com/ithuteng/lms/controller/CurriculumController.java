package com.ithuteng.lms.controller;

import com.ithuteng.lms.config.JsonHelper;
import com.ithuteng.lms.exception.ApiException;
import com.ithuteng.lms.model.GradeBundleEntity;
import com.ithuteng.lms.model.PortalSettingEntity;
import com.ithuteng.lms.model.SubjectEntity;
import com.ithuteng.lms.model.SubjectStreamEntity;
import com.ithuteng.lms.repository.GradeBundleRepository;
import com.ithuteng.lms.repository.PortalSettingRepository;
import com.ithuteng.lms.repository.SubjectRepository;
import com.ithuteng.lms.repository.SubjectStreamRepository;
import com.ithuteng.lms.security.JwtPrincipal;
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
public class CurriculumController {

    private final SubjectRepository subjectRepo;
    private final GradeBundleRepository bundleRepo;
    private final SubjectStreamRepository streamRepo;
    private final PortalSettingRepository settingRepo;
    private final JsonHelper json;
    private final PortalMapperService mapper;

    public CurriculumController(
            SubjectRepository subjectRepo,
            GradeBundleRepository bundleRepo,
            SubjectStreamRepository streamRepo,
            PortalSettingRepository settingRepo,
            JsonHelper json,
            PortalMapperService mapper
    ) {
        this.subjectRepo = subjectRepo;
        this.bundleRepo = bundleRepo;
        this.streamRepo = streamRepo;
        this.settingRepo = settingRepo;
        this.json = json;
        this.mapper = mapper;
    }

    @GetMapping("/subjects")
    public ResponseEntity<List<Map<String, Object>>> listSubjects() {
        return ResponseEntity.ok(subjectRepo.findAllByOrderByNameAsc().stream().map(mapper::toSubject).toList());
    }

    @PostMapping("/subjects")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> createSubject(@RequestBody Map<String, Object> req) {
        String id = str(req.get("id"));
        SubjectEntity s = new SubjectEntity();
        s.setId(id.isEmpty() ? mapper.newId("subj") : id);
        s.setCreatedAt(Instant.now());
        applySubject(s, req);
        subjectRepo.save(s);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toSubject(s));
    }

    @PutMapping("/subjects/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> updateSubject(
            @PathVariable String id,
            @RequestBody Map<String, Object> req
    ) {
        SubjectEntity s = subjectRepo.findById(id).orElseGet(() -> {
            SubjectEntity n = new SubjectEntity();
            n.setId(id);
            n.setCreatedAt(Instant.now());
            return n;
        });
        applySubject(s, req);
        subjectRepo.save(s);
        return ResponseEntity.ok(mapper.toSubject(s));
    }

    @DeleteMapping("/subjects/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> deleteSubject(@PathVariable String id) {
        subjectRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @PutMapping("/grade-bundles/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> saveGradeBundle(
            @PathVariable String id,
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        GradeBundleEntity b = bundleRepo.findById(id).orElseGet(() -> {
            GradeBundleEntity n = new GradeBundleEntity();
            n.setId(id);
            return n;
        });
        String grade = str(req.get("grade"));
        if (grade.isEmpty()) grade = id.replace("bundle-", "").replace("-", " ");
        b.setGrade(grade);
        b.setPhase(!str(req.get("phase")).isEmpty() ? str(req.get("phase")) : mapper.getPhaseForGrade(grade));
        b.setAutoSubjectIdsJson(json.toJson(req.getOrDefault("autoSubjectIds", List.of())));
        b.setUpdatedByUid(principal.uid());
        b.setUpdatedAt(Instant.now());
        bundleRepo.save(b);
        return ResponseEntity.ok(mapper.toGradeBundle(b));
    }

    @PostMapping("/subject-streams")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> createStream(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        String id = str(req.get("id"));
        SubjectStreamEntity s = new SubjectStreamEntity();
        s.setId(id.isEmpty() ? mapper.newId("stream") : id);
        s.setCreatedByUid(principal.uid());
        s.setCreatedAt(Instant.now());
        applyStream(s, req);
        streamRepo.save(s);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toSubjectStream(s));
    }

    @PutMapping("/subject-streams/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> updateStream(
            @PathVariable String id,
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        SubjectStreamEntity s = streamRepo.findById(id).orElseGet(() -> {
            SubjectStreamEntity n = new SubjectStreamEntity();
            n.setId(id);
            n.setCreatedByUid(principal.uid());
            n.setCreatedAt(Instant.now());
            return n;
        });
        applyStream(s, req);
        streamRepo.save(s);
        return ResponseEntity.ok(mapper.toSubjectStream(s));
    }

    @DeleteMapping("/subject-streams/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> deleteStream(@PathVariable String id) {
        streamRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @PutMapping("/curriculum-config")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> saveCurriculumConfig(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        Map<String, Object> copy = new LinkedHashMap<>(req);
        copy.putIfAbsent("id", "curriculum-default");
        copy.put("updatedByUid", principal.uid());
        copy.put("updatedAt", Instant.now().toString());
        settingRepo.save(new PortalSettingEntity("curriculum_config", json.toJson(copy)));
        return ResponseEntity.ok(copy);
    }

    @PutMapping("/moderation-config")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> saveModerationConfig(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        Map<String, Object> copy = new LinkedHashMap<>(req);
        copy.put("updatedByUid", principal.uid());
        copy.put("updatedAt", Instant.now().toString());
        settingRepo.save(new PortalSettingEntity("moderation_config", json.toJson(copy)));
        return ResponseEntity.ok(copy);
    }

    private void applySubject(SubjectEntity s, Map<String, Object> req) {
        String name = str(req.get("name"));
        if (name.isEmpty()) throw new ApiException(HttpStatus.BAD_REQUEST, "Subject name is required.");
        s.setName(name);
        s.setCode(!str(req.get("code")).isEmpty() ? str(req.get("code")) : "SUBJ");
        s.setPhase(!str(req.get("phase")).isEmpty() ? str(req.get("phase")) : "FET");
        s.setGradesJson(json.toJson(req.getOrDefault("grades", List.of())));
        s.setCategory(!str(req.get("category")).isEmpty() ? str(req.get("category")) : "Core");
        s.setHomeLanguage(Boolean.TRUE.equals(req.get("isHomeLanguage")));
        s.setLanguageLevel(!str(req.get("languageLevel")).isEmpty() ? str(req.get("languageLevel")) : "None");
        s.setOfficialLanguageName(nullableStr(req.get("officialLanguageName")));
        s.setLearningAreasJson(json.toJson(req.getOrDefault("learningAreas", List.of())));
        s.setTopicsByGradeJson(json.toJson(req.getOrDefault("topicsByGrade", Map.of())));
        s.setDescription(nullableStr(req.get("description")));
        s.setStatus(!str(req.get("status")).isEmpty() ? str(req.get("status")) : "active");
        s.setAccentColor(!str(req.get("accentColor")).isEmpty() ? str(req.get("accentColor")) : "#2457A6");
        s.setTeacherUidsJson(json.toJson(req.getOrDefault("teacherUids", List.of())));
        s.setUpdatedAt(Instant.now());
    }

    private void applyStream(SubjectStreamEntity s, Map<String, Object> req) {
        String name = str(req.get("name"));
        String grade = str(req.get("grade"));
        if (name.isEmpty() || grade.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Stream name and grade are required.");
        }
        s.setName(name);
        s.setGrade(grade);
        s.setPhase(!str(req.get("phase")).isEmpty() ? str(req.get("phase")) : mapper.getPhaseForGrade(grade));
        s.setCompulsorySubjectIdsJson(json.toJson(req.getOrDefault("compulsorySubjectIds", List.of())));
        s.setStreamSubjectIdsJson(json.toJson(req.getOrDefault("streamSubjectIds", List.of())));
        s.setSubjectIdsJson(json.toJson(req.getOrDefault("subjectIds", List.of())));
        s.setDescription(nullableStr(req.get("description")));
        s.setUpdatedAt(Instant.now());
    }

    private static String str(Object o) {
        return o == null ? "" : String.valueOf(o).trim();
    }

    private static String nullableStr(Object o) {
        if (o == null) return null;
        String s = String.valueOf(o).trim();
        return s.isEmpty() ? null : s;
    }
}
