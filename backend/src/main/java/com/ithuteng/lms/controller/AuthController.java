package com.ithuteng.lms.controller;

import com.ithuteng.lms.exception.ApiException;
import com.ithuteng.lms.model.LmsUser;
import com.ithuteng.lms.repository.LmsUserRepository;
import com.ithuteng.lms.security.JwtAuthenticationFilter;
import com.ithuteng.lms.security.JwtPrincipal;
import com.ithuteng.lms.security.JwtService;
import com.ithuteng.lms.service.PortalMapperService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Handles Spring Boot JWT + HttpOnly cookie authentication, first-run admin bootstrap,
 * password changes, and admin credential provisioning.
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final Pattern STRONG_PW = Pattern.compile("^(?=.*[A-Za-z])(?=.*\\d).{8,}$");

    private final LmsUserRepository userRepo;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final PortalMapperService mapper;
    private final String bootstrapEmail;
    private final boolean cookieSecure;

    public AuthController(
            LmsUserRepository userRepo,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            PortalMapperService mapper,
            @Value("${app.admin.bootstrap-email:admin@ithuteng.co.za}") String bootstrapEmail,
            @Value("${app.jwt.cookie-secure:false}") boolean cookieSecure
    ) {
        this.userRepo = userRepo;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.mapper = mapper;
        this.bootstrapEmail = bootstrapEmail.trim().toLowerCase();
        this.cookieSecure = cookieSecure;
    }

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> status(
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest request,
            HttpServletResponse response
    ) {
        long activeAdmins = userRepo.countByRoleAndStatus("admin", "active");
        String csrf = JwtAuthenticationFilter.extractCookie(request, JwtAuthenticationFilter.CSRF_COOKIE_NAME);
        if (csrf == null || csrf.isBlank()) {
            csrf = jwtService.generateCsrfToken();
            addCookie(response, JwtAuthenticationFilter.CSRF_COOKIE_NAME, csrf, false, jwtService.getAccessTtlSeconds());
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("firstRunBootstrapAvailable", activeAdmins == 0);
        body.put("envAdminConfigured", userRepo.findByEmailIgnoreCase(bootstrapEmail).isPresent());
        body.put("authMode", "spring_boot_jwt");
        body.put("jwtAlgorithm", "HS256");
        body.put("accessTtlSeconds", jwtService.getAccessTtlSeconds());
        body.put("defaultBootstrapEmail", bootstrapEmail);
        body.put("databaseBacked", true);
        body.put("csrfToken", csrf);
        body.put("maintenanceConfig", mapper.getMaintenanceConfig());

        if (principal != null) {
            Optional<LmsUser> userOpt = userRepo.findById(principal.uid());
            if (userOpt.isPresent()) {
                LmsUser u = userOpt.get();
                body.put("authenticated", true);
                body.put("session", buildSessionInfo(u));
                body.put("profile", mapper.toProfile(u));
                return ResponseEntity.ok(body);
            }
        }
        body.put("authenticated", false);
        body.put("session", null);
        body.put("profile", null);
        return ResponseEntity.ok(body);
    }

    @PostMapping("/bootstrap-admin")
    public ResponseEntity<Map<String, Object>> bootstrapAdmin(
            @RequestBody Map<String, Object> req,
            HttpServletResponse response
    ) {
        long activeAdmins = userRepo.countByRoleAndStatus("admin", "active");
        if (activeAdmins > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "An administrator account is already initialized.");
        }
        String email = str(req.get("email")).toLowerCase();
        String fullName = str(req.get("fullName"));
        String password = rawStr(req.get("password"));

        if (!email.equals(bootstrapEmail)) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN,
                    "Only the designated Administrator email (" + bootstrapEmail + ") can initialize the admin account."
            );
        }
        if (fullName.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Administrator full name is required.");
        }
        validateStrongPassword(password);

        LmsUser admin = userRepo.findByEmailIgnoreCase(email).orElseGet(LmsUser::new);
        if (admin.getId() == null) {
            admin.setId(mapper.newId("admin"));
            admin.setCreatedAt(Instant.now());
        }
        admin.setEmail(email);
        admin.setFullName(fullName);
        admin.setUsername("admin");
        admin.setRole("admin");
        admin.setStatus("active");
        admin.setMustChangePasscode(false);
        admin.setPasswordHash(passwordEncoder.encode(password));
        admin.setCreatedByUid("bootstrap");
        admin.setUpdatedAt(Instant.now());

        userRepo.save(admin);
        return ResponseEntity.status(HttpStatus.CREATED).body(issueSessionPayload(admin, response));
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(
            @RequestBody Map<String, Object> req,
            HttpServletResponse response
    ) {
        String email = str(req.get("email")).toLowerCase();
        String password = rawStr(req.get("password"));
        if (email.isEmpty() || password.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Email and password are required.");
        }

        LmsUser user = userRepo.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password."));

        if (!passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        }
        if (!"active".equalsIgnoreCase(user.getStatus())) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN,
                    "This account is currently " + user.getStatus() + ". Contact your Ithuteng Administrator."
            );
        }

        return ResponseEntity.ok(issueSessionPayload(user, response));
    }

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> me(
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletRequest request,
            HttpServletResponse response
    ) {
        if (principal == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Authentication required.");
        }
        LmsUser user = userRepo.findById(principal.uid())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User account not found."));
        String csrf = JwtAuthenticationFilter.extractCookie(request, JwtAuthenticationFilter.CSRF_COOKIE_NAME);
        if (csrf == null || csrf.isBlank()) {
            csrf = jwtService.generateCsrfToken();
            addCookie(response, JwtAuthenticationFilter.CSRF_COOKIE_NAME, csrf, false, jwtService.getAccessTtlSeconds());
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("session", buildSessionInfo(user));
        body.put("profile", mapper.toProfile(user));
        body.put("csrfToken", csrf);
        return ResponseEntity.ok(body);
    }

    @PostMapping("/refresh-session")
    public ResponseEntity<Map<String, Object>> refreshSession(
            @AuthenticationPrincipal JwtPrincipal principal,
            HttpServletResponse response
    ) {
        if (principal == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Authentication required.");
        }
        LmsUser user = userRepo.findById(principal.uid())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User account not found."));
        return ResponseEntity.ok(issueSessionPayload(user, response));
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, Object>> logout(HttpServletResponse response) {
        addCookie(response, JwtAuthenticationFilter.ACCESS_COOKIE_NAME, "", true, 0);
        addCookie(response, JwtAuthenticationFilter.CSRF_COOKIE_NAME, "", false, 0);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @PostMapping("/change-password")
    public ResponseEntity<Map<String, Object>> changePassword(
            @AuthenticationPrincipal JwtPrincipal principal,
            @RequestBody Map<String, Object> req,
            HttpServletResponse response
    ) {
        if (principal == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Authentication required.");
        }
        LmsUser user = userRepo.findById(principal.uid())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Account not found."));

        String currentPassword = rawStr(req.get("currentPassword"));
        String newPassword = rawStr(req.get("newPassword"));
        if (!currentPassword.isEmpty() && !passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Current password is incorrect.");
        }
        validateStrongPassword(newPassword);

        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setMustChangePasscode(false);
        user.setUpdatedAt(Instant.now());
        userRepo.save(user);

        return ResponseEntity.ok(issueSessionPayload(user, response));
    }

    @PostMapping({"/forgot-password", "/forgot"})
    public ResponseEntity<Map<String, Object>> forgotPassword(@RequestBody Map<String, Object> req) {
        String email = str(req.get("email")).toLowerCase();
        if (email.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please enter your email address.");
        }
        // Generic non-enumerating acknowledgment
        return ResponseEntity.ok(Map.of(
                "ok", true,
                "message", "If this email is registered on the server, contact the Lawley 2 Administrator to issue a password reset."
        ));
    }

    @PostMapping("/reset")
    public ResponseEntity<Map<String, Object>> resetNotSelfService() {
        throw new ApiException(
                HttpStatus.FORBIDDEN,
                "Institutional password resets are issued directly by your Ithuteng Administrator."
        );
    }

    @PostMapping("/register-portal-user")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> registerPortalUser(
            @AuthenticationPrincipal JwtPrincipal principal,
            @RequestBody Map<String, Object> req
    ) {
        String uid = str(req.get("uid"));
        String email = str(req.get("email")).toLowerCase();
        String fullName = str(req.get("fullName"));
        String role = str(req.get("role")).toLowerCase();
        String password = rawStr(req.get("password"));

        if (email.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Email is required.");
        }
        validateStrongPassword(password);

        LmsUser target = (!uid.isEmpty() ? userRepo.findById(uid) : Optional.<LmsUser>empty())
                .or(() -> userRepo.findByEmailIgnoreCase(email))
                .orElseGet(() -> {
                    LmsUser created = new LmsUser();
                    created.setId(uid.isEmpty() ? mapper.newId("usr") : uid);
                    created.setEmail(email);
                    created.setFullName(fullName.isEmpty() ? email.split("@")[0] : fullName);
                    created.setUsername(email.split("@")[0]);
                    created.setRole(role.isEmpty() ? "learner" : role);
                    created.setStatus("active");
                    created.setCreatedByUid(principal.uid());
                    created.setCreatedAt(Instant.now());
                    return created;
                });

        if (!fullName.isEmpty()) target.setFullName(fullName);
        if (!role.isEmpty()) target.setRole(role);
        target.setEmail(email);
        target.setPasswordHash(passwordEncoder.encode(password));
        target.setMustChangePasscode(true);
        target.setUpdatedAt(Instant.now());
        userRepo.save(target);

        return ResponseEntity.ok(Map.of(
                "ok", true,
                "uid", target.getId(),
                "email", target.getEmail(),
                "role", target.getRole()
        ));
    }

    @PostMapping("/admin-change-user-password")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> adminChangeUserPassword(@RequestBody Map<String, Object> req) {
        String memberId = str(req.get("memberId"));
        String email = str(req.get("email")).toLowerCase();
        String newPassword = rawStr(req.get("newPassword"));
        validateStrongPassword(newPassword);

        LmsUser target = (!memberId.isEmpty() ? userRepo.findById(memberId) : Optional.<LmsUser>empty())
                .or(() -> !email.isEmpty() ? userRepo.findByEmailIgnoreCase(email) : Optional.empty())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Target user account not found."));

        target.setPasswordHash(passwordEncoder.encode(newPassword));
        target.setMustChangePasscode(true);
        target.setUpdatedAt(Instant.now());
        userRepo.save(target);

        return ResponseEntity.ok(Map.of("ok", true, "uid", target.getId()));
    }

    private Map<String, Object> issueSessionPayload(LmsUser user, HttpServletResponse response) {
        JwtPrincipal principal = new JwtPrincipal(user.getId(), user.getEmail(), user.getFullName(), user.getRole());
        String jwt = jwtService.issueToken(principal);
        String csrf = jwtService.generateCsrfToken();

        addCookie(response, JwtAuthenticationFilter.ACCESS_COOKIE_NAME, jwt, true, jwtService.getAccessTtlSeconds());
        addCookie(response, JwtAuthenticationFilter.CSRF_COOKIE_NAME, csrf, false, jwtService.getAccessTtlSeconds());

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("session", buildSessionInfo(user));
        payload.put("profile", mapper.toProfile(user));
        payload.put("csrfToken", csrf);
        return payload;
    }

    private Map<String, Object> buildSessionInfo(LmsUser u) {
        Map<String, Object> info = new LinkedHashMap<>();
        info.put("uid", u.getId());
        info.put("email", u.getEmail());
        info.put("fullName", u.getFullName());
        info.put("role", u.getRole());
        info.put("email_verified", true);
        info.put("authSource", "spring_boot");
        info.put("expiresAtIso", Instant.now().plusSeconds(jwtService.getAccessTtlSeconds()).toString());
        return info;
    }

    private void addCookie(HttpServletResponse response, String name, String value, boolean httpOnly, long maxAge) {
        ResponseCookie cookie = ResponseCookie.from(name, value)
                .httpOnly(httpOnly)
                .secure(cookieSecure)
                .sameSite(cookieSecure ? "None" : "Lax")
                .path("/")
                .maxAge(maxAge)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private static void validateStrongPassword(String password) {
        if (password == null || !STRONG_PW.matcher(password).matches()) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "Password must be at least 8 characters and include both letters and numbers."
            );
        }
    }

    private static String str(Object o) {
        return o == null ? "" : String.valueOf(o).trim();
    }

    private static String rawStr(Object o) {
        return o == null ? "" : String.valueOf(o);
    }
}
