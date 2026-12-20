package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.FeeRecordEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface FeeRecordRepository extends JpaRepository<FeeRecordEntity, String> {
    List<FeeRecordEntity> findAllByOrderByCreatedAtDesc();
}
