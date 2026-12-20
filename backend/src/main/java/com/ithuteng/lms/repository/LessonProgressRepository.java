package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.LessonProgressEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface LessonProgressRepository extends JpaRepository<LessonProgressEntity, String> {
    List<LessonProgressEntity> findByLearnerUid(String learnerUid);
}
