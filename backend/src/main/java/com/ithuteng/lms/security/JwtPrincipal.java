package com.ithuteng.lms.security;

public record JwtPrincipal(
        String uid,
        String email,
        String fullName,
        String role
) {
    public boolean isStaff() {
        return "admin".equalsIgnoreCase(role) || "teacher".equalsIgnoreCase(role);
    }

    public boolean isAdmin() {
        return "admin".equalsIgnoreCase(role);
    }
}
