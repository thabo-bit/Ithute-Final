package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_grade_bundles")
public class GradeBundleEntity {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, length = 40)
    private String grade;

    @Column(nullable = false, length = 40)
    private String phase;

    @Column(columnDefinition = "TEXT")
    private String autoSubjectIdsJson = "[]";

    @Column(length = 120)
    private String updatedByUid;

    private Instant updatedAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getGrade() { return grade; }
    public void setGrade(String grade) { this.grade = grade; }
    public String getPhase() { return phase; }
    public void setPhase(String phase) { this.phase = phase; }
    public String getAutoSubjectIdsJson() { return autoSubjectIdsJson; }
    public void setAutoSubjectIdsJson(String autoSubjectIdsJson) { this.autoSubjectIdsJson = autoSubjectIdsJson; }
    public String getUpdatedByUid() { return updatedByUid; }
    public void setUpdatedByUid(String updatedByUid) { this.updatedByUid = updatedByUid; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
