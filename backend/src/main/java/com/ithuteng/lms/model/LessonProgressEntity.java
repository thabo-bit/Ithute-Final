package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_lesson_progress")
public class LessonProgressEntity {
    @Id
    @Column(length = 160)
    private String id;

    @Column(nullable = false, length = 120)
    private String lessonId;

    @Column(nullable = false, length = 120)
    private String subjectId;

    @Column(nullable = false, length = 120)
    private String learnerUid;

    @Column(columnDefinition = "TEXT")
    private String parentUidsJson = "[]";

    private boolean completed = false;
    private int progressPercent = 0;
    private Instant updatedAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getLessonId() { return lessonId; }
    public void setLessonId(String lessonId) { this.lessonId = lessonId; }
    public String getSubjectId() { return subjectId; }
    public void setSubjectId(String subjectId) { this.subjectId = subjectId; }
    public String getLearnerUid() { return learnerUid; }
    public void setLearnerUid(String learnerUid) { this.learnerUid = learnerUid; }
    public String getParentUidsJson() { return parentUidsJson; }
    public void setParentUidsJson(String parentUidsJson) { this.parentUidsJson = parentUidsJson; }
    public boolean isCompleted() { return completed; }
    public void setCompleted(boolean completed) { this.completed = completed; }
    public int getProgressPercent() { return progressPercent; }
    public void setProgressPercent(int progressPercent) { this.progressPercent = progressPercent; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
