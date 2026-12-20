package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.NotificationEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface NotificationRepository extends JpaRepository<NotificationEntity, String> {
    List<NotificationEntity> findByRecipientUidOrderByCreatedAtDesc(String recipientUid);
}
