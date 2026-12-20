package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_notifications")
public class NotificationEntity {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, length = 120)
    private String recipientUid;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String body;

    @Column(length = 40)
    private String type = "announcement";

    private boolean isRead = false;

    @Column(length = 60)
    private String linkTab;

    @Column(length = 120)
    private String createdByUid;

    private Instant createdAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getRecipientUid() { return recipientUid; }
    public void setRecipientUid(String recipientUid) { this.recipientUid = recipientUid; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getBody() { return body; }
    public void setBody(String body) { this.body = body; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public boolean isRead() { return isRead; }
    public void setRead(boolean read) { isRead = read; }
    public String getLinkTab() { return linkTab; }
    public void setLinkTab(String linkTab) { this.linkTab = linkTab; }
    public String getCreatedByUid() { return createdByUid; }
    public void setCreatedByUid(String createdByUid) { this.createdByUid = createdByUid; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
