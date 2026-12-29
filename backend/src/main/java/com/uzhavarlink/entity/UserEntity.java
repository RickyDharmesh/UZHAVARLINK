package com.uzhavarlink.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "users")
public class UserEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(length = 254, unique = true)
    private String email;
    @Column(name = "password_hash", length = 100)
    private String passwordHash;
    @Column(name = "full_name", nullable = false, length = 120)
    private String fullName;
    @Column(length = 32)
    private String phone;
    @Column(nullable = false, length = 16)
    private String role;
    @Column(nullable = false, length = 16)
    private String status = "ACTIVE";
    @Column(nullable = false, length = 5)
    private String language = "en";
    @Column(name = "firebase_uid", unique = true, length = 128)
    private String firebaseUid;

    protected UserEntity() {}
    public UserEntity(String email, String passwordHash, String fullName, String phone, String role, String language, String firebaseUid) {
        this.email=email; this.passwordHash=passwordHash; this.fullName=fullName; this.phone=phone;
        this.role=role; this.language=language == null ? "en" : language; this.firebaseUid=firebaseUid; this.status="ACTIVE";
    }
    public Long getId(){return id;}
    public String getEmail(){return email;}
    public String getPasswordHash(){return passwordHash;}
    public String getFullName(){return fullName;}
    public String getPhone(){return phone;}
    public String getRole(){return role;}
    public String getStatus(){return status;}
    public String getLanguage(){return language;}
    public String getFirebaseUid(){return firebaseUid;}
    public void setEmail(String value){email=value;}
    public void setPasswordHash(String value){passwordHash=value;}
    public void setFullName(String value){fullName=value;}
    public void setPhone(String value){phone=value;}
    public void setRole(String value){role=value;}
    public void setStatus(String value){status=value;}
    public void setLanguage(String value){language=value;}
    public void setFirebaseUid(String value){firebaseUid=value;}
}
