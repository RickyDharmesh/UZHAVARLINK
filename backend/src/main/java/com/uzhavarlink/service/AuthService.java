package com.uzhavarlink.service;

import com.uzhavarlink.exception.ApiException;
import com.uzhavarlink.dto.ApiModels;
import com.uzhavarlink.service.JwtService;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpStatus;
import com.uzhavarlink.repository.JdbcRepository;
import com.uzhavarlink.repository.UserRepository;
import com.uzhavarlink.entity.UserEntity;
import com.uzhavarlink.service.FirebaseTokenVerifier;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private final JdbcRepository jdbc;
    private final PasswordEncoder passwords;
    private final UserRepository users;
    private final JwtService jwt;
    private final FirebaseTokenVerifier firebase;

    public AuthService(JdbcRepository jdbc, UserRepository users, PasswordEncoder passwords, JwtService jwt, FirebaseTokenVerifier firebase) {
        this.jdbc = jdbc; this.users = users; this.passwords = passwords; this.jwt = jwt; this.firebase = firebase;
    }

    @Transactional
    public Map<String,Object> register(ApiModels.RegisterRequest request) {
        String role = request.role().toUpperCase(Locale.ROOT);
        if (!role.equals("CONSUMER") && !role.equals("BUSINESS") && !role.equals("FARMER"))
            throw ApiException.badRequest("Choose a supported account type.");
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        UserEntity user = users.save(new UserEntity(email, passwords.encode(request.password()), request.fullName().trim(),
            request.phone(), role, request.language(), null));
        long id = user.getId();
        if (role.equals("FARMER")) jdbc.update("INSERT INTO farmer_profiles(user_id,village,district,farm_size_acres,bio) VALUES(?,?,?,?,?)",
            id, request.village(), request.district(), request.farmSizeAcres(), request.bio());
        if (role.equals("BUSINESS")) jdbc.update("INSERT INTO business_profiles(user_id,company_name,buyer_type,gstin) VALUES(?,?,?,?)",
            id, request.companyName(), buyerType(request.buyerType()), request.gstin());
        return session(id, role);
    }

    public Map<String,Object> login(ApiModels.LoginRequest request) {
        UserEntity user = users.findByEmailIgnoreCase(request.email().trim().toLowerCase(Locale.ROOT))
            .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Email or password is incorrect."));
        if (!"ACTIVE".equals(user.getStatus()) || user.getPasswordHash() == null || !passwords.matches(request.password(), user.getPasswordHash()))
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Email or password is incorrect.");
        return session(user.getId(), user.getRole());
    }

    @Transactional
    public Map<String,Object> exchangeFirebase(ApiModels.FirebaseExchangeRequest request) {
        Map<String,Object> claims=firebase.verify(request.idToken());
        String uid=(String)claims.get("sub");
        String email=claims.get("email") instanceof String value && Boolean.TRUE.equals(claims.get("email_verified")) ? value.toLowerCase(Locale.ROOT) : null;
        String phone=claims.get("phone_number") instanceof String value ? value : null;
        String name=request.fullName().trim();
        String role=request.role();
        UserEntity user=users.findByFirebaseUid(uid).orElse(null);
        if(user==null && email!=null) {
            UserEntity existing=users.findByEmailIgnoreCase(email).orElse(null);
            if(existing!=null) {
                if(existing.getFirebaseUid()!=null || !role.equals(existing.getRole()))
                    throw ApiException.conflict("ACCOUNT_LINK_CONFLICT","This verified email already belongs to a different account type.");
                existing.setFirebaseUid(uid); existing.setPhone(phone); user=users.save(existing);
            }
        }
        if(user==null) {
            if((email==null || email.isBlank()) && (phone==null || phone.isBlank()))
                throw new ApiException(HttpStatus.UNAUTHORIZED,"FIREBASE_IDENTITY_MISSING","The verified Firebase account has no email or phone number.");
            user=users.save(new UserEntity(email,null,name,phone,role,"en",uid));
            if("FARMER".equals(role)) jdbc.update("INSERT INTO farmer_profiles(user_id) VALUES(?)",user.getId());
        } else {
            if(!"ACTIVE".equals(user.getStatus())) throw new ApiException(HttpStatus.FORBIDDEN,"ACCOUNT_SUSPENDED","This account is suspended.");
            if(phone!=null && !phone.equals(user.getPhone())) { user.setPhone(phone); users.save(user); }
        }
        return session(user.getId(),user.getRole());
    }

    public Map<String,Object> me(long id) { return userSummary(id); }

    @Transactional
    public Map<String,Object> updateMe(long id, ApiModels.ProfileUpdate p) {
        jdbc.update("UPDATE users SET full_name=?, phone=?, language=? WHERE id=?", p.fullName().trim(), p.phone(), p.language(), id);
        String role = jdbc.queryForObject("SELECT role FROM users WHERE id=?", String.class, id);
        if ("FARMER".equals(role)) {
            var existing=jdbc.queryForList("SELECT village,district,farm_size_acres FROM farmer_profiles WHERE user_id=?",id);
            if(existing.isEmpty()) {
                jdbc.update("INSERT INTO farmer_profiles(user_id,village,district,farm_size_acres,bio) VALUES(?,?,?,?,?)",id,p.village(),p.district(),p.farmSizeAcres(),p.bio());
            } else {
                Map<String,Object> old=existing.getFirst();
                boolean locationChanged=!same(old.get("village"),p.village())||!same(old.get("district"),p.district())||!same(old.get("farm_size_acres"),p.farmSizeAcres());
                if(locationChanged){
                    jdbc.update("UPDATE farmer_profiles SET village=?,district=?,farm_size_acres=?,bio=?,verification_status='PENDING',verified_by=NULL,verified_at=NULL WHERE user_id=?",p.village(),p.district(),p.farmSizeAcres(),p.bio(),id);
                    jdbc.update("UPDATE listings SET status='UNPUBLISHED' WHERE farmer_id=? AND status IN ('PUBLISHED','SOLD_OUT')",id);
                } else jdbc.update("UPDATE farmer_profiles SET bio=? WHERE user_id=?",p.bio(),id);
            }
        }
        if ("BUSINESS".equals(role)) {
            jdbc.update("INSERT INTO business_profiles(user_id,company_name,buyer_type,gstin) VALUES(?,?,?,?) " +
                "ON DUPLICATE KEY UPDATE company_name=VALUES(company_name),buyer_type=VALUES(buyer_type),gstin=VALUES(gstin)",
                id, p.companyName(), buyerType(p.buyerType()), p.gstin());
        }
        return userSummary(id);
    }

    @Transactional
    public void updatePhone(long id, String phone) {
        jdbc.update("UPDATE users SET phone=? WHERE id=?", phone, id);
    }

    public Map<String,Object> userSummary(long id) {
        var rows = jdbc.queryForList("SELECT id,email,full_name,phone,role,status,language FROM users WHERE id=?", id);
        if (rows.isEmpty()) throw ApiException.notFound();
        Map<String,Object> user = new LinkedHashMap<>(rows.getFirst());
        if ("FARMER".equals(user.get("role"))) {
            var farmer = jdbc.queryForList("SELECT village,district,state,farm_size_acres,verification_status,bio FROM farmer_profiles WHERE user_id=?", id);
            if (!farmer.isEmpty()) user.put("farmerProfile", farmer.getFirst());
        }
        if ("BUSINESS".equals(user.get("role"))) {
            var business = jdbc.queryForList("SELECT company_name,buyer_type,gstin FROM business_profiles WHERE user_id=?", id);
            if (!business.isEmpty()) user.put("businessProfile", business.getFirst());
        }
        return user;
    }

    private Map<String,Object> session(long id, String role) {
        return Map.of("token", jwt.issue(id, role), "user", userSummary(id));
    }

    private String buyerType(String type) {
        if (type == null || type.isBlank()) return "OTHER";
        return switch (type.toUpperCase(Locale.ROOT)) {
            case "RETAILER", "WHOLESALER", "RICE_MILL", "OIL_MILL", "TEXTILE", "OTHER" -> type.toUpperCase(Locale.ROOT);
            default -> throw ApiException.badRequest("Choose a supported buyer type.");
        };
    }

    private boolean same(Object current,Object next){
        if(current==null)return next==null;if(next==null)return false;
        if(current instanceof java.math.BigDecimal oldAmount&&next instanceof java.math.BigDecimal newAmount)return oldAmount.compareTo(newAmount)==0;
        return current.toString().equals(next.toString());
    }
}
