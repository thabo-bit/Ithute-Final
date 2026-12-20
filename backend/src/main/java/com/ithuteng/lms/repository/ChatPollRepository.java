package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.ChatPollEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ChatPollRepository extends JpaRepository<ChatPollEntity, String> {
    List<ChatPollEntity> findByRoomIdOrderByCreatedAtDesc(String roomId);
    void deleteByRoomId(String roomId);
}
