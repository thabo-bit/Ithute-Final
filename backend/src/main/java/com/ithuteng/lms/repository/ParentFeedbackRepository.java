package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.ParentFeedbackEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ParentFeedbackRepository extends JpaRepository<ParentFeedbackEntity, String> {
    List<ParentFeedbackEntity> findAllByOrderByCreatedAtDesc();
    List<ParentFeedbackEntity> findByParentUidOrderByCreatedAtDesc(String parentUid);
}
