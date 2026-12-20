package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.ChatRoomEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ChatRoomRepository extends JpaRepository<ChatRoomEntity, String> {
    List<ChatRoomEntity> findAllByOrderByCreatedAtDesc();
}
