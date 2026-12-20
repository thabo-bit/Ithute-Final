package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_subjects")
public class SubjectEntity {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, length = 160)
    private String name;

    @Column(nullable = false, length = 40)
    private String code;

    @Column(nullable = false, length = 40)
    private String phase;

    @Column(columnDefinition = "TEXT")
    private String gradesJson = "[]";

    @Column(length = 60)
    private String category = "Core";

    private boolean isHomeLanguage = false;

    @Column(length = 20)
    private String languageLevel = "None";

    @Column(length = 100)
    private String officialLanguageName;

    @Column(columnDefinition = "TEXT")
    private String learningAreasJson = "[]";

    @Column(columnDefinition = "TEXT")
    private String topicsByGradeJson = "{}";

    @Column(length = 600)
    private String description;

    @Column(length = 20)
    private String status = "active";

    @Column(length = 30)
    private String accentColor = "#2457A6";

    @Column(columnDefinition = "TEXT")
    private String teacherUidsJson = "[]";

    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getPhase() { return phase; }
    public void setPhase(String phase) { this.phase = phase; }
    public String getGradesJson() { return gradesJson; }
    public void setGradesJson(String gradesJson) { this.gradesJson = gradesJson; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public boolean isHomeLanguage() { return isHomeLanguage; }
    public void setHomeLanguage(boolean homeLanguage) { isHomeLanguage = homeLanguage; }
    public String getLanguageLevel() { return languageLevel; }
    public void setLanguageLevel(String languageLevel) { this.languageLevel = languageLevel; }
    public String getOfficialLanguageName() { return officialLanguageName; }
    public void setOfficialLanguageName(String officialLanguageName) { this.officialLanguageName = officialLanguageName; }
    public String getLearningAreasJson() { return learningAreasJson; }
    public void setLearningAreasJson(String learningAreasJson) { this.learningAreasJson = learningAreasJson; }
    public String getTopicsByGradeJson() { return topicsByGradeJson; }
    public void setTopicsByGradeJson(String topicsByGradeJson) { this.topicsByGradeJson = topicsByGradeJson; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getAccentColor() { return accentColor; }
    public void setAccentColor(String accentColor) { this.accentColor = accentColor; }
    public String getTeacherUidsJson() { return teacherUidsJson; }
    public void setTeacherUidsJson(String teacherUidsJson) { this.teacherUidsJson = teacherUidsJson; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
