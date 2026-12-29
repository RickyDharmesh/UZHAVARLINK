package com.uzhavarlink.service;

import com.uzhavarlink.dto.ApiModels;
import com.uzhavarlink.exception.ApiException;
import com.uzhavarlink.repository.JdbcRepository;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MarketService {
    private final JdbcRepository jdbc;
    private final OrderService orders;
    private final PaymentGateway gateway;

    public MarketService(JdbcRepository jdbc, OrderService orders, PaymentGateway gateway) {
        this.jdbc = jdbc;
        this.orders = orders;
        this.gateway = gateway;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> activity(long user) {
        var pickups = jdbc.queryForList("""
            SELECT o.id, o.buyer_id AS buyerId, o.farmer_id AS farmerId, b.full_name AS buyerName,
                   f.full_name AS farmerName, i.listing_id AS listingId, l.dry_crop_code AS crop,
                   l.district AS place, i.quantity, i.unit_price AS price, o.total, o.status, o.delivery_address AS delivery,
                   UNIX_TIMESTAMP(o.pickup_at) * 1000 AS pickup, UNIX_TIMESTAMP(o.created_at) * 1000 AS created,
                   a.id AS offerId, o.order_no AS orderNo, o.payment_status AS paymentStatus,
                   p.method AS paymentMethod, p.test_payment AS testPayment, p.provider AS paymentProvider,
                   p.transaction_ref AS paymentRef, UNIX_TIMESTAMP(p.paid_at) * 1000 AS paidAt
            FROM orders o JOIN order_items i ON i.order_id=o.id
            JOIN listings l ON l.id=i.listing_id JOIN users b ON b.id=o.buyer_id
            JOIN users f ON f.id=o.farmer_id LEFT JOIN offers a ON a.order_id=o.id
            LEFT JOIN payments p ON p.id=(SELECT MAX(id) FROM payments WHERE order_id=o.id)
            WHERE (o.buyer_id=? OR o.farmer_id=?) AND o.fulfilment IN ('PICKUP','DELIVERY') AND i.unit_snapshot='KG'
            ORDER BY o.id DESC
            """, user, user);
        var enquiries = jdbc.queryForList("""
            SELECT e.id, e.kind, e.buyer_id AS buyerId, l.farmer_id AS farmerId, b.full_name AS buyerName,
                   f.full_name AS farmerName, e.listing_id AS listingId, l.dry_crop_code AS crop,
                   l.district AS place, e.quantity, e.price, e.sample_call AS sampleCall,
                   UNIX_TIMESTAMP(e.pickup_at) * 1000 AS pickup, UNIX_TIMESTAMP(e.created_at) * 1000 AS created
            FROM market_enquiries e JOIN listings l ON l.id=e.listing_id
            JOIN users b ON b.id=e.buyer_id JOIN users f ON f.id=l.farmer_id
            WHERE e.buyer_id=? OR l.farmer_id=? ORDER BY e.id DESC
            """, user, user);
        var offers = jdbc.queryForList("""
            SELECT a.id, a.buyer_id AS buyerId, l.farmer_id AS farmerId, b.full_name AS buyerName,
                   f.full_name AS farmerName, a.listing_id AS listingId, l.dry_crop_code AS crop,
                   l.district AS place, a.quantity, a.offered_price AS price, a.status,
                   a.awaiting_role AS awaitingRole, a.order_id AS orderId, a.parent_offer_id AS parentId,
                   UNIX_TIMESTAMP(a.pickup_at) * 1000 AS pickup, UNIX_TIMESTAMP(a.created_at) * 1000 AS created
            FROM offers a JOIN listings l ON l.id=a.listing_id
            JOIN users b ON b.id=a.buyer_id JOIN users f ON f.id=l.farmer_id
            WHERE (a.buyer_id=? OR l.farmer_id=?) AND l.unit='KG' ORDER BY a.id DESC
            """, user, user);
        var cart = jdbc.queryForList("SELECT listing_id AS listingId, quantity FROM market_cart WHERE buyer_id=?", user);
        return Map.of("orders", pickups, "enquiries", enquiries, "offers", offers, "cart", cart,
                "gateway", gateway.provider(), "testPayment", gateway.testPayment());
    }

    private Map<String, Object> listing(long buyer, long id) {
        var rows = jdbc.queryForList("""
            SELECT l.price_per_unit, l.stock_qty, l.min_order_qty, l.demo_data, u.phone
            FROM listings l JOIN users u ON u.id=l.farmer_id
            JOIN farmer_profiles f ON f.user_id=l.farmer_id
            WHERE l.id=? AND l.farmer_id<>? AND l.status='PUBLISHED' AND l.unit='KG'
              AND u.status='ACTIVE' AND f.verification_status='VERIFIED' FOR UPDATE
            """, id, buyer);
        if (rows.isEmpty()) throw ApiException.notFound();
        return rows.getFirst();
    }

    @Transactional
    public long enquire(long buyer, ApiModels.EnquiryWrite input) {
        var listing = listing(buyer, input.listingId());
        boolean call = input.kind().equals("call");
        boolean practice = call && listing.get("phone") == null;
        if (practice && !Boolean.TRUE.equals(listing.get("demo_data"))) throw ApiException.notFound();
        if (call ? input.quantity() != 0 || input.pickupAt() != null
                : input.quantity() < 1 || input.pickupAt() == null) {
            throw ApiException.badRequest("Check the enquiry details.");
        }
        jdbc.update("""
            INSERT INTO market_enquiries (listing_id,buyer_id,kind,quantity,price,sample_call,pickup_at)
            VALUES (?,?,?,?,?,?,?)
            """, input.listingId(), buyer, input.kind(), input.quantity(), listing.get("price_per_unit"),
            practice, call ? null : Timestamp.from(input.pickupAt()));
        return jdbc.queryForObject("SELECT LAST_INSERT_ID()", Long.class);
    }

    @Transactional
    public void changeCart(long buyer, ApiModels.CartChange input) {
        long id = input.listingId();
        if (input.quantity() == 0 && !input.add()) {
            jdbc.update("DELETE FROM market_cart WHERE buyer_id=? AND listing_id=?", buyer, id);
            return;
        }
        var listing = listing(buyer, id);
        var existing = jdbc.queryForList("SELECT quantity FROM market_cart WHERE buyer_id=? AND listing_id=? FOR UPDATE", buyer, id);
        BigDecimal quantity = BigDecimal.valueOf(input.quantity());
        if (input.add() && !existing.isEmpty()) quantity = quantity.add((BigDecimal) existing.getFirst().get("quantity"));
        if (quantity.compareTo((BigDecimal) listing.get("stock_qty")) > 0)
            throw ApiException.unprocessable("INSUFFICIENT_STOCK", "Not enough stock.");
        if (quantity.compareTo((BigDecimal) listing.get("min_order_qty")) < 0)
            throw ApiException.unprocessable("MINIMUM_ORDER", "Check the minimum quantity.");
        jdbc.update("""
            INSERT INTO market_cart (buyer_id,listing_id,quantity) VALUES (?,?,?)
            ON DUPLICATE KEY UPDATE quantity=?
            """, buyer, id, quantity, quantity);
    }

    @Transactional
    public List<Long> checkout(long buyer, ApiModels.CartCheckout input) {
        var cart = new TreeMap<Long, BigDecimal>();
        for (var row : jdbc.queryForList("SELECT listing_id,quantity FROM market_cart WHERE buyer_id=? FOR UPDATE", buyer))
            cart.put(((Number) row.get("listing_id")).longValue(), (BigDecimal) row.get("quantity"));
        var items = new TreeMap<Long, ApiModels.QuoteItem>();
        for (var item : input.items()) {
            if (items.put(item.listingId(), item) != null || !cart.containsKey(item.listingId())
                    || cart.get(item.listingId()).compareTo(item.quantity()) != 0 || item.expectedPrice() == null)
                throw ApiException.conflict("CART_CHANGED", "Review the updated cart.");
        }
        if (items.size() != cart.size()) throw ApiException.conflict("CART_CHANGED", "Review the updated cart.");
        var ids = new ArrayList<Long>();
        for (var item : items.values()) {
            var order = orders.create(buyer, new ApiModels.QuoteRequest(List.of(item), "DELIVERY", null, null, input.delivery()));
            ids.add(((Number) order.get("id")).longValue());
        }
        jdbc.update("DELETE FROM market_cart WHERE buyer_id=?", buyer);
        return ids;
    }
}
