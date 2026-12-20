package com.ithuteng.lms.model;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Strictly anonymous poll ballot stored using an irreversible HMAC-SHA256 voterHash.
 */
@Entity
@Table(name = "lms_chat_poll_votes", indexes = {
        @Index(name = "idx_poll_vote_poll_voter", columnList = "pollId,voterHash")
})
public class ChatPollVoteEntity {
    @Id
    @Column(length = 120)
    private String id;

    @Column(nullable = false, length = 120)
    private String pollId;

    @Column(nullable = false, length = 128)
    private String voterHash;

    @Column(nullable = false, length = 120)
    private String optionId;

    private Instant createdAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getPollId() { return pollId; }
    public void setPollId(String pollId) { this.pollId = pollId; }
    public String getVoterHash() { return voterHash; }
    public void setVoterHash(String voterHash) { this.voterHash = voterHash; }
    public String getOptionId() { return optionId; }
    public void setOptionId(String optionId) { this.optionId = optionId; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
