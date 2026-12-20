package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_study_plan")
public class StudyPlanItemEntity {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, length = 120)
    private String learnerUid;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(nullable = false, length = 120)
    private String subjectId;

    @Column(nullable = false, length = 40)
    private String dueDate;

    @Column(length = 30)
    private String priority = "normal";

    private boolean completed = false;
    private Instant createdAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getLearnerUid() { return learnerUid; }
    public void setLearnerUid(String learnerUid) { this.learnerUid = learnerUid; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getSubjectId() { return subjectId; }
    public void setSubjectId(String subjectId) { this.subjectId = subjectId; }
    public String getDueDate() { return dueDate; }
    public void setDueDate(String dueDate) { this.dueDate = dueDate; }
    public String getPriority() { return priority; }
    public void setPriority(String priority) { this.priority = priority; }
    public boolean isCompleted() { return completed; }
    public void setCompleted(boolean completed) { this.completed = completed; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
