package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.SubmissionEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SubmissionRepository extends JpaRepository<SubmissionEntity, String> {
    List<SubmissionEntity> findAllByOrderBySubmittedAtDesc();
    List<SubmissionEntity> findByLearnerUidOrderBySubmittedAtDesc(String learnerUid);
    List<SubmissionEntity> findByLearnerUidAndSubjectIdAndStatus(String learnerUid, String subjectId, String status);
    List<SubmissionEntity> findByAssessmentId(String assessmentId);
}
