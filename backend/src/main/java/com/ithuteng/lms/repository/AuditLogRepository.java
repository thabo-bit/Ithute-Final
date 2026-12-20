package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.AuditLogEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AuditLogRepository extends JpaRepository<AuditLogEntity, String> {
    List<AuditLogEntity> findTop150ByOrderByCreatedAtDesc();
}
