package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_submissions")
public class SubmissionEntity {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, length = 120)
    private String assessmentId;

    @Column(length = 255)
    private String assessmentTitle;

    @Column(nullable = false, length = 120)
    private String subjectId;

    @Column(nullable = false, length = 120)
    private String learnerUid;

    @Column(length = 160)
    private String learnerName;

    @Column(columnDefinition = "TEXT")
    private String parentUidsJson = "[]";

    @Column(columnDefinition = "TEXT")
    private String answersJson = "[]";

    private Integer autoScore;
    private Integer finalScore;
    private int totalMarks = 10;
    private Integer percentage;
    private int fullscreenExitCount = 0;
    private boolean integrityFlagged = false;

    @Column(nullable = false, length = 30)
    private String status = "submitted";

    @Column(columnDefinition = "TEXT")
    private String teacherFeedback;

    @Column(length = 120)
    private String gradedByUid;

    @Column(columnDefinition = "TEXT")
    private String badgesJson = "[]";

    private Instant submittedAt = Instant.now();
    private Instant updatedAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getAssessmentId() { return assessmentId; }
    public void setAssessmentId(String assessmentId) { this.assessmentId = assessmentId; }
    public String getAssessmentTitle() { return assessmentTitle; }
    public void setAssessmentTitle(String assessmentTitle) { this.assessmentTitle = assessmentTitle; }
    public String getSubjectId() { return subjectId; }
    public void setSubjectId(String subjectId) { this.subjectId = subjectId; }
    public String getLearnerUid() { return learnerUid; }
    public void setLearnerUid(String learnerUid) { this.learnerUid = learnerUid; }
    public String getLearnerName() { return learnerName; }
    public void setLearnerName(String learnerName) { this.learnerName = learnerName; }
    public String getParentUidsJson() { return parentUidsJson; }
    public void setParentUidsJson(String parentUidsJson) { this.parentUidsJson = parentUidsJson; }
    public String getAnswersJson() { return answersJson; }
    public void setAnswersJson(String answersJson) { this.answersJson = answersJson; }
    public Integer getAutoScore() { return autoScore; }
    public void setAutoScore(Integer autoScore) { this.autoScore = autoScore; }
    public Integer getFinalScore() { return finalScore; }
    public void setFinalScore(Integer finalScore) { this.finalScore = finalScore; }
    public int getTotalMarks() { return totalMarks; }
    public void setTotalMarks(int totalMarks) { this.totalMarks = totalMarks; }
    public Integer getPercentage() { return percentage; }
    public void setPercentage(Integer percentage) { this.percentage = percentage; }
    public int getFullscreenExitCount() { return fullscreenExitCount; }
    public void setFullscreenExitCount(int fullscreenExitCount) { this.fullscreenExitCount = fullscreenExitCount; }
    public boolean isIntegrityFlagged() { return integrityFlagged; }
    public void setIntegrityFlagged(boolean integrityFlagged) { this.integrityFlagged = integrityFlagged; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getTeacherFeedback() { return teacherFeedback; }
    public void setTeacherFeedback(String teacherFeedback) { this.teacherFeedback = teacherFeedback; }
    public String getGradedByUid() { return gradedByUid; }
    public void setGradedByUid(String gradedByUid) { this.gradedByUid = gradedByUid; }
    public String getBadgesJson() { return badgesJson; }
    public void setBadgesJson(String badgesJson) { this.badgesJson = badgesJson; }
    public Instant getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(Instant submittedAt) { this.submittedAt = submittedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
