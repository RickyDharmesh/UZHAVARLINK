package com.uzhavarlink.controller;

import com.uzhavarlink.service.PaymentService;
import com.uzhavarlink.service.UserContext;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {
    private final PaymentService payments;

    public PaymentController(PaymentService payments) {
        this.payments = payments;
    }

    public record Start(@NotNull Long orderId, @NotBlank @Pattern(regexp = "upi|card") String method) {}
    public record Demo(@NotBlank String providerRef, @NotBlank @Pattern(regexp = "PAID|FAILED") String outcome) {}
    public record Confirmation(@NotBlank String providerRef, @NotBlank String paymentId, @NotBlank String signature) {}

    @PostMapping("/create")
    @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS')")
    public Map<String, Object> create(@Valid @RequestBody Start body) {
        return payments.create(UserContext.id(), body.orderId(), body.method());
    }

    @PostMapping("/mock/complete")
    @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void complete(@Valid @RequestBody Demo body) {
        payments.completeMock(UserContext.id(), body.providerRef(), body.outcome());
    }

    @PostMapping("/verify")
    @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void verify(@Valid @RequestBody Confirmation body) {
        payments.verify(UserContext.id(), body.providerRef(), body.paymentId(), body.signature());
    }

    @PostMapping("/{orderId}/pickup")
    @PreAuthorize("hasRole('FARMER')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void pickup(@PathVariable long orderId) {
        payments.recordPickup(UserContext.id(), orderId);
    }

    @PostMapping("/webhook")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void webhook(@RequestBody String raw, @RequestHeader("X-Razorpay-Signature") String signature) {
        payments.webhook(raw, signature);
    }
}
