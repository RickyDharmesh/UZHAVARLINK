package com.uzhavarlink.service;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class JwtService {
    private final SecretKey key;
    private final long expiryMinutes;

    public JwtService(@Value("${uzhavarlink.jwt-secret}") String secret,
                      @Value("${uzhavarlink.jwt-expiry-minutes:60}") long expiryMinutes) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) throw new IllegalStateException("JWT_SECRET must contain at least 32 bytes.");
        this.key = Keys.hmacShaKeyFor(bytes);
        this.expiryMinutes = expiryMinutes;
    }

    public String issue(long userId, String role) {
        Instant now = Instant.now();
        return Jwts.builder().subject(Long.toString(userId)).claim("role", role)
                .issuedAt(Date.from(now)).expiration(Date.from(now.plusSeconds(expiryMinutes * 60)))
                .signWith(key).compact();
    }

    public Claims verify(String token) { return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload(); }
}
