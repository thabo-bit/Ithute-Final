package com.ithuteng.lms.security;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Stateless HMAC-SHA256 JWT & CSRF token signer using standard JDK cryptography.
 * Uses JWT_SECRET when provided, or generates an ephemeral in-memory 256-bit key for local dev.
 */
@Service
public class JwtService {
    private static final String HMAC_ALG = "HmacSHA256";
    private final byte[] secretKeyBytes;
    private final long accessTtlSeconds;
    private final ObjectMapper objectMapper;
    private final SecureRandom secureRandom = new SecureRandom();

    public JwtService(
            @Value("${app.jwt.secret:}") String configuredSecret,
            @Value("${app.jwt.access-ttl-seconds:86400}") long accessTtlSeconds,
            ObjectMapper objectMapper
    ) {
        this.accessTtlSeconds = Math.max(900L, accessTtlSeconds);
        this.objectMapper = objectMapper;
        String clean = configuredSecret == null ? "" : configuredSecret.trim();
        if (clean.length() >= 32) {
            this.secretKeyBytes = clean.getBytes(StandardCharsets.UTF_8);
        } else if (!clean.isEmpty()) {
            try {
                this.secretKeyBytes = MessageDigest.getInstance("SHA-256")
                        .digest(clean.getBytes(StandardCharsets.UTF_8));
            } catch (Exception e) {
                throw new IllegalStateException("Unable to initialize JWT key", e);
            }
        } else {
            byte[] random = new byte[32];
            this.secureRandom.nextBytes(random);
            this.secretKeyBytes = random;
        }
    }

    public long getAccessTtlSeconds() {
        return accessTtlSeconds;
    }

    public String issueToken(JwtPrincipal principal) {
        try {
            long now = Instant.now().getEpochSecond();
            long exp = now + accessTtlSeconds;

            Map<String, Object> header = Map.of("alg", "HS256", "typ", "JWT");
            Map<String, Object> claims = new LinkedHashMap<>();
            claims.put("sub", principal.uid());
            claims.put("email", principal.email());
            claims.put("fullName", principal.fullName());
            claims.put("role", principal.role());
            claims.put("iat", now);
            claims.put("exp", exp);

            Base64.Encoder encoder = Base64.getUrlEncoder().withoutPadding();
            String headerB64 = encoder.encodeToString(objectMapper.writeValueAsBytes(header));
            String payloadB64 = encoder.encodeToString(objectMapper.writeValueAsBytes(claims));
            String signingInput = headerB64 + "." + payloadB64;
            String signatureB64 = signHmac(signingInput);
            return signingInput + "." + signatureB64;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to issue JWT", e);
        }
    }

    public JwtPrincipal verifyToken(String token) {
        if (token == null || token.isBlank()) return null;
        try {
            String[] parts = token.split("\\.");
            if (parts.length != 3) return null;

            String signingInput = parts[0] + "." + parts[1];
            String expectedSig = signHmac(signingInput);
            if (!MessageDigest.isEqual(
                    expectedSig.getBytes(StandardCharsets.UTF_8),
                    parts[2].getBytes(StandardCharsets.UTF_8)
            )) {
                return null;
            }

            byte[] decoded = Base64.getUrlDecoder().decode(parts[1]);
            Map<String, Object> claims = objectMapper.readValue(decoded, new TypeReference<>() {});
            long exp = ((Number) claims.getOrDefault("exp", 0L)).longValue();
            if (exp <= Instant.now().getEpochSecond()) {
                return null;
            }

            String uid = String.valueOf(claims.getOrDefault("sub", ""));
            String email = String.valueOf(claims.getOrDefault("email", ""));
            String fullName = String.valueOf(claims.getOrDefault("fullName", ""));
            String role = String.valueOf(claims.getOrDefault("role", "learner"));
            if (uid.isBlank() || email.isBlank()) return null;

            return new JwtPrincipal(uid, email, fullName, role);
        } catch (Exception e) {
            return null;
        }
    }

    public String generateCsrfToken() {
        byte[] bytes = new byte[24];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public String hmacSha256Hex(String data) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALG);
            mac.init(new SecretKeySpec(secretKeyBytes, HMAC_ALG));
            byte[] raw = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(raw.length * 2);
            for (byte b : raw) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException("HMAC calculation failed", e);
        }
    }

    private String signHmac(String input) throws Exception {
        Mac mac = Mac.getInstance(HMAC_ALG);
        mac.init(new SecretKeySpec(secretKeyBytes, HMAC_ALG));
        byte[] sig = mac.doFinal(input.getBytes(StandardCharsets.UTF_8));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(sig);
    }
}
