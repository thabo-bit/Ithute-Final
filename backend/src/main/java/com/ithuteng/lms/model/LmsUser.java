package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_users", indexes = {
        @Index(name = "idx_lms_users_email", columnList = "email", unique = true),
        @Index(name = "idx_lms_users_role", columnList = "role")
})
public class LmsUser {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, unique = true, length = 190)
    private String email;

    @Column(nullable = false, length = 160)
    private String fullName;

    @Column(length = 100)
    private String username;

    @Column(nullable = false, length = 30)
    private String role; // admin | teacher | learner | parent

    @Column(nullable = false, length = 255)
    private String passwordHash;

    @Column(length = 40)
    private String schoolPhase;

    @Column(length = 40)
    private String grade;

    @Column(length = 120)
    private String streamId;

    @Column(length = 160)
    private String streamName;

    @Column(length = 120)
    private String homeLanguageId;

    @Column(length = 40)
    private String phone;

    @Column(nullable = false, length = 30)
    private String status = "active";

    private boolean mustChangePasscode = false;

    @Column(columnDefinition = "TEXT")
    private String subjectIdsJson = "[]";

    @Column(columnDefinition = "TEXT")
    private String teachingAssignmentsJson = "[]";

    @Column(columnDefinition = "TEXT")
    private String groupIdsJson = "[]";

    @Column(columnDefinition = "TEXT")
    private String parentIdsJson = "[]";

    @Column(columnDefinition = "TEXT")
    private String childIdsJson = "[]";

    @Column(columnDefinition = "TEXT")
    private String teacherIdsJson = "[]";

    private int streakDays = 0;

    @Column(columnDefinition = "TEXT")
    private String badgesJson = "[]";

    @Column(length = 120)
    private String createdByUid;

    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
    public String getPasswordHash() { return passwordHash; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }
    public String getSchoolPhase() { return schoolPhase; }
    public void setSchoolPhase(String schoolPhase) { this.schoolPhase = schoolPhase; }
    public String getGrade() { return grade; }
    public void setGrade(String grade) { this.grade = grade; }
    public String getStreamId() { return streamId; }
    public void setStreamId(String streamId) { this.streamId = streamId; }
    public String getStreamName() { return streamName; }
    public void setStreamName(String streamName) { this.streamName = streamName; }
    public String getHomeLanguageId() { return homeLanguageId; }
    public void setHomeLanguageId(String homeLanguageId) { this.homeLanguageId = homeLanguageId; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public boolean isMustChangePasscode() { return mustChangePasscode; }
    public void setMustChangePasscode(boolean mustChangePasscode) { this.mustChangePasscode = mustChangePasscode; }
    public String getSubjectIdsJson() { return subjectIdsJson; }
    public void setSubjectIdsJson(String subjectIdsJson) { this.subjectIdsJson = subjectIdsJson; }
    public String getTeachingAssignmentsJson() { return teachingAssignmentsJson; }
    public void setTeachingAssignmentsJson(String teachingAssignmentsJson) { this.teachingAssignmentsJson = teachingAssignmentsJson; }
    public String getGroupIdsJson() { return groupIdsJson; }
    public void setGroupIdsJson(String groupIdsJson) { this.groupIdsJson = groupIdsJson; }
    public String getParentIdsJson() { return parentIdsJson; }
    public void setParentIdsJson(String parentIdsJson) { this.parentIdsJson = parentIdsJson; }
    public String getChildIdsJson() { return childIdsJson; }
    public void setChildIdsJson(String childIdsJson) { this.childIdsJson = childIdsJson; }
    public String getTeacherIdsJson() { return teacherIdsJson; }
    public void setTeacherIdsJson(String teacherIdsJson) { this.teacherIdsJson = teacherIdsJson; }
    public int getStreakDays() { return streakDays; }
    public void setStreakDays(int streakDays) { this.streakDays = streakDays; }
    public String getBadgesJson() { return badgesJson; }
    public void setBadgesJson(String badgesJson) { this.badgesJson = badgesJson; }
    public String getCreatedByUid() { return createdByUid; }
    public void setCreatedByUid(String createdByUid) { this.createdByUid = createdByUid; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
