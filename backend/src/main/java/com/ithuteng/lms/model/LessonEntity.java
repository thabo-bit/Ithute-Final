package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_lessons")
public class LessonEntity {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, length = 120)
    private String subjectId;

    @Column(nullable = false, length = 40)
    private String grade;

    @Column(length = 40)
    private String term = "Term 1";

    @Column(length = 200)
    private String topic = "General";

    @Column(length = 200)
    private String moduleTitle = "Module 1";

    @Column(nullable = false, length = 255)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(columnDefinition = "TEXT")
    private String content;

    @Column(length = 40)
    private String materialType = "lesson";

    @Column(length = 255)
    private String fileName;

    @Column(length = 1000)
    private String fileUrl;

    @Column(length = 255)
    private String memoFileName;

    @Column(length = 1000)
    private String memoUrl;

    @Column(columnDefinition = "TEXT")
    private String memoNotes;

    @Column(length = 1000)
    private String videoUrl;

    @Column(length = 40)
    private String videoPlatform = "none";

    @Column(length = 30)
    private String priority = "normal";

    private int orderIndex = 0;

    private boolean isPublished = true;

    @Column(length = 120)
    private String teacherUid;

    @Column(length = 160)
    private String teacherName;

    @Column(columnDefinition = "TEXT")
    private String groupIdsJson = "[]";

    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getSubjectId() { return subjectId; }
    public void setSubjectId(String subjectId) { this.subjectId = subjectId; }
    public String getGrade() { return grade; }
    public void setGrade(String grade) { this.grade = grade; }
    public String getTerm() { return term; }
    public void setTerm(String term) { this.term = term; }
    public String getTopic() { return topic; }
    public void setTopic(String topic) { this.topic = topic; }
    public String getModuleTitle() { return moduleTitle; }
    public void setModuleTitle(String moduleTitle) { this.moduleTitle = moduleTitle; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getContent() { return content; }
    public void setContent(String content) { this.content = content; }
    public String getMaterialType() { return materialType; }
    public void setMaterialType(String materialType) { this.materialType = materialType; }
    public String getFileName() { return fileName; }
    public void setFileName(String fileName) { this.fileName = fileName; }
    public String getFileUrl() { return fileUrl; }
    public void setFileUrl(String fileUrl) { this.fileUrl = fileUrl; }
    public String getMemoFileName() { return memoFileName; }
    public void setMemoFileName(String memoFileName) { this.memoFileName = memoFileName; }
    public String getMemoUrl() { return memoUrl; }
    public void setMemoUrl(String memoUrl) { this.memoUrl = memoUrl; }
    public String getMemoNotes() { return memoNotes; }
    public void setMemoNotes(String memoNotes) { this.memoNotes = memoNotes; }
    public String getVideoUrl() { return videoUrl; }
    public void setVideoUrl(String videoUrl) { this.videoUrl = videoUrl; }
    public String getVideoPlatform() { return videoPlatform; }
    public void setVideoPlatform(String videoPlatform) { this.videoPlatform = videoPlatform; }
    public String getPriority() { return priority; }
    public void setPriority(String priority) { this.priority = priority; }
    public int getOrderIndex() { return orderIndex; }
    public void setOrderIndex(int orderIndex) { this.orderIndex = orderIndex; }
    public boolean isPublished() { return isPublished; }
    public void setPublished(boolean published) { isPublished = published; }
    public String getTeacherUid() { return teacherUid; }
    public void setTeacherUid(String teacherUid) { this.teacherUid = teacherUid; }
    public String getTeacherName() { return teacherName; }
    public void setTeacherName(String teacherName) { this.teacherName = teacherName; }
    public String getGroupIdsJson() { return groupIdsJson; }
    public void setGroupIdsJson(String groupIdsJson) { this.groupIdsJson = groupIdsJson; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
