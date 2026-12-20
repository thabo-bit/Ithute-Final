package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.SubjectStreamEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SubjectStreamRepository extends JpaRepository<SubjectStreamEntity, String> {
    List<SubjectStreamEntity> findAllByOrderByGradeAscNameAsc();
}
