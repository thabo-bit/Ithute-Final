package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_assessments")
public class AssessmentEntity {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(length = 30)
    private String type = "quiz";

    @Column(nullable = false, length = 120)
    private String subjectId;

    @Column(nullable = false, length = 40)
    private String grade;

    @Column(length = 40)
    private String schoolPhase;

    @Column(length = 200)
    private String topic;

    @Column(columnDefinition = "TEXT")
    private String instructions;

    private int totalMarks = 10;
    private int passMark = 50;
    private Integer timeLimitMinutes;

    @Column(length = 40)
    private String openDate;

    @Column(length = 40)
    private String closeDate;

    @Column(length = 40)
    private String dueDate;

    @Column(nullable = false, length = 30)
    private String status = "draft";

    private boolean aiGenerated = false;
    private boolean allowRetry = false;
    private boolean randomizeQuestions = false;

    @Column(columnDefinition = "TEXT")
    private String questionsJson = "[]";

    @Column(length = 120)
    private String teacherUid;

    @Column(length = 160)
    private String teacherName;

    @Column(columnDefinition = "TEXT")
    private String groupIdsJson = "[]";

    @Column(length = 40)
    private String term;

    @Column(columnDefinition = "TEXT")
    private String imageUrl;

    @Column(length = 255)
    private String imageName;

    @Column(length = 500)
    private String imageObjectPath;

    @Column(length = 120)
    private String imageBucket;

    private boolean adminAcknowledged = false;

    @Column(length = 160)
    private String adminAcknowledgedBy;

    private Instant adminAcknowledgedAt;

    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getSubjectId() { return subjectId; }
    public void setSubjectId(String subjectId) { this.subjectId = subjectId; }
    public String getGrade() { return grade; }
    public void setGrade(String grade) { this.grade = grade; }
    public String getSchoolPhase() { return schoolPhase; }
    public void setSchoolPhase(String schoolPhase) { this.schoolPhase = schoolPhase; }
    public String getTopic() { return topic; }
    public void setTopic(String topic) { this.topic = topic; }
    public String getInstructions() { return instructions; }
    public void setInstructions(String instructions) { this.instructions = instructions; }
    public int getTotalMarks() { return totalMarks; }
    public void setTotalMarks(int totalMarks) { this.totalMarks = totalMarks; }
    public int getPassMark() { return passMark; }
    public void setPassMark(int passMark) { this.passMark = passMark; }
    public Integer getTimeLimitMinutes() { return timeLimitMinutes; }
    public void setTimeLimitMinutes(Integer timeLimitMinutes) { this.timeLimitMinutes = timeLimitMinutes; }
    public String getOpenDate() { return openDate; }
    public void setOpenDate(String openDate) { this.openDate = openDate; }
    public String getCloseDate() { return closeDate; }
    public void setCloseDate(String closeDate) { this.closeDate = closeDate; }
    public String getDueDate() { return dueDate; }
    public void setDueDate(String dueDate) { this.dueDate = dueDate; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public boolean isAiGenerated() { return aiGenerated; }
    public void setAiGenerated(boolean aiGenerated) { this.aiGenerated = aiGenerated; }
    public boolean isAllowRetry() { return allowRetry; }
    public void setAllowRetry(boolean allowRetry) { this.allowRetry = allowRetry; }
    public boolean isRandomizeQuestions() { return randomizeQuestions; }
    public void setRandomizeQuestions(boolean randomizeQuestions) { this.randomizeQuestions = randomizeQuestions; }
    public String getQuestionsJson() { return questionsJson; }
    public void setQuestionsJson(String questionsJson) { this.questionsJson = questionsJson; }
    public String getTeacherUid() { return teacherUid; }
    public void setTeacherUid(String teacherUid) { this.teacherUid = teacherUid; }
    public String getTeacherName() { return teacherName; }
    public void setTeacherName(String teacherName) { this.teacherName = teacherName; }
    public String getGroupIdsJson() { return groupIdsJson; }
    public void setGroupIdsJson(String groupIdsJson) { this.groupIdsJson = groupIdsJson; }
    public String getTerm() { return term; }
    public void setTerm(String term) { this.term = term; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getImageName() { return imageName; }
    public void setImageName(String imageName) { this.imageName = imageName; }
    public String getImageObjectPath() { return imageObjectPath; }
    public void setImageObjectPath(String imageObjectPath) { this.imageObjectPath = imageObjectPath; }
    public String getImageBucket() { return imageBucket; }
    public void setImageBucket(String imageBucket) { this.imageBucket = imageBucket; }
    public boolean isAdminAcknowledged() { return adminAcknowledged; }
    public void setAdminAcknowledged(boolean adminAcknowledged) { this.adminAcknowledged = adminAcknowledged; }
    public String getAdminAcknowledgedBy() { return adminAcknowledgedBy; }
    public void setAdminAcknowledgedBy(String adminAcknowledgedBy) { this.adminAcknowledgedBy = adminAcknowledgedBy; }
    public Instant getAdminAcknowledgedAt() { return adminAcknowledgedAt; }
    public void setAdminAcknowledgedAt(Instant adminAcknowledgedAt) { this.adminAcknowledgedAt = adminAcknowledgedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
