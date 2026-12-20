package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.SubjectEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SubjectRepository extends JpaRepository<SubjectEntity, String> {
    List<SubjectEntity> findAllByOrderByNameAsc();
}
