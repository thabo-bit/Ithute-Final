package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.LeaderboardEntryEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface LeaderboardEntryRepository extends JpaRepository<LeaderboardEntryEntity, String> {
    List<LeaderboardEntryEntity> findAllByOrderByAverageScoreDesc();
}
