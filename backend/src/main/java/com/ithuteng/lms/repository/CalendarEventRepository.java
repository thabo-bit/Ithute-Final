package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.CalendarEventEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface CalendarEventRepository extends JpaRepository<CalendarEventEntity, String> {
    List<CalendarEventEntity> findAllByOrderByStartDateAsc();
}
