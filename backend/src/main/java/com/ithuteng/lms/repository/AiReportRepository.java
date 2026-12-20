package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.AiReportEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AiReportRepository extends JpaRepository<AiReportEntity, String> {
    List<AiReportEntity> findAllByOrderByCreatedAtDesc();
}
