package com.uzhavarlink.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

public final class ApiModels {
    private ApiModels() {
    }

    public record RegisterRequest(@NotBlank @Size(max = 120) String fullName,
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(min = 8, max = 72) String password,
            @NotBlank @Pattern(regexp = "CONSUMER|BUSINESS|FARMER") String role,
            @NotBlank @Size(min=10,max=10) @Pattern(regexp = "[6-9][0-9]{9}") String phone, @Pattern(regexp = "en|ta") String language, @Size(max = 120) String village,
            @Size(max = 120) String district, @DecimalMin("0.01") BigDecimal farmSizeAcres,
            @Size(max = 1000) String bio,
            @Size(max = 180) String companyName, @Size(max = 24) String buyerType, @Size(max = 20) String gstin) {
    }

    public record LoginRequest(@NotBlank @Email @Size(max = 254) String email, @NotBlank @Size(max = 72) String password) {
    }

    public record FirebaseExchangeRequest(@NotBlank @Size(max = 8192) String idToken,
            @NotBlank @Size(max = 120) String fullName,
            @NotBlank @Pattern(regexp = "CONSUMER|FARMER") String role) {
    }

    public record ProfileUpdate(@NotBlank @Size(max = 120) String fullName, @NotBlank @Size(min=10,max=10) @Pattern(regexp = "[6-9][0-9]{9}") String phone,
            @Pattern(regexp = "en|ta") String language, @Size(max = 120) String village,
            @Size(max = 120) String district,
            @DecimalMin("0.01") BigDecimal farmSizeAcres, @Size(max = 1000) String bio,
            @Size(max = 180) String companyName,
            @Size(max = 24) String buyerType, @Size(max = 20) String gstin) {
    }

    public record ListingWrite(@NotNull Long categoryId,
            @NotBlank @Pattern(regexp = "[a-z][a-z0-9_]{0,23}") String dryCropCode,
            @NotBlank @Size(max = 180) String title, @NotBlank @Size(max = 120) String variety,
            @Size(max = 5000) String description, @NotNull @DecimalMin("0.01") @jakarta.validation.constraints.Digits(integer = 10, fraction = 2) BigDecimal pricePerUnit,
            @NotBlank @Pattern(regexp = "KG|QUINTAL|TON") String unit,
            @NotNull @DecimalMin("0.000") @jakarta.validation.constraints.Digits(integer = 10, fraction = 3) BigDecimal stockQty,
            @NotNull @DecimalMin("0.001") @jakarta.validation.constraints.Digits(integer = 10, fraction = 3) BigDecimal minOrderQty, @NotBlank @Size(max = 120) String district,
            Map<String, Object> attributes) {
    }

    public record QuoteItem(@NotNull Long listingId, @NotNull @DecimalMin("0.001") @jakarta.validation.constraints.Digits(integer = 10, fraction = 3) BigDecimal quantity,
            @DecimalMin("0.01") @jakarta.validation.constraints.Digits(integer = 10, fraction = 2) BigDecimal expectedPrice) {
        public QuoteItem(Long listingId, BigDecimal quantity) {
            this(listingId, quantity, null);
        }
    }

    public record DeliveryDetails(
        @NotBlank @Size(min=10,max=500) String address,
        @NotBlank @Pattern(regexp="[6-9][0-9]{9}") String phone) {}

    public record QuoteRequest(@NotNull @Size(min = 1, max = 50) List<@Valid QuoteItem> items,
            @NotBlank @Pattern(regexp = "PICKUP|DELIVERY") String fulfilment, @Size(max = 120) String deliveryDistrict,
            @jakarta.validation.constraints.Future java.time.Instant pickupAt, @NotNull @Valid DeliveryDetails delivery) {
        public QuoteRequest(List<QuoteItem> items, String fulfilment, String deliveryDistrict) {
            this(items, fulfilment, deliveryDistrict, null, null);
        }
    }

    public record EnquiryWrite(@NotNull Long listingId, @NotBlank @Pattern(regexp = "call|bulk") String kind,
            @NotNull @jakarta.validation.constraints.Min(0) @jakarta.validation.constraints.Max(100000) Integer quantity,
            @jakarta.validation.constraints.Future java.time.Instant pickupAt) {}

    public record CartChange(@NotNull Long listingId, @NotNull @jakarta.validation.constraints.Min(0)
            @jakarta.validation.constraints.Max(100000) Integer quantity, boolean add) {}

    public record CartCheckout(@jakarta.validation.constraints.Future java.time.Instant pickupAt,
            @NotNull @Size(min = 1, max = 50) List<@Valid QuoteItem> items, @NotNull @Valid DeliveryDetails delivery) {}

    public record OfferWrite(@NotNull Long listingId, @NotNull @DecimalMin("0.001") @jakarta.validation.constraints.Digits(integer = 10, fraction = 3) BigDecimal quantity,
            @NotNull @DecimalMin("0.01") @jakarta.validation.constraints.Digits(integer = 10, fraction = 2)
            BigDecimal offeredPrice, @Size(max = 1000) String message,
            @jakarta.validation.constraints.Future java.time.Instant pickupAt, @NotNull @Valid DeliveryDetails delivery) {
        public OfferWrite(Long listingId, BigDecimal quantity, BigDecimal offeredPrice, String message) {
            this(listingId, quantity, offeredPrice, message, null, null);
        }
    }

    public record CounterWrite(@NotNull @DecimalMin("0.001") @jakarta.validation.constraints.Digits(integer = 10, fraction = 3) BigDecimal quantity,
            @NotNull @DecimalMin("0.01") @jakarta.validation.constraints.Digits(integer = 10, fraction = 2)
            BigDecimal offeredPrice, @Size(max = 1000) String message) {
    }

    public record StatusWrite(@NotBlank @Size(max = 32) String status, @Size(max = 500) String note) {
    }

    public record DisputeWrite(@NotBlank @Size(max = 1000) String reason) {
    }

    public record VerificationWrite(@Size(max = 1000) String note) {
    }

    public record DeliveryRateWrite(Long id, @Size(max = 120) String districtFrom, @Size(max = 120) String districtTo,
            @Size(max = 120) String zone, @NotNull @DecimalMin("0") BigDecimal ratePerKg,
            @NotNull @DecimalMin("0") BigDecimal baseFee) {
    }

    public record ResolveDispute(@NotBlank @Size(max = 1000) String resolution) {
    }

    public record MockPaymentComplete(@NotBlank String outcome) {
    }
}
