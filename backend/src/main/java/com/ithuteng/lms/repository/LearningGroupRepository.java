package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.LearningGroupEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface LearningGroupRepository extends JpaRepository<LearningGroupEntity, String> {
    List<LearningGroupEntity> findAllByOrderByGradeAscNameAsc();
}
