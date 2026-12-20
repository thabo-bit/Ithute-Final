package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.StudyPlanItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface StudyPlanItemRepository extends JpaRepository<StudyPlanItemEntity, String> {
    List<StudyPlanItemEntity> findByLearnerUidOrderByDueDateAsc(String learnerUid);
    List<StudyPlanItemEntity> findAllByOrderByDueDateAsc();
}
