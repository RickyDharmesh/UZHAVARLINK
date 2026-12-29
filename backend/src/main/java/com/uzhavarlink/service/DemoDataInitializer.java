package com.uzhavarlink.service;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;

@Component
@Profile("dev")
public class DemoDataInitializer implements ApplicationRunner {
    private record DemoUser(long id,String email) {}
    private final JdbcTemplate jdbc;private final PasswordEncoder passwords;
    public DemoDataInitializer(JdbcTemplate jdbc,PasswordEncoder passwords){this.jdbc=jdbc;this.passwords=passwords;}

    @Override public void run(ApplicationArguments args){
        DemoUser farmer=ensureUser("farmer@uzhavarlink.test","K. Selvi","FARMER");
        DemoUser pending=ensureUser("pending@demo.uzhavarlink.local","Pending Farmer","FARMER");
        DemoUser customer=ensureUser("customer@uzhavarlink.test","Arun","CONSUMER");
        jdbc.update("UPDATE users SET password_hash=? WHERE id IN (?,?)",passwords.encode("ricky"),farmer.id(),customer.id());
        ensureUser("buyer@demo.uzhavarlink.local","Demo Consumer","CONSUMER");
        DemoUser business=ensureUser("business@demo.uzhavarlink.local","Demo Business Buyer","BUSINESS");
        ensureUser("admin@demo.uzhavarlink.local","Demo Admin","ADMIN");
        jdbc.update("INSERT INTO farmer_profiles(user_id,village,district,state,farm_size_acres,verification_status,bio) VALUES(?,?,'Erode','Tamil Nadu',3.50,'VERIFIED',?) ON DUPLICATE KEY UPDATE verification_status='VERIFIED'",
            farmer.id(),"Demo village","Demo profile only; this account is not a real farmer.");
        jdbc.update("INSERT INTO farmer_profiles(user_id,village,district,state,farm_size_acres,verification_status,bio) VALUES(?,?,'Thanjavur','Tamil Nadu',2.00,'PENDING',?) ON DUPLICATE KEY UPDATE verification_status='PENDING'",
            pending.id(),"Demo village","Demo profile awaiting a simulated admin review.");
        jdbc.update("INSERT INTO business_profiles(user_id,company_name,buyer_type) VALUES(?,?, 'RETAILER') ON DUPLICATE KEY UPDATE company_name=VALUES(company_name)",business.id(),"Demo Market Store");
        if(jdbc.queryForObject("SELECT COUNT(*) FROM delivery_rates",Integer.class)==0)
            jdbc.update("INSERT INTO delivery_rates(zone,rate_per_kg,base_fee) VALUES('Tamil Nadu',0.90,45.00)");
        jdbc.update("UPDATE listings SET farmer_id=? WHERE demo_data=TRUE AND farmer_id<>?",farmer.id(),farmer.id());
        jdbc.update("UPDATE listings l JOIN categories c ON c.id=l.category_id SET l.dry_crop_code=CASE WHEN c.slug='paddy' THEN 'paddy' WHEN c.slug='millets' THEN 'millet' WHEN c.slug='oilseeds' THEN 'peanut' WHEN c.slug='wheat' THEN 'wheat' WHEN c.slug='fibre' THEN 'cotton' WHEN c.slug='pulses' AND LOWER(l.title) LIKE '%chickpea%' THEN 'chickpea' ELSE l.dry_crop_code END WHERE l.demo_data=TRUE AND l.dry_crop_code IS NULL");
        if(jdbc.queryForObject("SELECT COUNT(*) FROM listings WHERE demo_data=TRUE",Integer.class)>0)return;
        List<Object[]> lots=List.of(
            new Object[]{"paddy","paddy","Dried Ponni paddy","Ponni","KG","Erode",35.00,180.000,5.000,"{\"moisturePercent\":12,\"grade\":\"A\"}"},
            new Object[]{"millets","millet","Pearl millet","Kambu","KG","Erode",42.00,210.000,5.000,"{\"moisturePercent\":10}"},
            new Object[]{"oilseeds","peanut","Dried groundnuts","TMV 7","KG","Erode",78.00,240.000,10.000,"{\"variety\":\"TMV 7\"}"},
            new Object[]{"wheat","wheat","Wheat grain","Whole wheat","KG","Erode",38.00,160.000,5.000,"{\"grade\":\"A\"}"},
            new Object[]{"fibre","cotton","Cotton fibre","Surat cotton","KG","Erode",68.00,350.000,25.000,"{\"fibreLengthMm\":28}"},
            new Object[]{"pulses","chickpea","Dried chickpeas","Whole","KG","Erode",96.00,160.000,5.000,"{\"grade\":\"Whole\"}"}
        );
        for(int i=0;i<lots.size();i++){
            Object[] lot=lots.get(i);Long category=jdbc.queryForObject("SELECT id FROM categories WHERE slug=?",Long.class,lot[0]);
            long owner=farmer.id();String status="PUBLISHED";
            jdbc.update("INSERT INTO listings(farmer_id,category_id,dry_crop_code,title,variety,description,price_per_unit,unit,stock_qty,min_order_qty,district,status,attributes,demo_data) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,CAST(? AS JSON),TRUE)",
                owner,category,lot[1],lot[2],lot[3],"Sample crop lot for demonstration only. Price and availability are fictional.",new BigDecimal(lot[6].toString()),lot[4],new BigDecimal(lot[7].toString()),new BigDecimal(lot[8].toString()),lot[5],status,lot[9]);
        }
        Long paddy=jdbc.queryForObject("SELECT id FROM categories WHERE slug='paddy'",Long.class);
        jdbc.update("INSERT INTO listings(farmer_id,category_id,title,variety,description,price_per_unit,unit,stock_qty,min_order_qty,district,status,attributes,demo_data) VALUES(?,?,?,'Demo lot','Pending farmer demo draft; not visible in the marketplace.',1600,'QUINTAL',5,1,'Thanjavur','DRAFT',CAST('{}' AS JSON),TRUE)",pending.id(),paddy,"Pending farmer paddy draft");
    }

    private DemoUser ensureUser(String email,String name,String role){
        List<Map<String,Object>> existing=jdbc.queryForList("SELECT id FROM users WHERE email=?",email);
        if(!existing.isEmpty())return new DemoUser(((Number)existing.getFirst().get("id")).longValue(),email);
        jdbc.update("INSERT INTO users(email,password_hash,full_name,role,language) VALUES(?,?,?,?, 'en')",email,passwords.encode("DemoPass123!"),name,role);
        return new DemoUser(jdbc.queryForObject("SELECT id FROM users WHERE email=?",Long.class,email),email);
    }
}
