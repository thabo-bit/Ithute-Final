package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.TimetableSlotEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface TimetableSlotRepository extends JpaRepository<TimetableSlotEntity, String> {
    List<TimetableSlotEntity> findAllByOrderByDayOfWeekAscStartTimeAsc();
}
