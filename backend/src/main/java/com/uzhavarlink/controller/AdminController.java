package com.uzhavarlink.controller;

import com.uzhavarlink.dto.ApiModels;
import com.uzhavarlink.service.AdminService;
import com.uzhavarlink.service.UserContext;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {
    private final AdminService admin;

    public AdminController(AdminService admin) {
        this.admin = admin;
    }

    @GetMapping
    public Map<String, Object> dashboard() {
        return admin.dashboard();
    }

    @GetMapping("/farmers")
    public Map<String, Object> farmers(
            @RequestParam(defaultValue = "PENDING") String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return admin.farmers(status, page, size);
    }

    @PostMapping("/farmers/{id}/verify")
    public Map<String, Object> verify(
            @PathVariable long id,
            @Valid @RequestBody ApiModels.VerificationWrite body) {
        return admin.verify(UserContext.id(), id, body);
    }

    @PostMapping("/farmers/{id}/reject")
    public Map<String, Object> reject(
            @PathVariable long id,
            @Valid @RequestBody ApiModels.VerificationWrite body) {
        return admin.reject(UserContext.id(), id, body);
    }

    @GetMapping("/users")
    public Map<String, Object> users(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return admin.users(q, page, size);
    }

    @GetMapping("/orders")
    public Map<String, Object> orders(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return admin.orders(page, size);
    }

    @PostMapping("/users/{id}/suspend")
    public Map<String, Object> suspend(@PathVariable long id) {
        return admin.suspend(UserContext.id(), id);
    }

    @GetMapping("/listings")
    public Map<String, Object> listings(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return admin.listings(status, page, size);
    }

    @PostMapping("/listings/{id}/hide")
    public Map<String, Object> hide(@PathVariable long id) {
        return admin.hideListing(UserContext.id(), id);
    }

    @GetMapping("/delivery-rates")
    public Object rates() {
        return admin.deliveryRates();
    }

    @PutMapping("/delivery-rates")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> saveRate(
            @Valid @RequestBody ApiModels.DeliveryRateWrite body) {
        return admin.saveDeliveryRate(UserContext.id(), body);
    }

    @GetMapping("/disputes")
    public Map<String, Object> disputes(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return admin.disputes(page, size);
    }

    @PostMapping("/disputes/{id}/resolve")
    public Map<String, Object> resolve(
            @PathVariable long id,
            @Valid @RequestBody ApiModels.ResolveDispute body) {
        return admin.resolve(UserContext.id(), id, body);
    }

    @GetMapping("/audit-log")
    public Map<String, Object> audit(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return admin.auditLog(page, size);
    }

    @PostMapping("/categories")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> category(@RequestBody Map<String, Object> body) {
        return admin.addCategory(UserContext.id(), body);
    }
}
