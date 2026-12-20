package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_attendance")
public class AttendanceRecordEntity {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, length = 30)
    private String date;

    @Column(length = 120)
    private String groupId;

    @Column(nullable = false, length = 120)
    private String subjectId;

    @Column(nullable = false, length = 120)
    private String learnerUid;

    @Column(length = 160)
    private String learnerName;

    @Column(columnDefinition = "TEXT")
    private String parentUidsJson = "[]";

    @Column(nullable = false, length = 20)
    private String status = "present";

    @Column(length = 500)
    private String notes;

    @Column(length = 120)
    private String recordedByUid;

    private Instant createdAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getDate() { return date; }
    public void setDate(String date) { this.date = date; }
    public String getGroupId() { return groupId; }
    public void setGroupId(String groupId) { this.groupId = groupId; }
    public String getSubjectId() { return subjectId; }
    public void setSubjectId(String subjectId) { this.subjectId = subjectId; }
    public String getLearnerUid() { return learnerUid; }
    public void setLearnerUid(String learnerUid) { this.learnerUid = learnerUid; }
    public String getLearnerName() { return learnerName; }
    public void setLearnerName(String learnerName) { this.learnerName = learnerName; }
    public String getParentUidsJson() { return parentUidsJson; }
    public void setParentUidsJson(String parentUidsJson) { this.parentUidsJson = parentUidsJson; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public String getRecordedByUid() { return recordedByUid; }
    public void setRecordedByUid(String recordedByUid) { this.recordedByUid = recordedByUid; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
