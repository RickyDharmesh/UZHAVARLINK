package com.uzhavarlink.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.uzhavarlink.exception.ApiException;
import com.uzhavarlink.dto.ApiModels;
import com.uzhavarlink.service.NotificationService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import com.uzhavarlink.repository.JdbcRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderService {
    private record Line(long listingId,long farmerId,String title,String unit,String district,BigDecimal price,
                        BigDecimal stock,BigDecimal min,BigDecimal quantity,BigDecimal weightKg) {}
    private final JdbcRepository jdbc; private final ObjectMapper json; private final NotificationService notifications; private final BigDecimal feePercent;
    public OrderService(JdbcRepository jdbc,ObjectMapper json,NotificationService notifications,@Value("${uzhavarlink.platform-fee-percent:0}") BigDecimal feePercent){this.jdbc=jdbc;this.json=json;this.notifications=notifications;this.feePercent=feePercent;}

    public Map<String,Object> quote(long buyerId,ApiModels.QuoteRequest request){return buildQuote(buyerId,request,Map.of(),false);}

    @Transactional
    public Map<String,Object> create(long buyerId,ApiModels.QuoteRequest request){return placeOrder(buyerId,request,Map.of());}

    @Transactional
    public Map<String,Object> createFromOffer(long buyerId,long listingId,BigDecimal quantity,BigDecimal agreedPrice, ApiModels.DeliveryDetails delivery){
        ApiModels.QuoteRequest request=new ApiModels.QuoteRequest(List.of(new ApiModels.QuoteItem(listingId,quantity)),"DELIVERY",null,null,delivery);
        return placeOrder(buyerId,request,Map.of(listingId,agreedPrice));
    }

    public Map<String,Object> list(long userId,int page,int size){
        int p=Math.max(0,page),s=Math.min(50,Math.max(1,size));
        Long total=jdbc.queryForObject("SELECT COUNT(*) FROM orders WHERE buyer_id=? OR farmer_id=?",Long.class,userId,userId);
        List<Map<String,Object>> items=jdbc.queryForList("SELECT id,order_no AS orderNo,buyer_id AS buyerId,farmer_id AS farmerId,status,payment_status AS paymentStatus,fulfilment,pickup_at AS pickupAt,crop_subtotal AS cropSubtotal,delivery_estimate AS deliveryEstimate,platform_fee AS platformFee,total,created_at AS createdAt FROM orders WHERE buyer_id=? OR farmer_id=? ORDER BY created_at DESC LIMIT ? OFFSET ?",userId,userId,s,p*s);
        return Map.of("items",items,"page",p,"size",s,"totalItems",total==null?0:total);
    }

    public Map<String,Object> get(long userId,long orderId){
        List<Map<String,Object>> rows=jdbc.queryForList("SELECT id,order_no AS orderNo,buyer_id AS buyerId,farmer_id AS farmerId,status,payment_status AS paymentStatus,fulfilment,pickup_at AS pickupAt,delivery_address AS deliveryAddress,crop_subtotal AS cropSubtotal,delivery_estimate AS deliveryEstimate,platform_fee AS platformFee,total,created_at AS createdAt,updated_at AS updatedAt FROM orders WHERE id=? AND (buyer_id=? OR farmer_id=?)",orderId,userId,userId);
        if(rows.isEmpty())throw ApiException.notFound();Map<String,Object> result=new LinkedHashMap<>(rows.getFirst());
        result.put("items",jdbc.queryForList("SELECT listing_id AS listingId,title_snapshot AS title,unit_snapshot AS unit,unit_price AS unitPrice,quantity,line_total AS lineTotal FROM order_items WHERE order_id=?",orderId));
        result.put("history",jdbc.queryForList("SELECT from_status AS fromStatus,to_status AS toStatus,changed_by AS changedBy,note,created_at AS createdAt FROM order_status_history WHERE order_id=? ORDER BY created_at,id",orderId));
        return result;
    }

    @Transactional
    public Map<String,Object> updateStatus(long farmerId,long orderId,ApiModels.StatusWrite input){
        Map<String,Object> order=orderForFarmerForUpdate(orderId,farmerId);String from=(String)order.get("status"),to=input.status().toUpperCase();String fulfilment=(String)order.get("fulfilment");
        boolean allowed=switch(from){
            case "PENDING_CONFIRMATION" -> "ACCEPTED".equals(to)||"CANCELLED".equals(to);
            case "ACCEPTED" -> "PREPARING".equals(to)||"CANCELLED".equals(to);
            case "PREPARING", "READY_FOR_PICKUP" -> "DISPATCHED".equals(to)||"CANCELLED".equals(to);
            case "DISPATCHED" -> "DELIVERED".equals(to);
            default -> false;
        };
        if(!allowed)throw ApiException.conflict("INVALID_ORDER_TRANSITION","That order status change is not allowed.");
        if("CANCELLED".equals(to)){
            if("PAID".equals(order.get("payment_status")))throw ApiException.conflict("ORDER_ALREADY_PAID","A paid order needs an admin resolution before cancellation.");
            failPendingPayments(orderId);
            restoreStock(orderId);
        }
        transition(orderId,farmerId,from,to,input.note());
        notifyOrder(((Number)order.get("buyer_id")).longValue(),to,orderId);
        return get(farmerId,orderId);
    }

    @Transactional
    public Map<String,Object> cancel(long userId,String role,long orderId){
        Map<String,Object> order=orderAnyForUpdate(orderId);String from=(String)order.get("status");
        long buyer=((Number)order.get("buyer_id")).longValue(),farmer=((Number)order.get("farmer_id")).longValue();
        boolean isBuyer="CONSUMER".equals(role)||"BUSINESS".equals(role);
        if((isBuyer&&buyer!=userId)||(!isBuyer&&farmer!=userId))throw ApiException.notFound();
        if(!List.of("PENDING_CONFIRMATION","ACCEPTED","PREPARING","READY_FOR_PICKUP").contains(from))throw ApiException.conflict("ORDER_CANNOT_CANCEL","This order can no longer be cancelled.");
        if(isBuyer&&!"PENDING_CONFIRMATION".equals(from))throw ApiException.conflict("ORDER_CANNOT_CANCEL","You can cancel only before the farmer accepts the order.");
        if("PAID".equals(order.get("payment_status")))throw ApiException.conflict("ORDER_ALREADY_PAID","A paid order needs an admin resolution before cancellation.");
        failPendingPayments(orderId);
        restoreStock(orderId);transition(orderId,userId,from,"CANCELLED","Cancelled by "+(isBuyer?"buyer":"farmer"));
        notifyOrder(isBuyer?farmer:buyer,"CANCELLED",orderId);return get(userId,orderId);
    }

    @Transactional
    public Map<String,Object> dispute(long buyerId,long orderId,ApiModels.DisputeWrite input){
        Map<String,Object> order=orderForBuyerForUpdate(orderId,buyerId);String status=(String)order.get("status");
        if(!List.of("DISPATCHED","DELIVERED").contains(status))throw ApiException.conflict("DISPUTE_NOT_AVAILABLE","A dispute can be opened after dispatch.");
        jdbc.update("INSERT INTO disputes(order_id,raised_by,reason) VALUES(?,?,?)",orderId,buyerId,input.reason());
        transition(orderId,buyerId,status,"DISPUTED","Dispute raised: "+input.reason());
        notifyOrder(((Number)order.get("farmer_id")).longValue(),"DISPUTED",orderId);return get(buyerId,orderId);
    }

    private Map<String,Object> placeOrder(long buyerId,ApiModels.QuoteRequest request,Map<Long,BigDecimal> overrides){
        Map<String,Object> quote=buildQuote(buyerId,request,overrides,true);
        @SuppressWarnings("unchecked") List<Line> lines=(List<Line>)quote.get("_lines");
        for(Line line:lines){
            int changed=jdbc.update("UPDATE listings SET stock_qty=stock_qty-? WHERE id=? AND farmer_id=? AND status='PUBLISHED' AND stock_qty>=?",
                line.quantity(),line.listingId(),line.farmerId(),line.quantity());
            if(changed==0)throw ApiException.unprocessable("INSUFFICIENT_STOCK","One of the crop lots no longer has enough available stock.");
            jdbc.update("UPDATE listings SET status='SOLD_OUT' WHERE id=? AND stock_qty=0 AND status='PUBLISHED'",line.listingId());
        }
        String fulfilment="DELIVERY";String addr=writeJson(request.delivery());
        String orderNo="UL-"+LocalDate.now().format(DateTimeFormatter.BASIC_ISO_DATE)+"-"+UUID.randomUUID().toString().substring(0,6).toUpperCase();
        jdbc.update("INSERT INTO orders(order_no,buyer_id,farmer_id,status,payment_status,fulfilment,delivery_address,pickup_at,crop_subtotal,delivery_estimate,platform_fee,total) VALUES(?,?,?,'PENDING_CONFIRMATION','CREATED',?,CAST(? AS JSON),?,?,?,?,?)",
            orderNo,buyerId,lines.getFirst().farmerId(),fulfilment,addr,null,quote.get("cropSubtotal"),quote.get("deliveryEstimate"),quote.get("platformFee"),quote.get("total"));
        long id=jdbc.queryForObject("SELECT LAST_INSERT_ID()",Long.class);
        for(Line line:lines){BigDecimal lineTotal=line.price().multiply(line.quantity()).setScale(2,RoundingMode.HALF_UP);
            jdbc.update("INSERT INTO order_items(order_id,listing_id,title_snapshot,unit_snapshot,unit_price,quantity,line_total) VALUES(?,?,?,?,?,?,?)",id,line.listingId(),line.title(),line.unit(),line.price(),line.quantity(),lineTotal);}
        transition(id,buyerId,null,"PENDING_CONFIRMATION","Order placed");
        notifications.create(lines.getFirst().farmerId(),"ORDER","notification.order.placed",Map.of("orderId",id,"orderNo",orderNo));
        Map<String,Object> result=get(buyerId,id);result.put("quote",publicQuote(quote));return result;
    }

    private Map<String,Object> buildQuote(long buyerId,ApiModels.QuoteRequest request,Map<Long,BigDecimal> overrides,boolean lockListings){
        if(request.items()==null||request.items().isEmpty())throw ApiException.unprocessable("EMPTY_CART","Add at least one crop before requesting a quote.");
        Map<Long,BigDecimal> quantities=new java.util.TreeMap<>();for(var item:request.items())quantities.merge(item.listingId(),item.quantity(),BigDecimal::add);
        List<Line> lines=new ArrayList<>();Long farmer=null;BigDecimal subtotal=BigDecimal.ZERO,weightKg=BigDecimal.ZERO;
        for(var entry:quantities.entrySet()){
            Map<String,Object> row=listingForOrder(entry.getKey(),lockListings);long owner=((Number)row.get("farmer_id")).longValue();
            if(owner==buyerId)throw ApiException.unprocessable("OWN_LISTING","You cannot order your own crop listing.");
            if(farmer!=null&&farmer!=owner)throw ApiException.unprocessable("SINGLE_FARMER_CART","One order can contain items from one farmer only.");farmer=owner;
            BigDecimal quantity=entry.getValue(),stock=(BigDecimal)row.get("stock_qty"),min=(BigDecimal)row.get("min_order_qty");
            if(quantity.compareTo(min)<0)throw ApiException.unprocessable("MINIMUM_ORDER","The quantity is below the listing minimum order.");
            if(quantity.compareTo(stock)>0)throw ApiException.unprocessable("INSUFFICIENT_STOCK","The requested quantity is above available stock.");
            String unit=(String)row.get("unit");BigDecimal kg=unit.equals("QUINTAL")?quantity.multiply(BigDecimal.valueOf(100)):unit.equals("TON")?quantity.multiply(BigDecimal.valueOf(1000)):quantity;
            BigDecimal price=overrides.getOrDefault(entry.getKey(),(BigDecimal)row.get("price_per_unit"));
            for (var item : request.items()) {
                if (item.listingId().equals(entry.getKey()) && item.expectedPrice() != null
                        && price.compareTo(item.expectedPrice()) != 0)
                    throw ApiException.conflict("PRICE_CHANGED", "Review the new price before ordering.");
            }
            Line line=new Line(entry.getKey(),owner,(String)row.get("title"),unit,(String)row.get("district"),price,stock,min,quantity,kg);lines.add(line);
            subtotal=subtotal.add(price.multiply(quantity));weightKg=weightKg.add(kg);
        }
        subtotal=subtotal.setScale(2,RoundingMode.HALF_UP);String fulfilment=request.fulfilment();BigDecimal delivery=BigDecimal.ZERO;
        if (!"DELIVERY".equals(fulfilment)) throw ApiException.badRequest("Farmer delivery is required.");
        if (request.delivery()==null || request.delivery().address()==null
                || request.delivery().address().trim().length()<10 || request.delivery().address().length()>500
                || request.delivery().phone()==null || !request.delivery().phone().matches("[6-9][0-9]{9}"))
            throw ApiException.badRequest("Enter a complete delivery address and a valid 10-digit phone number.");
        BigDecimal fee=subtotal.multiply(feePercent).divide(BigDecimal.valueOf(100),2,RoundingMode.HALF_UP);
        BigDecimal total=subtotal.add(delivery).add(fee).setScale(2,RoundingMode.HALF_UP);
        Map<String,Object> result=new LinkedHashMap<>();result.put("currency","INR");result.put("fulfilment",fulfilment);result.put("farmerId",farmer);result.put("items",lines.stream().map(l->Map.of("listingId",l.listingId(),"title",l.title(),"quantity",l.quantity(),"unit",l.unit(),"unitPrice",l.price(),"lineTotal",l.price().multiply(l.quantity()).setScale(2,RoundingMode.HALF_UP))).toList());
        result.put("cropSubtotal",subtotal);result.put("deliveryEstimate",delivery);result.put("platformFee",fee);result.put("total",total);result.put("_lines",lines);return result;
    }

    private Map<String,Object> publicQuote(Map<String,Object> quote){Map<String,Object> copy=new LinkedHashMap<>(quote);copy.remove("_lines");return copy;}
    private Map<String,Object> listingForOrder(long id,boolean lock){
        String sql="SELECT l.id,l.farmer_id,l.title,l.price_per_unit,l.unit,l.stock_qty,l.min_order_qty,l.district,l.status,u.status AS farmer_status,fp.verification_status FROM listings l JOIN users u ON u.id=l.farmer_id LEFT JOIN farmer_profiles fp ON fp.user_id=l.farmer_id WHERE l.id=?"+(lock?" FOR UPDATE":"");
        List<Map<String,Object>> rows=jdbc.queryForList(sql,id);
        if(rows.isEmpty()||!"PUBLISHED".equals(rows.getFirst().get("status"))||!"ACTIVE".equals(rows.getFirst().get("farmer_status"))||!"VERIFIED".equals(rows.getFirst().get("verification_status")))throw ApiException.notFound();return rows.getFirst();
    }
    private Map<String,Object> orderAnyForUpdate(long id){List<Map<String,Object>> rows=jdbc.queryForList("SELECT * FROM orders WHERE id=? FOR UPDATE",id);if(rows.isEmpty())throw ApiException.notFound();return rows.getFirst();}
    private Map<String,Object> orderForFarmerForUpdate(long id,long farmer){List<Map<String,Object>> rows=jdbc.queryForList("SELECT * FROM orders WHERE id=? AND farmer_id=? FOR UPDATE",id,farmer);if(rows.isEmpty())throw ApiException.notFound();return rows.getFirst();}
    private Map<String,Object> orderForBuyerForUpdate(long id,long buyer){List<Map<String,Object>> rows=jdbc.queryForList("SELECT * FROM orders WHERE id=? AND buyer_id=? FOR UPDATE",id,buyer);if(rows.isEmpty())throw ApiException.notFound();return rows.getFirst();}
    private void failPendingPayments(long orderId){
        if (jdbc.queryForObject("SELECT COUNT(*) FROM payments WHERE order_id=? AND provider='razorpay' AND status='CREATED'", Integer.class, orderId) > 0)
            throw ApiException.conflict("PAYMENT_PENDING", "Check payment status before cancelling.");
        jdbc.update("UPDATE payments SET status='FAILED' WHERE order_id=? AND status='CREATED'",orderId);
        jdbc.update("UPDATE orders SET payment_status='FAILED' WHERE id=? AND payment_status='CREATED'",orderId);
    }
    private void restoreStock(long orderId){
        for(Map<String,Object> item:jdbc.queryForList("SELECT listing_id,quantity FROM order_items WHERE order_id=?",orderId)){
            long listingId=((Number)item.get("listing_id")).longValue();
            jdbc.update("UPDATE listings SET stock_qty=stock_qty+? WHERE id=?",item.get("quantity"),listingId);
            jdbc.update("UPDATE listings l SET l.status='PUBLISHED' WHERE l.id=? AND l.status='SOLD_OUT' AND EXISTS(SELECT 1 FROM farmer_profiles fp JOIN users u ON u.id=fp.user_id WHERE fp.user_id=l.farmer_id AND fp.verification_status='VERIFIED' AND u.status='ACTIVE')",listingId);
        }
    }
    private void transition(long id,long actor,String from,String to,String note){
        jdbc.update("UPDATE orders SET status=? WHERE id=?",to,id);
        jdbc.update("INSERT INTO order_status_history(order_id,from_status,to_status,changed_by,note) VALUES(?,?,?,?,?)",id,from,to,actor,note);
    }
    private void notifyOrder(long user,String status,long id){notifications.create(user,"ORDER","notification.order.status",Map.of("orderId",id,"status",status));}
    private String writeJson(Object obj){try{return json.writeValueAsString(obj);}catch(JsonProcessingException e){throw new ApiException(HttpStatus.BAD_REQUEST,"INVALID_DATA","The order address is invalid.");}}
}
