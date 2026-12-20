package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_subject_streams")
public class SubjectStreamEntity {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, length = 160)
    private String name;

    @Column(nullable = false, length = 40)
    private String grade;

    @Column(nullable = false, length = 40)
    private String phase;

    @Column(columnDefinition = "TEXT")
    private String compulsorySubjectIdsJson = "[]";

    @Column(columnDefinition = "TEXT")
    private String streamSubjectIdsJson = "[]";

    @Column(columnDefinition = "TEXT")
    private String subjectIdsJson = "[]";

    @Column(length = 600)
    private String description;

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
    public String getPhase() { return phase; }
    public void setPhase(String phase) { this.phase = phase; }
    public String getCompulsorySubjectIdsJson() { return compulsorySubjectIdsJson; }
    public void setCompulsorySubjectIdsJson(String compulsorySubjectIdsJson) { this.compulsorySubjectIdsJson = compulsorySubjectIdsJson; }
    public String getStreamSubjectIdsJson() { return streamSubjectIdsJson; }
    public void setStreamSubjectIdsJson(String streamSubjectIdsJson) { this.streamSubjectIdsJson = streamSubjectIdsJson; }
    public String getSubjectIdsJson() { return subjectIdsJson; }
    public void setSubjectIdsJson(String subjectIdsJson) { this.subjectIdsJson = subjectIdsJson; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getCreatedByUid() { return createdByUid; }
    public void setCreatedByUid(String createdByUid) { this.createdByUid = createdByUid; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
