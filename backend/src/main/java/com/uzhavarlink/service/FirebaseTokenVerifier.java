package com.uzhavarlink.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.uzhavarlink.exception.ApiException;
import java.io.ByteArrayInputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.Signature;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
public class FirebaseTokenVerifier {
    private static final String CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
    private final ObjectMapper json;
    private final String projectId;
    private volatile Map<String,X509Certificate> certs = Map.of();
    private volatile Instant certsExpireAt = Instant.EPOCH;

    public FirebaseTokenVerifier(ObjectMapper json, @Value("${firebase.project-id}") String projectId) {
        this.json=json; this.projectId=projectId;
    }

    public Map<String,Object> verify(String token) {
        try {
            String[] parts=token.split("\\.");
            if(parts.length!=3) throw unauthorized();
            Map<String,Object> header=decode(parts[0]);
            if(!"RS256".equals(header.get("alg")) || !(header.get("kid") instanceof String kid)) throw unauthorized();
            X509Certificate certificate=certificates().get(kid);
            if(certificate==null) { refreshCertificates(); certificate=certificates().get(kid); }
            if(certificate==null) throw unauthorized();
            Signature verifier=Signature.getInstance("SHA256withRSA");
            verifier.initVerify(certificate.getPublicKey());
            verifier.update((parts[0]+"."+parts[1]).getBytes(StandardCharsets.US_ASCII));
            if(!verifier.verify(Base64.getUrlDecoder().decode(parts[2]))) throw unauthorized();
            Map<String,Object> claims=decode(parts[1]);
            long now=Instant.now().getEpochSecond();
            if(!projectId.equals(claims.get("aud")) || !("https://securetoken.google.com/"+projectId).equals(claims.get("iss"))) throw unauthorized();
            if(!(claims.get("sub") instanceof String sub) || sub.isBlank() || sub.length()>128) throw unauthorized();
            if(number(claims.get("exp"))<=now || number(claims.get("iat"))>now+60 || number(claims.get("auth_time"))>now+60) throw unauthorized();
            return claims;
        } catch(ApiException e) { throw e; }
        catch(Exception e) { throw new ApiException(HttpStatus.UNAUTHORIZED,"FIREBASE_TOKEN_INVALID","Firebase sign-in could not be verified."); }
    }

    private synchronized Map<String,X509Certificate> certificates() {
        if(certs.isEmpty() || Instant.now().isAfter(certsExpireAt)) refreshCertificates();
        return certs;
    }
    private synchronized void refreshCertificates() {
        HttpURLConnection connection=null;
        try {
            connection=(HttpURLConnection)new URL(CERTS_URL).openConnection();
            connection.setConnectTimeout(5000); connection.setReadTimeout(5000); connection.setRequestMethod("GET");
            if(connection.getResponseCode()!=200) throw new IllegalStateException("Firebase signing certificate endpoint unavailable.");
            Map<String,String> pem=json.readValue(connection.getInputStream(),new TypeReference<>(){});
            CertificateFactory factory=CertificateFactory.getInstance("X.509");
            Map<String,X509Certificate> next=new java.util.HashMap<>();
            for(var entry:pem.entrySet()) next.put(entry.getKey(),(X509Certificate)factory.generateCertificate(new ByteArrayInputStream(entry.getValue().getBytes(StandardCharsets.US_ASCII))));
            if(next.isEmpty()) throw new IllegalStateException("Firebase signing certificate list was empty.");
            certs=Map.copyOf(next);
            String cache=connection.getHeaderField("Cache-Control");
            long maxAge=3600;
            if(cache!=null) for(String part:cache.split(",")) if(part.trim().startsWith("max-age=")) try { maxAge=Math.max(60,Math.min(86400,Long.parseLong(part.trim().substring(8)))); } catch(NumberFormatException ignored) {}
            certsExpireAt=Instant.now().plusSeconds(maxAge);
        } catch(Exception e) {
            if(certs.isEmpty()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"FIREBASE_VERIFY_UNAVAILABLE","Could not reach Firebase to verify the sign-in. Check the server internet connection.");
            certsExpireAt=Instant.now().plusSeconds(60);
        } finally { if(connection!=null) connection.disconnect(); }
    }
    private Map<String,Object> decode(String segment) throws Exception {
        byte[] bytes=Base64.getUrlDecoder().decode(segment);
        return json.readValue(bytes,new TypeReference<>(){});
    }
    private long number(Object value) { return value instanceof Number n ? n.longValue() : 0; }
    private ApiException unauthorized() { return new ApiException(HttpStatus.UNAUTHORIZED,"FIREBASE_TOKEN_INVALID","Firebase sign-in token is invalid or expired."); }
}
