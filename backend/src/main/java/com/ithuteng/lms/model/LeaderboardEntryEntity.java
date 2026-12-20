package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_leaderboard")
public class LeaderboardEntryEntity {
    @Id
    @Column(length = 160)
    private String id;

    @Column(nullable = false, length = 120)
    private String subjectId;

    @Column(nullable = false, length = 40)
    private String grade;

    @Column(nullable = false, length = 120)
    private String learnerUid;

    @Column(nullable = false, length = 120)
    private String maskedName;

    private int averageScore = 0;
    private int assessmentsCount = 0;
    private Instant updatedAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getSubjectId() { return subjectId; }
    public void setSubjectId(String subjectId) { this.subjectId = subjectId; }
    public String getGrade() { return grade; }
    public void setGrade(String grade) { this.grade = grade; }
    public String getLearnerUid() { return learnerUid; }
    public void setLearnerUid(String learnerUid) { this.learnerUid = learnerUid; }
    public String getMaskedName() { return maskedName; }
    public void setMaskedName(String maskedName) { this.maskedName = maskedName; }
    public int getAverageScore() { return averageScore; }
    public void setAverageScore(int averageScore) { this.averageScore = averageScore; }
    public int getAssessmentsCount() { return assessmentsCount; }
    public void setAssessmentsCount(int assessmentsCount) { this.assessmentsCount = assessmentsCount; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
