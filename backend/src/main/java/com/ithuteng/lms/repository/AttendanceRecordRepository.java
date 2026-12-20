package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.AttendanceRecordEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AttendanceRecordRepository extends JpaRepository<AttendanceRecordEntity, String> {
    List<AttendanceRecordEntity> findAllByOrderByDateDescCreatedAtDesc();
}
