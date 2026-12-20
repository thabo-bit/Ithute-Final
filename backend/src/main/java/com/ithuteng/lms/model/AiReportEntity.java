package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_ai_reports")
public class AiReportEntity {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, length = 40)
    private String targetType = "learner";

    @Column(nullable = false, length = 120)
    private String targetUid;

    @Column(nullable = false, length = 160)
    private String targetName;

    @Column(columnDefinition = "TEXT")
    private String parentUidsJson = "[]";

    @Column(length = 120)
    private String subjectId;

    @Column(nullable = false, length = 100)
    private String statusLabel;

    @Column(columnDefinition = "TEXT")
    private String summary;

    @Column(columnDefinition = "TEXT")
    private String recommendationsJson = "[]";

    private boolean approvedForParent = false;

    @Column(length = 120)
    private String generatedByUid;

    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTargetType() { return targetType; }
    public void setTargetType(String targetType) { this.targetType = targetType; }
    public String getTargetUid() { return targetUid; }
    public void setTargetUid(String targetUid) { this.targetUid = targetUid; }
    public String getTargetName() { return targetName; }
    public void setTargetName(String targetName) { this.targetName = targetName; }
    public String getParentUidsJson() { return parentUidsJson; }
    public void setParentUidsJson(String parentUidsJson) { this.parentUidsJson = parentUidsJson; }
    public String getSubjectId() { return subjectId; }
    public void setSubjectId(String subjectId) { this.subjectId = subjectId; }
    public String getStatusLabel() { return statusLabel; }
    public void setStatusLabel(String statusLabel) { this.statusLabel = statusLabel; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public String getRecommendationsJson() { return recommendationsJson; }
    public void setRecommendationsJson(String recommendationsJson) { this.recommendationsJson = recommendationsJson; }
    public boolean isApprovedForParent() { return approvedForParent; }
    public void setApprovedForParent(boolean approvedForParent) { this.approvedForParent = approvedForParent; }
    public String getGeneratedByUid() { return generatedByUid; }
    public void setGeneratedByUid(String generatedByUid) { this.generatedByUid = generatedByUid; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
