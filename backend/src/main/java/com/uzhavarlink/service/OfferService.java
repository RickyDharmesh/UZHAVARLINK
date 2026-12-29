package com.uzhavarlink.service;

import com.uzhavarlink.exception.ApiException;
import com.uzhavarlink.dto.ApiModels;
import com.uzhavarlink.service.UserContext;
import com.uzhavarlink.service.NotificationService;
import com.uzhavarlink.service.OrderService;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import com.uzhavarlink.repository.JdbcRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OfferService {
    private final JdbcRepository jdbc;private final NotificationService notifications;private final OrderService orders;
    public OfferService(JdbcRepository jdbc,NotificationService notifications,OrderService orders){this.jdbc=jdbc;this.notifications=notifications;this.orders=orders;}

    @Transactional
    public Map<String,Object> create(long buyerId,ApiModels.OfferWrite input){
        Map<String,Object> listing=listing(input.listingId());long farmer=((Number)listing.get("farmer_id")).longValue();
        if(farmer==buyerId)throw ApiException.unprocessable("OWN_LISTING","You cannot make an offer on your own listing.");
        checkQuantity(input.quantity(),(BigDecimal)listing.get("stock_qty"),(BigDecimal)listing.get("min_order_qty"));
        Timestamp expires=Timestamp.from(Instant.now().plus(72,ChronoUnit.HOURS));
        jdbc.update("INSERT INTO offers(listing_id,buyer_id,quantity,offered_price,status,created_by,awaiting_role,message,expires_at,pickup_at) VALUES(?,?,?,?,'PENDING',?,'FARMER',?,?,?)",
            input.listingId(),buyerId,input.quantity(),input.offeredPrice(),buyerId,input.message(),expires,
            null);
        jdbc.update("UPDATE offers SET delivery_address=JSON_OBJECT('address',?,'phone',?) WHERE id=LAST_INSERT_ID()", input.delivery().address(), input.delivery().phone());
        long id=jdbc.queryForObject("SELECT LAST_INSERT_ID()",Long.class);
        notifications.create(farmer,"OFFER","notification.offer.new",Map.of("offerId",id,"listingId",input.listingId()));return getForUser(id,buyerId);
    }

    public Map<String,Object> list(long userId,int page,int size){
        int p=Math.max(0,page),s=Math.min(50,Math.max(1,size));
        String query=offerSql()+" WHERE (o.buyer_id=? OR l.farmer_id=?) ORDER BY o.created_at DESC, o.id DESC LIMIT ? OFFSET ?";
        Long total=jdbc.queryForObject("SELECT COUNT(*) FROM offers o JOIN listings l ON l.id=o.listing_id WHERE o.buyer_id=? OR l.farmer_id=?",Long.class,userId,userId);
        return Map.of("items",jdbc.queryForList(query,userId,userId,s,p*s),"page",p,"size",s,"totalItems",total==null?0:total);
    }

    @Transactional
    public Map<String,Object> accept(long userId,String role,long id){
        Map<String,Object> offer=ownedOffer(id,userId,role);assertWaiting(offer,role);
        int changed=jdbc.update("UPDATE offers SET status='ACCEPTED' WHERE id=? AND status='PENDING'",id);
        if(changed==0)throw ApiException.conflict("OFFER_STATE_CONFLICT","This offer has already been answered.");
        long buyer=((Number)offer.get("buyerId")).longValue(),farmer=((Number)offer.get("farmerId")).longValue();
        Map<String,Object> order=orders.createFromOffer(buyer,((Number)offer.get("listingId")).longValue(),(BigDecimal)offer.get("quantity"),(BigDecimal)offer.get("offeredPrice"),
            new ApiModels.DeliveryDetails((String)offer.get("deliveryAddress"), (String)offer.get("deliveryPhone")));
        jdbc.update("UPDATE offers SET order_id=? WHERE id=?", order.get("id"), id);
        notifications.create(role.equals("FARMER")?buyer:farmer,"OFFER","notification.offer.accepted",Map.of("offerId",id));
        Map<String,Object> result=new LinkedHashMap<>(getForUser(id,userId));result.put("order",order);return result;
    }

    @Transactional
    public Map<String,Object> reject(long userId,String role,long id){
        Map<String,Object> offer=ownedOffer(id,userId,role);assertWaiting(offer,role);
        if(jdbc.update("UPDATE offers SET status='REJECTED' WHERE id=? AND status='PENDING'",id)==0)throw ApiException.conflict("OFFER_STATE_CONFLICT","This offer has already been answered.");
        long other=role.equals("FARMER")?((Number)offer.get("buyerId")).longValue():((Number)offer.get("farmerId")).longValue();
        notifications.create(other,"OFFER","notification.offer.rejected",Map.of("offerId",id));return getForUser(id,userId);
    }

    @Transactional
    public Map<String,Object> counter(long userId,String role,long id,ApiModels.CounterWrite input){
        Map<String,Object> offer=ownedOffer(id,userId,role);assertWaiting(offer,role);
        Map<String,Object> listing=listing(((Number)offer.get("listingId")).longValue());
        checkQuantity(input.quantity(),(BigDecimal)listing.get("stock_qty"),(BigDecimal)listing.get("min_order_qty"));
        if(jdbc.update("UPDATE offers SET status='COUNTERED' WHERE id=? AND status='PENDING'",id)==0)throw ApiException.conflict("OFFER_STATE_CONFLICT","This offer has already been answered.");
        String waiting=role.equals("FARMER")?"BUYER":"FARMER";Timestamp expires=Timestamp.from(Instant.now().plus(72,ChronoUnit.HOURS));
        jdbc.update("INSERT INTO offers(listing_id,buyer_id,quantity,offered_price,status,parent_offer_id,created_by,awaiting_role,message,expires_at,pickup_at) VALUES(?,?,?,?,'PENDING',?,?,?,?,?,?)",
            offer.get("listingId"),offer.get("buyerId"),input.quantity(),input.offeredPrice(),id,userId,waiting,input.message(),expires,offer.get("pickupAt"));
        long next=jdbc.queryForObject("SELECT LAST_INSERT_ID()",Long.class);
        jdbc.update("UPDATE offers SET delivery_address=(SELECT address_json FROM (SELECT delivery_address AS address_json FROM offers WHERE id=?) source) WHERE id=?",id,next);long notifyTo=role.equals("FARMER")?((Number)offer.get("buyerId")).longValue():((Number)offer.get("farmerId")).longValue();
        notifications.create(notifyTo,"OFFER","notification.offer.countered",Map.of("offerId",next,"listingId",offer.get("listingId"),"parentOfferId",id));return getForUser(next,userId);
    }

    @Transactional
    public Map<String,Object> withdraw(long buyerId,long id){
        Map<String,Object> offer=ownedOffer(id,buyerId,"BUYER");
        if(!buyerIdEqualsCreatedBy(offer,buyerId)||!"PENDING".equals(offer.get("status")))throw ApiException.conflict("OFFER_STATE_CONFLICT","This offer cannot be withdrawn now.");
        jdbc.update("UPDATE offers SET status='WITHDRAWN' WHERE id=?",id);long farmer=((Number)offer.get("farmerId")).longValue();
        notifications.create(farmer,"OFFER","notification.offer.withdrawn",Map.of("offerId",id));return getForUser(id,buyerId);
    }

    @Scheduled(fixedDelay=60000)
    @Transactional
    public void expireOffers(){jdbc.update("UPDATE offers SET status='EXPIRED' WHERE status='PENDING' AND (expires_at<=CURRENT_TIMESTAMP OR pickup_at<=CURRENT_TIMESTAMP)");}

    private Map<String,Object> ownedOffer(long id,long userId,String role){
        String owner=role.equals("FARMER")?"l.farmer_id":"o.buyer_id";
        List<Map<String,Object>> rows=jdbc.queryForList(offerSql()+" WHERE o.id=? AND "+owner+"=? FOR UPDATE",id,userId);
        if(rows.isEmpty())throw ApiException.notFound();return rows.getFirst();
    }
    private Map<String,Object> getForUser(long id,long userId){
        List<Map<String,Object>> rows=jdbc.queryForList(offerSql()+" WHERE o.id=? AND (o.buyer_id=? OR l.farmer_id=?)",id,userId,userId);
        if(rows.isEmpty())throw ApiException.notFound();return rows.getFirst();
    }
    private Map<String,Object> listing(long id){
        List<Map<String,Object>> rows=jdbc.queryForList("SELECT l.id,l.farmer_id,l.stock_qty,l.min_order_qty,l.status FROM listings l JOIN users u ON u.id=l.farmer_id JOIN farmer_profiles fp ON fp.user_id=l.farmer_id WHERE l.id=? AND l.status='PUBLISHED' AND u.status='ACTIVE' AND fp.verification_status='VERIFIED'",id);
        if(rows.isEmpty())throw ApiException.notFound();return rows.getFirst();
    }
    private void checkQuantity(BigDecimal quantity,BigDecimal stock,BigDecimal min){
        if(quantity.compareTo(min)<0)throw ApiException.unprocessable("MINIMUM_ORDER","The quantity is below the listing minimum order.");
        if(quantity.compareTo(stock)>0)throw ApiException.unprocessable("INSUFFICIENT_STOCK","The offer quantity is above available stock.");
    }
    private void assertWaiting(Map<String,Object> offer,String role){
        if(!"PENDING".equals(offer.get("status")))throw ApiException.conflict("OFFER_STATE_CONFLICT","This offer is no longer waiting for a response.");
        if(!(role.equals("FARMER") ? "FARMER" : "BUYER").equals(offer.get("awaitingRole")))throw ApiException.conflict("NOT_YOUR_TURN","The other party must respond first.");
        if (offer.get("pickupAt") instanceof Timestamp pickup && !pickup.toInstant().isAfter(Instant.now()))
            throw ApiException.conflict("PICKUP_EXPIRED", "Choose a new pickup time.");
        Object expires=offer.get("expiresAt");if(expires instanceof Timestamp ts&&ts.toInstant().isBefore(Instant.now()))throw ApiException.conflict("OFFER_EXPIRED","This offer has expired.");
    }
    private boolean buyerIdEqualsCreatedBy(Map<String,Object> offer,long userId){return ((Number)offer.get("createdBy")).longValue()==userId;}
    private String offerSql(){return "SELECT o.id,o.listing_id AS listingId,o.buyer_id AS buyerId,l.farmer_id AS farmerId,o.quantity,o.offered_price AS offeredPrice,o.status,o.parent_offer_id AS parentOfferId,o.created_by AS createdBy,o.awaiting_role AS awaitingRole,o.message,JSON_UNQUOTE(JSON_EXTRACT(o.delivery_address,'$.address')) AS deliveryAddress,JSON_UNQUOTE(JSON_EXTRACT(o.delivery_address,'$.phone')) AS deliveryPhone,o.pickup_at AS pickupAt,o.order_id AS orderId,o.expires_at AS expiresAt,o.created_at AS createdAt,l.title AS listingTitle,l.unit FROM offers o JOIN listings l ON l.id=o.listing_id";}
}
