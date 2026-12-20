package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.AssessmentEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AssessmentRepository extends JpaRepository<AssessmentEntity, String> {
    List<AssessmentEntity> findAllByOrderByCreatedAtDesc();
}
