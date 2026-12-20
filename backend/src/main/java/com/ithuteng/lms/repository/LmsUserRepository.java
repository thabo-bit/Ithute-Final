package com.ithuteng.lms.repository;

import com.ithuteng.lms.model.LmsUser;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface LmsUserRepository extends JpaRepository<LmsUser, String> {
    Optional<LmsUser> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
    long countByRoleAndStatus(String role, String status);
    List<LmsUser> findAllByOrderByFullNameAsc();
}
