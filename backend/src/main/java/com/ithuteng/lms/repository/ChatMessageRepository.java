package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.ChatMessageEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ChatMessageRepository extends JpaRepository<ChatMessageEntity, String> {
    List<ChatMessageEntity> findByRoomIdOrderByCreatedAtAsc(String roomId);
    void deleteByRoomId(String roomId);
}
