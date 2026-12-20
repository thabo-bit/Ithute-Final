package com.ithuteng.lms.controller;

import com.ithuteng.lms.config.JsonHelper;
import com.ithuteng.lms.exception.ApiException;
import com.ithuteng.lms.model.LearningGroupEntity;
import com.ithuteng.lms.model.LmsUser;
import com.ithuteng.lms.repository.LearningGroupRepository;
import com.ithuteng.lms.repository.LmsUserRepository;
import com.ithuteng.lms.security.JwtPrincipal;
import com.ithuteng.lms.service.PortalMapperService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api")
public class DirectoryGroupController {

    private final LmsUserRepository userRepo;
    private final LearningGroupRepository groupRepo;
    private final PasswordEncoder passwordEncoder;
    private final JsonHelper json;
    private final PortalMapperService mapper;
    private final SecureRandom random = new SecureRandom();

    public DirectoryGroupController(
            LmsUserRepository userRepo,
            LearningGroupRepository groupRepo,
            PasswordEncoder passwordEncoder,
            JsonHelper json,
            PortalMapperService mapper
    ) {
        this.userRepo = userRepo;
        this.groupRepo = groupRepo;
        this.passwordEncoder = passwordEncoder;
        this.json = json;
        this.mapper = mapper;
    }

    @SuppressWarnings("unchecked")
    @PostMapping("/directory")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> createDirectoryMember(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        Map<String, Object> member = req.get("member") instanceof Map<?, ?> m
                ? (Map<String, Object>) m
                : req;
        String initialPassword = rawStr(req.get("initialPassword"));

        String fullName = str(member.get("fullName"));
        String email = str(member.get("email")).toLowerCase();
        String role = nonEmpty(member.get("role"), "learner").toLowerCase();
        if (fullName.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Full name is required.");
        }
        String username = nonEmpty(member.get("username"), fullName.toLowerCase().replaceAll("[^a-z0-9]+", "."));
        if (email.isEmpty()) {
            email = username + "." + UUID.randomUUID().toString().substring(0, 4) + "@ithuteng.co.za";
        }
        if (userRepo.existsByEmailIgnoreCase(email)) {
            throw new ApiException(HttpStatus.CONFLICT, "An account with email " + email + " already exists.");
        }

        String rawPass = initialPassword.length() >= 8 ? initialPassword : generateFallbackPassword();
        String grade = nullable(member.get("grade"));
        String phase = !str(member.get("schoolPhase")).isEmpty()
                ? str(member.get("schoolPhase"))
                : (grade != null ? mapper.getPhaseForGrade(grade) : null);

        LmsUser u = new LmsUser();
        u.setId(nonEmpty(member.get("id"), mapper.newId(role)));
        u.setEmail(email);
        u.setFullName(fullName);
        u.setUsername(username);
        u.setRole(role);
        u.setPasswordHash(passwordEncoder.encode(rawPass));
        u.setSchoolPhase(phase);
        u.setGrade(grade);
        u.setStreamId(nullable(member.get("streamId")));
        u.setStreamName(nullable(member.get("streamName")));
        u.setHomeLanguageId(nullable(member.get("homeLanguageId")));
        u.setStatus(nonEmpty(member.get("status"), "active"));
        u.setMustChangePasscode(Boolean.TRUE.equals(member.get("mustChangePasscode")));
        u.setSubjectIdsJson(json.toJson(member.getOrDefault("subjectIds", List.of())));
        u.setTeachingAssignmentsJson(json.toJson(member.getOrDefault("teachingAssignments", List.of())));
        u.setGroupIdsJson(json.toJson(member.getOrDefault("groupIds", List.of())));
        u.setTeacherIdsJson(json.toJson(member.getOrDefault("teacherIds", List.of())));
        u.setParentIdsJson(json.toJson(member.getOrDefault("parentIds", List.of())));
        u.setChildIdsJson(json.toJson(member.getOrDefault("childIds", List.of())));
        u.setBadgesJson(json.toJson(member.getOrDefault("badges", List.of())));
        u.setCreatedByUid(principal.uid());
        u.setCreatedAt(Instant.now());
        u.setUpdatedAt(Instant.now());

        userRepo.save(u);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toDirectoryMember(u));
    }

    @RequestMapping(value = "/directory/{id}", method = {RequestMethod.PATCH, RequestMethod.PUT})
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> updateDirectoryMember(
            @PathVariable String id,
            @RequestBody Map<String, Object> updates
    ) {
        LmsUser u = userRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Directory member not found."));

        if (updates.containsKey("fullName")) u.setFullName(nonEmpty(updates.get("fullName"), u.getFullName()));
        if (updates.containsKey("email") && !str(updates.get("email")).isEmpty()) {
            u.setEmail(str(updates.get("email")).toLowerCase());
        }
        if (updates.containsKey("username")) u.setUsername(nonEmpty(updates.get("username"), u.getUsername()));
        if (updates.containsKey("role")) u.setRole(nonEmpty(updates.get("role"), u.getRole()).toLowerCase());
        if (updates.containsKey("grade")) {
            String grade = nullable(updates.get("grade"));
            u.setGrade(grade);
            if (!updates.containsKey("schoolPhase") && grade != null) {
                u.setSchoolPhase(mapper.getPhaseForGrade(grade));
            }
        }
        if (updates.containsKey("schoolPhase")) u.setSchoolPhase(nullable(updates.get("schoolPhase")));
        if (updates.containsKey("streamId")) u.setStreamId(nullable(updates.get("streamId")));
        if (updates.containsKey("streamName")) u.setStreamName(nullable(updates.get("streamName")));
        if (updates.containsKey("homeLanguageId")) u.setHomeLanguageId(nullable(updates.get("homeLanguageId")));
        if (updates.containsKey("status")) u.setStatus(nonEmpty(updates.get("status"), u.getStatus()));
        if (updates.containsKey("mustChangePasscode")) u.setMustChangePasscode(Boolean.TRUE.equals(updates.get("mustChangePasscode")));
        if (updates.containsKey("subjectIds")) u.setSubjectIdsJson(json.toJson(updates.get("subjectIds")));
        if (updates.containsKey("teachingAssignments")) u.setTeachingAssignmentsJson(json.toJson(updates.get("teachingAssignments")));
        if (updates.containsKey("groupIds")) u.setGroupIdsJson(json.toJson(updates.get("groupIds")));
        if (updates.containsKey("teacherIds")) u.setTeacherIdsJson(json.toJson(updates.get("teacherIds")));
        if (updates.containsKey("parentIds")) u.setParentIdsJson(json.toJson(updates.get("parentIds")));
        if (updates.containsKey("childIds")) u.setChildIdsJson(json.toJson(updates.get("childIds")));
        if (updates.get("streakDays") instanceof Number n) u.setStreakDays(n.intValue());
        if (updates.containsKey("badges")) u.setBadgesJson(json.toJson(updates.get("badges")));
        u.setUpdatedAt(Instant.now());

        userRepo.save(u);
        return ResponseEntity.ok(mapper.toDirectoryMember(u));
    }

    @DeleteMapping("/directory/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> deleteDirectoryMember(@PathVariable String id) {
        userRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @SuppressWarnings("unchecked")
    @PostMapping("/directory/bulk-import")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> bulkImportLearners(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        List<Map<String, Object>> rows = req.get("rows") instanceof List<?> l
                ? (List<Map<String, Object>>) l
                : List.of();
        List<Map<String, Object>> created = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String fullName = str(row.get("fullName"));
            String grade = nonEmpty(row.get("grade"), "Grade 10");
            if (fullName.isEmpty()) continue;

            String slug = fullName.toLowerCase().replaceAll("[^a-z0-9]+", ".");
            String suffix = UUID.randomUUID().toString().substring(0, 5);
            String email = slug + "." + suffix + "@ithuteng.co.za";

            LmsUser u = new LmsUser();
            u.setId(mapper.newId("learner"));
            u.setFullName(fullName);
            u.setUsername(slug + "." + suffix);
            u.setEmail(email);
            u.setRole("learner");
            u.setGrade(grade);
            u.setSchoolPhase(mapper.getPhaseForGrade(grade));
            u.setHomeLanguageId(nullable(row.get("homeLanguageId")));
            u.setSubjectIdsJson(json.toJson(row.getOrDefault("subjectIds", List.of())));
            u.setStatus("active");
            u.setMustChangePasscode(true);
            u.setPasswordHash(passwordEncoder.encode(generateFallbackPassword()));
            u.setCreatedByUid(principal.uid());
            u.setCreatedAt(Instant.now());
            u.setUpdatedAt(Instant.now());

            userRepo.save(u);
            created.add(mapper.toDirectoryMember(u));
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "importedCount", created.size(),
                "members", created
        ));
    }

    @GetMapping("/groups")
    public ResponseEntity<List<Map<String, Object>>> listGroups() {
        return ResponseEntity.ok(
                groupRepo.findAllByOrderByGradeAscNameAsc().stream()
                        .map(mapper::toGroup)
                        .toList()
        );
    }

    @PostMapping("/groups")
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> createGroup(
            @RequestBody Map<String, Object> req,
            @AuthenticationPrincipal JwtPrincipal principal
    ) {
        String name = str(req.get("name"));
        String grade = nonEmpty(req.get("grade"), "Grade 10");
        if (name.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Group name is required.");
        }
        LearningGroupEntity g = new LearningGroupEntity();
        g.setId(mapper.newId("grp"));
        g.setName(name);
        g.setGrade(grade);
        g.setDescription(nullable(req.get("description")));
        g.setSubjectIdsJson(json.toJson(req.getOrDefault("subjectIds", List.of())));
        g.setTeacherIdsJson(json.toJson(req.getOrDefault("teacherIds", List.of())));
        g.setLearnerIdsJson(json.toJson(req.getOrDefault("learnerIds", List.of())));
        g.setCreatedByUid(principal.uid());
        g.setCreatedAt(Instant.now());
        g.setUpdatedAt(Instant.now());

        groupRepo.save(g);
        return ResponseEntity.status(HttpStatus.CREATED).body(mapper.toGroup(g));
    }

    @RequestMapping(value = "/groups/{id}", method = {RequestMethod.PATCH, RequestMethod.PUT})
    @PreAuthorize("hasAnyRole('ADMIN','TEACHER')")
    public ResponseEntity<Map<String, Object>> updateGroup(
            @PathVariable String id,
            @RequestBody Map<String, Object> updates
    ) {
        LearningGroupEntity g = groupRepo.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Study group not found."));

        if (updates.containsKey("name")) g.setName(nonEmpty(updates.get("name"), g.getName()));
        if (updates.containsKey("grade")) g.setGrade(nonEmpty(updates.get("grade"), g.getGrade()));
        if (updates.containsKey("description")) g.setDescription(nullable(updates.get("description")));
        if (updates.containsKey("subjectIds")) g.setSubjectIdsJson(json.toJson(updates.get("subjectIds")));
        if (updates.containsKey("teacherIds")) g.setTeacherIdsJson(json.toJson(updates.get("teacherIds")));
        if (updates.containsKey("learnerIds")) g.setLearnerIdsJson(json.toJson(updates.get("learnerIds")));
        g.setUpdatedAt(Instant.now());

        groupRepo.save(g);
        return ResponseEntity.ok(mapper.toGroup(g));
    }

    @DeleteMapping("/groups/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> deleteGroup(@PathVariable String id) {
        groupRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    private String generateFallbackPassword() {
        String chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
        StringBuilder sb = new StringBuilder("Ithuteng");
        for (int i = 0; i < 6; i++) {
            sb.append(chars.charAt(random.nextInt(chars.length())));
        }
        return sb.toString();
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
