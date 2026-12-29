package com.uzhavarlink.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.uzhavarlink.exception.ApiException;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
public class PaymentGateway {
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final ObjectMapper json;
    private final String keyId;
    private final String secret;
    private final String webhookSecret;
    private final String provider;
    private final MockPaymentGateway demo;

    public PaymentGateway(ObjectMapper json, Environment environment, MockPaymentGateway demo,
            @Value("${RAZORPAY_KEY_ID:}") String keyId,
            @Value("${RAZORPAY_KEY_SECRET:}") String secret,
            @Value("${RAZORPAY_WEBHOOK_SECRET:}") String webhookSecret) {
        this.json = json;
        this.demo = demo;
        this.keyId = keyId.strip();
        this.secret = secret;
        this.webhookSecret = webhookSecret;
        boolean dev = environment.acceptsProfiles(Profiles.of("dev"));
        if (!keyId.isBlank() || !secret.isBlank() || !webhookSecret.isBlank()) {
            if (!this.keyId.matches("rzp_(test|live)_[A-Za-z0-9]+") || secret.isBlank()
                    || webhookSecret.isBlank() || (dev && this.keyId.startsWith("rzp_live_"))) {
                throw new IllegalStateException("Check Razorpay settings. The dev profile accepts test keys only.");
            }
            provider = "razorpay";
        } else {
            provider = dev ? "mock" : "disabled";
        }
    }

    public String provider() { return provider; }
    public String keyId() { return keyId; }
    public boolean testPayment() { return provider.equals("mock") || keyId.startsWith("rzp_test_"); }

    public String createOrder(String receipt, long paise) {
        if (provider.equals("mock")) return demo.newReference();
        requireRazorpay();
        JsonNode result = request("/orders", Map.of("receipt", receipt, "amount", paise, "currency", "INR"));
        if (!result.path("id").asText().matches("order_[A-Za-z0-9]+")
                || !result.path("currency").asText().equals("INR") || result.path("amount").asLong() != paise)
            throw unavailable();
        return result.path("id").asText();
    }

    public JsonNode verifyCheckout(String order, String payment, String signature) {
        requireRazorpay();
        if (!payment.matches("pay_[A-Za-z0-9]+") || !valid(order + "|" + payment, secret, signature))
            throw invalidSignature();
        JsonNode result = request("/payments/" + payment, null);
        if (!payment.equals(result.path("id").asText())) throw invalidSignature();
        return result;
    }

    public JsonNode verifyWebhook(String body, String signature) {
        requireRazorpay();
        if (!valid(body, webhookSecret, signature)) throw invalidSignature();
        try {
            return json.readTree(body);
        } catch (IOException ex) {
            throw ApiException.badRequest("Invalid payment event.");
        }
    }

    private void requireRazorpay() {
        if (!provider.equals("razorpay")) throw ApiException.forbidden();
    }

    private boolean valid(String message, String key, String signature) {
        if (signature == null || !signature.matches("[A-Fa-f0-9]{64}")) return false;
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return MessageDigest.isEqual(mac.doFinal(message.getBytes(StandardCharsets.UTF_8)),
                    HexFormat.of().parseHex(signature));
        } catch (java.security.GeneralSecurityException ex) {
            throw new IllegalStateException("Payment signature verification failed.", ex);
        }
    }

    private JsonNode request(String path, Map<String, Object> body) {
        String credentials = Base64.getEncoder().encodeToString((keyId + ":" + secret).getBytes(StandardCharsets.UTF_8));
        var builder = HttpRequest.newBuilder(URI.create("https://api.razorpay.com/v1" + path))
                .timeout(Duration.ofSeconds(12)).header("Authorization", "Basic " + credentials);
        try {
            if (body != null) builder.header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
            var response = client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) throw unavailable();
            return json.readTree(response.body());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (IOException ex) {
            throw unavailable();
        }
    }

    private ApiException invalidSignature() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_PAYMENT_SIGNATURE", "Invalid payment signature.");
    }

    private ApiException unavailable() {
        return new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_UNAVAILABLE", "Payment service unavailable.");
    }
}
