package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.ChatPollVoteEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ChatPollVoteRepository extends JpaRepository<ChatPollVoteEntity, String> {
    List<ChatPollVoteEntity> findByPollId(String pollId);
    List<ChatPollVoteEntity> findByPollIdAndVoterHash(String pollId, String voterHash);
    void deleteByPollIdAndVoterHash(String pollId, String voterHash);
    void deleteByPollId(String pollId);
}
