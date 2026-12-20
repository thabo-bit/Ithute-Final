package com.ithuteng.lms.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.Set;

/**
 * Authenticates requests via Authorization: Bearer JWT or HttpOnly 'ithuteng_access' cookie.
 * On cookie-authenticated mutating requests, requires either matching X-CSRF-Token cookie/header
 * or XMLHttpRequest custom header to protect against cross-site request forgery.
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    public static final String ACCESS_COOKIE_NAME = "ithuteng_access";
    public static final String CSRF_COOKIE_NAME = "ithuteng_csrf";
    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS");

    private final JwtService jwtService;

    public JwtAuthenticationFilter(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String bearer = extractBearerToken(request);
        String cookieToken = extractCookie(request, ACCESS_COOKIE_NAME);
        String token = bearer != null ? bearer : cookieToken;

        if (token != null) {
            boolean usingCookieOnly = (bearer == null);
            String method = request.getMethod() != null ? request.getMethod().toUpperCase() : "GET";
            if (usingCookieOnly && !SAFE_METHODS.contains(method) && !passesCsrfCheck(request)) {
                response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                response.setContentType("application/json");
                response.getWriter().write("{\"error\":\"CSRF verification failed. Refresh the page and retry.\"}");
                return;
            }

            JwtPrincipal principal = jwtService.verifyToken(token);
            if (principal != null) {
                String springRole = "ROLE_" + principal.role().toUpperCase();
                UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                        principal,
                        null,
                        List.of(new SimpleGrantedAuthority(springRole))
                );
                SecurityContextHolder.getContext().setAuthentication(auth);
            }
        }

        filterChain.doFilter(request, response);
    }

    private boolean passesCsrfCheck(HttpServletRequest request) {
        String csrfHeader = request.getHeader("X-CSRF-Token");
        String csrfCookie = extractCookie(request, CSRF_COOKIE_NAME);
        if (csrfHeader != null && !csrfHeader.isBlank() && csrfHeader.equals(csrfCookie)) {
            return true;
        }
        String xrw = request.getHeader("X-Requested-With");
        return "XMLHttpRequest".equalsIgnoreCase(xrw);
    }

    private String extractBearerToken(HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            String candidate = header.substring(7).trim();
            return candidate.isEmpty() ? null : candidate;
        }
        return null;
    }

    public static String extractCookie(HttpServletRequest request, String name) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return null;
        for (Cookie cookie : cookies) {
            if (name.equals(cookie.getName())) {
                String v = cookie.getValue();
                return (v == null || v.isBlank()) ? null : v;
            }
        }
        return null;
    }
}
