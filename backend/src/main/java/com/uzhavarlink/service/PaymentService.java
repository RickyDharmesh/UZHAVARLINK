package com.uzhavarlink.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.uzhavarlink.exception.ApiException;
import com.uzhavarlink.repository.JdbcRepository;
import java.math.BigDecimal;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PaymentService {
    private final JdbcRepository jdbc;
    private final PaymentGateway gateway;
    private final NotificationService notifications;

    public PaymentService(JdbcRepository jdbc, PaymentGateway gateway, NotificationService notifications) {
        this.jdbc = jdbc;
        this.gateway = gateway;
        this.notifications = notifications;
    }

    @Transactional
    public Map<String, Object> create(long buyer, long orderId, String method) {
        var order = payableOrder(orderId, buyer, false);
        if (gateway.provider().equals("disabled")) throw unavailable();
        var amount = (BigDecimal) order.get("total");
        long paise = amount.movePointRight(2).longValueExact();
        var pending = jdbc.queryForList("""
            SELECT provider, provider_ref, test_payment FROM payments
            WHERE order_id=? AND status='CREATED' FOR UPDATE
            """, orderId);
        String ref;
        if (pending.isEmpty()) {
            ref = gateway.createOrder((String) order.get("order_no"), paise);
            jdbc.update("""
                INSERT INTO payments(order_id,provider,provider_ref,amount,status,method,test_payment)
                VALUES(?,?,?,?,'CREATED',?,?)
                """, orderId, gateway.provider(), ref, amount, method, gateway.testPayment());
        } else {
            var row = pending.getFirst();
            if (!gateway.provider().equals(row.get("provider")) ||
                    !Boolean.valueOf(gateway.testPayment()).equals(row.get("test_payment"))) throw unavailable();
            ref = (String) row.get("provider_ref");
            jdbc.update("UPDATE payments SET method=? WHERE provider_ref=?", method, ref);
        }
        jdbc.update("UPDATE orders SET payment_status='CREATED' WHERE id=?", orderId);
        return Map.of("provider", gateway.provider(), "providerRef", ref, "amount", amount, "paise", paise,
                "keyId", gateway.keyId(), "testPayment", gateway.testPayment());
    }

    @Transactional
    public void recordPickup(long farmer, long orderId) {
        var order = payableOrder(orderId, farmer, true);
        if (jdbc.queryForObject("SELECT COUNT(*) FROM payments WHERE order_id=? AND status='CREATED'", Integer.class, orderId) > 0)
            throw ApiException.conflict("PAYMENT_PENDING", "Check the online payment before collecting money.");
        String ref = "PICKUP-" + order.get("order_no");
        jdbc.update("""
            INSERT INTO payments(order_id,provider,provider_ref,amount,status,method,test_payment)
            VALUES(?,'pickup',?,?,'CREATED','pickup',FALSE)
            """, orderId, ref, order.get("total"));
        finish(orderId, ref, ref, "pickup", "PAID");
    }

    @Transactional
    public void completeMock(long buyer, String ref, String outcome) {
        if (!gateway.provider().equals("mock")) throw ApiException.forbidden();
        var payment = find(ref, "mock", buyer);
        if (!"CREATED".equals(payment.get("status"))) return;
        finish(id(payment), ref, ref, (String) payment.get("method"), outcome);
    }

    @Transactional
    public void verify(long buyer, String ref, String paymentId, String signature) {
        var payment = find(ref, "razorpay", buyer);
        var captured = gateway.verifyCheckout(ref, paymentId, signature);
        settle(payment, captured);
    }

    @Transactional
    public void webhook(String body, String signature) {
        JsonNode event = gateway.verifyWebhook(body, signature);
        if (!event.path("event").asText().equals("payment.captured")) return;
        JsonNode payment = event.path("payload").path("payment").path("entity");
        settle(find(payment.path("order_id").asText(), "razorpay", null), payment);
    }

    private void settle(Map<String, Object> payment, JsonNode captured) {
        String ref = (String) payment.get("provider_ref");
        String paymentId = captured.path("id").asText();
        if (!ref.equals(captured.path("order_id").asText()) || !paymentId.matches("pay_[A-Za-z0-9]+")
                || !"INR".equals(captured.path("currency").asText())
                || captured.path("amount").asLong() != ((BigDecimal) payment.get("amount")).movePointRight(2).longValueExact())
            throw ApiException.conflict("PAYMENT_MISMATCH", "Payment details do not match the order.");
        if (!"captured".equals(captured.path("status").asText()) || !captured.path("captured").asBoolean())
            throw ApiException.conflict("PAYMENT_PENDING", "Waiting for confirmation from Razorpay.");
        finish(id(payment), ref, paymentId, captured.path("method").asText(), "PAID");
    }

    private Map<String, Object> payableOrder(long id, long user, boolean pickup) {
        var rows = jdbc.queryForList("SELECT * FROM orders WHERE id=? AND " +
                (pickup ? "farmer_id" : "buyer_id") + "=? FOR UPDATE", id, user);
        if (rows.isEmpty()) throw ApiException.notFound();
        var order = rows.getFirst();
        if ("PAID".equals(order.get("payment_status")))
            throw ApiException.conflict("ALREADY_PAID", "This order is already paid.");
        if (!"DELIVERY".equals(order.get("fulfilment")) || "REFUNDED".equals(order.get("payment_status"))
                || !(pickup ? Set.of("READY_FOR_PICKUP") : Set.of("ACCEPTED", "PREPARING", "DISPATCHED", "DELIVERED", "READY_FOR_PICKUP"))
                        .contains(order.get("status"))) throw unavailable();
        return order;
    }

    private Map<String, Object> find(String ref, String provider, Long buyer) {
        var rows = jdbc.queryForList("""
            SELECT p.*, o.buyer_id FROM payments p JOIN orders o ON p.order_id=o.id
            WHERE p.provider_ref=? AND p.provider=?
            """, ref, provider);
        if (rows.isEmpty() || (buyer != null && !buyer.equals(rows.getFirst().get("buyer_id"))))
            throw ApiException.notFound();
        return rows.getFirst();
    }

    private long id(Map<String, Object> payment) {
        return ((Number) payment.get("order_id")).longValue();
    }

    private void finish(long orderId, String ref, String transaction, String method, String outcome) {
        var order = jdbc.queryForMap("SELECT buyer_id,payment_status,status FROM orders WHERE id=? FOR UPDATE", orderId);
        var payment = jdbc.queryForMap("SELECT status,transaction_ref FROM payments WHERE provider_ref=? FOR UPDATE", ref);
        if (outcome.equals(payment.get("status")) && transaction.equals(payment.get("transaction_ref"))) return;
        if (!"CREATED".equals(payment.get("status")) || "PAID".equals(order.get("payment_status"))
                || "CANCELLED".equals(order.get("status"))) throw unavailable();
        jdbc.update("""
            UPDATE payments SET status=?,transaction_ref=?,method=?,paid_at=IF(?='PAID',CURRENT_TIMESTAMP,NULL)
            WHERE provider_ref=?
            """, outcome, transaction, method, outcome, ref);
        jdbc.update("UPDATE orders SET payment_status=? WHERE id=?", outcome, orderId);
        var details = Map.<String, Object>of("orderId", orderId, "status", outcome);
        notifications.create(((Number) order.get("buyer_id")).longValue(), "PAYMENT", "notification.payment.result", details);
    }

    private ApiException unavailable() {
        return ApiException.conflict("PAYMENT_UNAVAILABLE", "Payment is unavailable for this order.");
    }
}
