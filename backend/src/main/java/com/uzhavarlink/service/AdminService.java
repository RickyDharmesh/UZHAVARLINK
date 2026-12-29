package com.uzhavarlink.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.uzhavarlink.exception.ApiException;
import com.uzhavarlink.dto.ApiModels;
import com.uzhavarlink.service.NotificationService;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import com.uzhavarlink.repository.JdbcRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminService {
    private final JdbcRepository jdbc;private final ObjectMapper json;private final NotificationService notifications;
    public AdminService(JdbcRepository jdbc,ObjectMapper json,NotificationService notifications){this.jdbc=jdbc;this.json=json;this.notifications=notifications;}

    public Map<String,Object> dashboard(){
        Map<String,Object> out=new LinkedHashMap<>();
        out.put("pendingFarmers",count("SELECT COUNT(*) FROM farmer_profiles WHERE verification_status='PENDING'"));
        out.put("publishedListings",count("SELECT COUNT(*) FROM listings WHERE status='PUBLISHED'"));
        out.put("openDisputes",count("SELECT COUNT(*) FROM disputes WHERE status='OPEN'"));
        out.put("suspendedUsers",count("SELECT COUNT(*) FROM users WHERE status='SUSPENDED'"));return out;
    }

    public Map<String,Object> farmers(String status,int page,int size){
        int p=Math.max(0,page),s=Math.min(50,Math.max(1,size));String st=status==null?"PENDING":status.toUpperCase();
        if(!List.of("PENDING","VERIFIED","REJECTED").contains(st))throw ApiException.badRequest("Choose a supported verification status.");
        String where="WHERE fp.verification_status=?";Long total=jdbc.queryForObject("SELECT COUNT(*) FROM farmer_profiles fp JOIN users u ON u.id=fp.user_id "+where,Long.class,st);
        List<Map<String,Object>> items=jdbc.queryForList("SELECT u.id,u.email,u.full_name AS fullName,u.phone,fp.village,fp.district,fp.state,fp.farm_size_acres AS farmSizeAcres,fp.bio,fp.verification_status AS verificationStatus,fp.verified_at AS verifiedAt,fp.verified_by AS verifiedBy FROM farmer_profiles fp JOIN users u ON u.id=fp.user_id "+where+" ORDER BY fp.created_at DESC LIMIT ? OFFSET ?",st,s,p*s);
        return Map.of("items",items,"page",p,"size",s,"totalItems",total==null?0:total);
    }

    @Transactional public Map<String,Object> verify(long actor,long farmerId,ApiModels.VerificationWrite body){return verification(actor,farmerId,"VERIFIED",body.note());}
    @Transactional public Map<String,Object> reject(long actor,long farmerId,ApiModels.VerificationWrite body){return verification(actor,farmerId,"REJECTED",body.note());}
    private Map<String,Object> verification(long actor,long farmerId,String state,String note){
        if("VERIFIED".equals(state)){
            List<Map<String,Object>> profiles=jdbc.queryForList("SELECT village,district,farm_size_acres AS farmSizeAcres,bio FROM farmer_profiles WHERE user_id=?",farmerId);
            if(profiles.isEmpty())throw ApiException.notFound();Map<String,Object> profile=profiles.getFirst();
            if(blank(profile.get("village"))||blank(profile.get("district"))||profile.get("farmSizeAcres")==null||blank(profile.get("bio")))
                throw ApiException.unprocessable("FARMER_PROFILE_INCOMPLETE","Village, district, farm size and a short farm bio are required before verification.");
        }
        int changed=jdbc.update("UPDATE farmer_profiles SET verification_status=?,verified_by=?,verified_at=CURRENT_TIMESTAMP WHERE user_id=?",state,actor,farmerId);
        if(changed==0)throw ApiException.notFound();
        if("REJECTED".equals(state))jdbc.update("UPDATE listings SET status='UNPUBLISHED' WHERE farmer_id=? AND status IN ('PUBLISHED','SOLD_OUT')",farmerId);
        audit(actor,"FARMER_"+state,"farmer",farmerId,Map.of("note",note==null?"":note));
        notifications.create(farmerId,"VERIFICATION","notification.verification.result",Map.of("status",state));return farmer(farmerId);
    }

    public Map<String,Object> users(String q,int page,int size){
        int p=Math.max(0,page),s=Math.min(50,Math.max(1,size));String where=" WHERE 1=1 ";java.util.ArrayList<Object> args=new java.util.ArrayList<>();
        if(q!=null&&!q.isBlank()){where+="AND (LOWER(email) LIKE ? OR LOWER(full_name) LIKE ?) ";String term="%"+q.toLowerCase()+"%";args.add(term);args.add(term);}
        Long total=jdbc.queryForObject("SELECT COUNT(*) FROM users"+where,args.toArray(),Long.class);args.add(s);args.add(p*s);
        return Map.of("items",jdbc.queryForList("SELECT id,email,full_name AS fullName,phone,role,status,language,created_at AS createdAt FROM users"+where+"ORDER BY created_at DESC LIMIT ? OFFSET ?",args.toArray()),"page",p,"size",s,"totalItems",total==null?0:total);
    }

    public Map<String,Object> orders(int page,int size){
        int p=Math.max(0,page),s=Math.min(50,Math.max(1,size));Long total=jdbc.queryForObject("SELECT COUNT(*) FROM orders",Long.class);
        List<Map<String,Object>> items=jdbc.queryForList("SELECT o.id,o.order_no AS orderNo,o.buyer_id AS buyerId,b.full_name AS buyerName,o.farmer_id AS farmerId,f.full_name AS farmerName,o.status,o.payment_status AS paymentStatus,o.fulfilment,o.total,o.created_at AS createdAt FROM orders o JOIN users b ON b.id=o.buyer_id JOIN users f ON f.id=o.farmer_id ORDER BY o.created_at DESC LIMIT ? OFFSET ?",s,p*s);
        return Map.of("items",items,"page",p,"size",s,"totalItems",total==null?0:total);
    }

    @Transactional public Map<String,Object> suspend(long actor,long userId){
        int changed=jdbc.update("UPDATE users SET status='SUSPENDED' WHERE id=? AND role<>'ADMIN'",userId);
        if(changed==0)throw ApiException.notFound();
        jdbc.update("UPDATE listings SET status='HIDDEN' WHERE farmer_id=? AND status='PUBLISHED'",userId);
        audit(actor,"USER_SUSPENDED","user",userId,Map.of());return Map.of("id",userId,"status","SUSPENDED");
    }

    public Map<String,Object> listings(String status,int page,int size){
        int p=Math.max(0,page),s=Math.min(50,Math.max(1,size));String where="";Object[] args={};
        if(status!=null&&!status.isBlank()){where=" WHERE l.status=?";args=new Object[]{status.toUpperCase()};}
        Long total=jdbc.queryForObject("SELECT COUNT(*) FROM listings l"+where,args,Long.class);
        List<Map<String,Object>> items=jdbc.queryForList("SELECT l.id,l.title,l.variety,l.price_per_unit AS pricePerUnit,l.unit,l.stock_qty AS stockQty,l.district,l.status,l.demo_data AS demoData,l.farmer_id AS farmerId,u.full_name AS farmerName,c.name_en AS categoryName FROM listings l JOIN users u ON u.id=l.farmer_id JOIN categories c ON c.id=l.category_id"+where+" ORDER BY l.updated_at DESC LIMIT ? OFFSET ?",append(args,s,p*s));
        return Map.of("items",items,"page",p,"size",s,"totalItems",total==null?0:total);
    }

    @Transactional public Map<String,Object> hideListing(long actor,long id){
        int changed=jdbc.update("UPDATE listings SET status='HIDDEN' WHERE id=? AND status<>'HIDDEN'",id);
        if(changed==0)throw ApiException.notFound();audit(actor,"LISTING_HIDDEN","listing",id,Map.of());return Map.of("id",id,"status","HIDDEN");
    }

    public List<Map<String,Object>> deliveryRates(){return jdbc.queryForList("SELECT id,district_from AS districtFrom,district_to AS districtTo,zone,rate_per_kg AS ratePerKg,base_fee AS baseFee FROM delivery_rates ORDER BY id");}

    @Transactional public Map<String,Object> saveDeliveryRate(long actor,ApiModels.DeliveryRateWrite input){
        Long id=input.id();
        if(id==null){jdbc.update("INSERT INTO delivery_rates(district_from,district_to,zone,rate_per_kg,base_fee) VALUES(?,?,?,?,?)",input.districtFrom(),input.districtTo(),input.zone(),input.ratePerKg(),input.baseFee());id=jdbc.queryForObject("SELECT LAST_INSERT_ID()",Long.class);}
        else if(jdbc.update("UPDATE delivery_rates SET district_from=?,district_to=?,zone=?,rate_per_kg=?,base_fee=? WHERE id=?",input.districtFrom(),input.districtTo(),input.zone(),input.ratePerKg(),input.baseFee(),id)==0)throw ApiException.notFound();
        audit(actor,"DELIVERY_RATE_SAVED","delivery_rate",id,Map.of());long savedId=id;return deliveryRates().stream().filter(r->((Number)r.get("id")).longValue()==savedId).findFirst().orElseThrow(ApiException::notFound);
    }

    public Map<String,Object> disputes(int page,int size){int p=Math.max(0,page),s=Math.min(50,Math.max(1,size));Long total=jdbc.queryForObject("SELECT COUNT(*) FROM disputes",Long.class);
        List<Map<String,Object>> items=jdbc.queryForList("SELECT d.id,d.order_id AS orderId,d.raised_by AS raisedBy,d.reason,d.status,d.resolution,d.created_at AS createdAt,o.order_no AS orderNo,o.buyer_id AS buyerId,o.farmer_id AS farmerId FROM disputes d JOIN orders o ON o.id=d.order_id ORDER BY d.created_at DESC LIMIT ? OFFSET ?",s,p*s);
        return Map.of("items",items,"page",p,"size",s,"totalItems",total==null?0:total);}
    @Transactional public Map<String,Object> resolve(long actor,long id,ApiModels.ResolveDispute body){
        int changed=jdbc.update("UPDATE disputes SET status='RESOLVED',resolution=? WHERE id=? AND status='OPEN'",body.resolution(),id);
        if(changed==0)throw ApiException.notFound();Map<String,Object> d=jdbc.queryForMap("SELECT d.id,d.order_id AS orderId,d.raised_by AS raisedBy,o.farmer_id AS farmerId,d.reason,d.status,d.resolution,d.created_at AS createdAt FROM disputes d JOIN orders o ON o.id=d.order_id WHERE d.id=?",id);
        audit(actor,"DISPUTE_RESOLVED","dispute",id,Map.of("resolution",body.resolution()));long raisedBy=((Number)d.get("raisedBy")).longValue();long farmer=((Number)d.get("farmerId")).longValue();notifications.create(raisedBy,"DISPUTE","notification.dispute.resolved",Map.of("disputeId",id));if(farmer!=raisedBy)notifications.create(farmer,"DISPUTE","notification.dispute.resolved",Map.of("disputeId",id));return d;
    }

    public Map<String,Object> auditLog(int page,int size){int p=Math.max(0,page),s=Math.min(50,Math.max(1,size));Long total=jdbc.queryForObject("SELECT COUNT(*) FROM audit_log",Long.class);
        return Map.of("items",jdbc.queryForList("SELECT a.id,a.actor_id AS actorId,u.full_name AS actorName,a.action,a.target_type AS targetType,a.target_id AS targetId,a.details,a.created_at AS createdAt FROM audit_log a JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT ? OFFSET ?",s,p*s),"page",p,"size",s,"totalItems",total==null?0:total);}

    @Transactional public Map<String,Object> addCategory(long actor,Map<String,Object> body){
        String nameEn=String.valueOf(body.getOrDefault("nameEn","")),nameTa=String.valueOf(body.getOrDefault("nameTa","")),slug=String.valueOf(body.getOrDefault("slug",""));
        if(nameEn.isBlank()||nameTa.isBlank()||slug.isBlank())throw ApiException.badRequest("English name, Tamil name, and slug are required.");
        Object parent=body.get("parentId");jdbc.update("INSERT INTO categories(name_en,name_ta,slug,parent_id) VALUES(?,?,?,?)",nameEn,nameTa,slug,parent);
        Long id=jdbc.queryForObject("SELECT LAST_INSERT_ID()",Long.class);audit(actor,"CATEGORY_CREATED","category",id,Map.of("slug",slug));return Map.of("id",id,"nameEn",nameEn,"nameTa",nameTa,"slug",slug);
    }

    private Map<String,Object> farmer(long id){List<Map<String,Object>> rows=jdbc.queryForList("SELECT u.id,u.email,u.full_name AS fullName,fp.village,fp.district,fp.state,fp.farm_size_acres AS farmSizeAcres,fp.bio,fp.verification_status AS verificationStatus,fp.verified_by AS verifiedBy,fp.verified_at AS verifiedAt FROM users u JOIN farmer_profiles fp ON fp.user_id=u.id WHERE u.id=?",id);if(rows.isEmpty())throw ApiException.notFound();return rows.getFirst();}
    private boolean blank(Object value){return value==null||value.toString().isBlank();}
    private long count(String sql){Long n=jdbc.queryForObject(sql,Long.class);return n==null?0:n;}
    private Object[] append(Object[] original,Object...tail){Object[] out=java.util.Arrays.copyOf(original,original.length+tail.length);System.arraycopy(tail,0,out,original.length,tail.length);return out;}
    private void audit(long actor,String action,String target,long targetId,Map<String,Object> details){try{jdbc.update("INSERT INTO audit_log(actor_id,action,target_type,target_id,details) VALUES(?,?,?,?,CAST(? AS JSON))",actor,action,target,targetId,json.writeValueAsString(details));}catch(JsonProcessingException e){throw new IllegalStateException("Audit entry could not be recorded.",e);}}
}
