package com.uzhavarlink.controller;

import com.uzhavarlink.service.AuthService;
import com.uzhavarlink.dto.ApiModels;
import com.uzhavarlink.service.UserContext;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class AuthController {
    private final AuthService auth;
    public AuthController(AuthService auth) { this.auth = auth; }

    @PostMapping("/auth/register")
    @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.CREATED)
    public Map<String,Object> register(@Valid @RequestBody ApiModels.RegisterRequest body) { return auth.register(body); }

    @PostMapping("/auth/login")
    public Map<String,Object> login(@Valid @RequestBody ApiModels.LoginRequest body) { return auth.login(body); }

    @PostMapping("/auth/firebase")
    public Map<String,Object> firebase(@Valid @RequestBody ApiModels.FirebaseExchangeRequest body) { return auth.exchangeFirebase(body); }

    public record PhoneUpdate(@jakarta.validation.constraints.NotBlank
        @jakarta.validation.constraints.Pattern(regexp="[6-9][0-9]{9}") String phone) {}

    @PutMapping("/me/phone")
    public void phone(@Valid @RequestBody PhoneUpdate body) { auth.updatePhone(UserContext.id(), body.phone()); }

    @GetMapping("/me")
    public Map<String,Object> me() { return auth.me(UserContext.id()); }

    @PutMapping("/me")
    public Map<String,Object> update(@Valid @RequestBody ApiModels.ProfileUpdate body) { return auth.updateMe(UserContext.id(), body); }
}
