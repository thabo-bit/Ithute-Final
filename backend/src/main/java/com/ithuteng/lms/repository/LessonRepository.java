package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.LessonEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface LessonRepository extends JpaRepository<LessonEntity, String> {
    List<LessonEntity> findAllByOrderByOrderIndexAscCreatedAtDesc();
}
