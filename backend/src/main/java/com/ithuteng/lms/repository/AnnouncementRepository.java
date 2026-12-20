package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.AnnouncementEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AnnouncementRepository extends JpaRepository<AnnouncementEntity, String> {
    List<AnnouncementEntity> findAllByOrderByPinnedDescCreatedAtDesc();
}
