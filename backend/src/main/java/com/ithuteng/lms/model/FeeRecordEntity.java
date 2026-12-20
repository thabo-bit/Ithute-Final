package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_fees")
public class FeeRecordEntity {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, length = 120)
    private String learnerUid;

    @Column(nullable = false, length = 160)
    private String learnerName;

    @Column(columnDefinition = "TEXT")
    private String parentUidsJson = "[]";

    private double amountZar = 0;

    @Column(length = 500)
    private String description;

    @Column(length = 40)
    private String dueDate;

    @Column(nullable = false, length = 20)
    private String status = "unpaid";

    @Column(length = 500)
    private String message;

    @Column(length = 120)
    private String createdByUid;

    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getLearnerUid() { return learnerUid; }
    public void setLearnerUid(String learnerUid) { this.learnerUid = learnerUid; }
    public String getLearnerName() { return learnerName; }
    public void setLearnerName(String learnerName) { this.learnerName = learnerName; }
    public String getParentUidsJson() { return parentUidsJson; }
    public void setParentUidsJson(String parentUidsJson) { this.parentUidsJson = parentUidsJson; }
    public double getAmountZar() { return amountZar; }
    public void setAmountZar(double amountZar) { this.amountZar = amountZar; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getDueDate() { return dueDate; }
    public void setDueDate(String dueDate) { this.dueDate = dueDate; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }
    public String getCreatedByUid() { return createdByUid; }
    public void setCreatedByUid(String createdByUid) { this.createdByUid = createdByUid; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
