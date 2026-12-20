package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_groups")
public class LearningGroupEntity {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, length = 160)
    private String name;

    @Column(nullable = false, length = 40)
    private String grade;

    @Column(length = 600)
    private String description;

    @Column(columnDefinition = "TEXT")
    private String subjectIdsJson = "[]";

    @Column(columnDefinition = "TEXT")
    private String teacherIdsJson = "[]";

    @Column(columnDefinition = "TEXT")
    private String learnerIdsJson = "[]";

    @Column(length = 120)
    private String createdByUid;

    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getGrade() { return grade; }
    public void setGrade(String grade) { this.grade = grade; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getSubjectIdsJson() { return subjectIdsJson; }
    public void setSubjectIdsJson(String subjectIdsJson) { this.subjectIdsJson = subjectIdsJson; }
    public String getTeacherIdsJson() { return teacherIdsJson; }
    public void setTeacherIdsJson(String teacherIdsJson) { this.teacherIdsJson = teacherIdsJson; }
    public String getLearnerIdsJson() { return learnerIdsJson; }
    public void setLearnerIdsJson(String learnerIdsJson) { this.learnerIdsJson = learnerIdsJson; }
    public String getCreatedByUid() { return createdByUid; }
    public void setCreatedByUid(String createdByUid) { this.createdByUid = createdByUid; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
