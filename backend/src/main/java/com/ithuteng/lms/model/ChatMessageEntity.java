package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "lms_chat_messages", indexes = {
        @Index(name = "idx_chat_msg_room", columnList = "roomId,createdAt")
})
public class ChatMessageEntity {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, length = 120)
    private String roomId;

    @Column(nullable = false, length = 120)
    private String senderUid;

    @Column(nullable = false, length = 160)
    private String senderName;

    @Column(nullable = false, length = 30)
    private String senderRole;

    @Column(columnDefinition = "TEXT")
    private String text = "";

    @Column(length = 1000)
    private String attachmentUrl;

    @Column(length = 255)
    private String attachmentName;

    @Column(length = 30)
    private String attachmentKind = "text";

    @Column(length = 100)
    private String attachmentMime;

    @Column(length = 120)
    private String replyToId;

    @Column(length = 160)
    private String replyToSender;

    @Column(length = 500)
    private String replyToText;

    @Column(columnDefinition = "TEXT")
    private String reactionsJson = "{}";

    private boolean deleted = false;

    @Column(length = 120)
    private String deletedByUid;

    private boolean edited = false;

    private Instant editedAt;

    private boolean flagged = false;

    @Column(length = 500)
    private String flagReason;

    @Column(length = 30)
    private String moderationStatus = "clean";

    private Instant createdAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getRoomId() { return roomId; }
    public void setRoomId(String roomId) { this.roomId = roomId; }
    public String getSenderUid() { return senderUid; }
    public void setSenderUid(String senderUid) { this.senderUid = senderUid; }
    public String getSenderName() { return senderName; }
    public void setSenderName(String senderName) { this.senderName = senderName; }
    public String getSenderRole() { return senderRole; }
    public void setSenderRole(String senderRole) { this.senderRole = senderRole; }
    public String getText() { return text; }
    public void setText(String text) { this.text = text; }
    public String getAttachmentUrl() { return attachmentUrl; }
    public void setAttachmentUrl(String attachmentUrl) { this.attachmentUrl = attachmentUrl; }
    public String getAttachmentName() { return attachmentName; }
    public void setAttachmentName(String attachmentName) { this.attachmentName = attachmentName; }
    public String getAttachmentKind() { return attachmentKind; }
    public void setAttachmentKind(String attachmentKind) { this.attachmentKind = attachmentKind; }
    public String getAttachmentMime() { return attachmentMime; }
    public void setAttachmentMime(String attachmentMime) { this.attachmentMime = attachmentMime; }
    public String getReplyToId() { return replyToId; }
    public void setReplyToId(String replyToId) { this.replyToId = replyToId; }
    public String getReplyToSender() { return replyToSender; }
    public void setReplyToSender(String replyToSender) { this.replyToSender = replyToSender; }
    public String getReplyToText() { return replyToText; }
    public void setReplyToText(String replyToText) { this.replyToText = replyToText; }
    public String getReactionsJson() { return reactionsJson; }
    public void setReactionsJson(String reactionsJson) { this.reactionsJson = reactionsJson; }
    public boolean isDeleted() { return deleted; }
    public void setDeleted(boolean deleted) { this.deleted = deleted; }
    public String getDeletedByUid() { return deletedByUid; }
    public void setDeletedByUid(String deletedByUid) { this.deletedByUid = deletedByUid; }
    public boolean isEdited() { return edited; }
    public void setEdited(boolean edited) { this.edited = edited; }
    public Instant getEditedAt() { return editedAt; }
    public void setEditedAt(Instant editedAt) { this.editedAt = editedAt; }
    public boolean isFlagged() { return flagged; }
    public void setFlagged(boolean flagged) { this.flagged = flagged; }
    public String getFlagReason() { return flagReason; }
    public void setFlagReason(String flagReason) { this.flagReason = flagReason; }
    public String getModerationStatus() { return moderationStatus; }
    public void setModerationStatus(String moderationStatus) { this.moderationStatus = moderationStatus; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
