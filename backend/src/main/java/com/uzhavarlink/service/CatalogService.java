package com.uzhavarlink.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.uzhavarlink.exception.ApiException;
import com.uzhavarlink.dto.ApiModels;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import com.uzhavarlink.repository.JdbcRepository;
import com.uzhavarlink.repository.ListingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
public class CatalogService {
    private final JdbcRepository jdbc;
    private final ListingRepository listings;
    private final ObjectMapper json;
    private final Path uploadRoot;

    public CatalogService(JdbcRepository jdbc, ListingRepository listings, ObjectMapper json, @Value("${uzhavarlink.upload-dir:./uploads}") String uploadDir) {
        this.jdbc=jdbc; this.listings=listings; this.json=json; this.uploadRoot=Path.of(uploadDir).toAbsolutePath().normalize();
    }

    public List<Map<String,Object>> categories() {
        return jdbc.queryForList("SELECT id,name_en AS nameEn,name_ta AS nameTa,slug,parent_id AS parentId FROM categories ORDER BY id");
    }

    public Map<String,Object> search(String q, String category, String district, BigDecimal minPrice, BigDecimal maxPrice,
                                     String sort, int page, int size) {
        int safePage=Math.max(0,page), safeSize=Math.min(50,Math.max(1,size));
        StringBuilder where=new StringBuilder(" WHERE l.status='PUBLISHED' AND l.stock_qty>0 AND u.status='ACTIVE' AND fp.verification_status='VERIFIED' ");
        List<Object> args=new ArrayList<>();
        if(q!=null&&!q.isBlank()){where.append("AND (LOWER(l.title) LIKE ? OR LOWER(COALESCE(l.variety,'')) LIKE ? OR LOWER(l.district) LIKE ? OR LOWER(COALESCE(fp.village,'')) LIKE ? OR JSON_UNQUOTE(JSON_EXTRACT(l.attributes,'$.pin')) LIKE ?) ");String term="%"+q.toLowerCase()+"%";for(int i=0;i<5;i++)args.add(term);}
        if(category!=null&&!category.isBlank()){where.append("AND c.slug=? ");args.add(category);}
        if(district!=null&&!district.isBlank()){where.append("AND LOWER(l.district)=LOWER(?) ");args.add(district);}
        if(minPrice!=null){where.append("AND l.price_per_unit>=? ");args.add(minPrice);}
        if(maxPrice!=null){where.append("AND l.price_per_unit<=? ");args.add(maxPrice);}
        String order="newest".equalsIgnoreCase(sort)?"l.created_at DESC":"price".equalsIgnoreCase(sort)?"l.price_per_unit ASC,l.created_at DESC":"l.created_at DESC";
        Long total=jdbc.queryForObject("SELECT COUNT(*) FROM listings l JOIN categories c ON c.id=l.category_id JOIN users u ON u.id=l.farmer_id JOIN farmer_profiles fp ON fp.user_id=l.farmer_id"+where,args.toArray(),Long.class);
        args.add(safeSize);args.add(safePage*safeSize);
        List<Map<String,Object>> items=jdbc.queryForList(baseListingSql()+where+" ORDER BY "+order+" LIMIT ? OFFSET ?",args.toArray()).stream().map(this::mapListing).toList();
        return page(items,safePage,safeSize,total==null?0:total);
    }

    public Map<String,Object> get(long id) {
        List<Map<String,Object>> rows=jdbc.queryForList(baseListingSql()+" WHERE l.id=? AND l.status='PUBLISHED' AND l.stock_qty>0 AND u.status='ACTIVE' AND fp.verification_status='VERIFIED'",id);
        if(rows.isEmpty())throw ApiException.notFound();
        Map<String,Object> listing=mapListing(rows.getFirst());
        listing.put("images",jdbc.queryForList("SELECT url,sort_order AS sortOrder FROM listing_images WHERE listing_id=? ORDER BY sort_order",id));
        return listing;
    }

    public Map<String,Object> mine(long farmerId,int page,int size) {
        int p=Math.max(0,page),s=Math.min(50,Math.max(1,size));
        Long total=jdbc.queryForObject("SELECT COUNT(*) FROM listings WHERE farmer_id=?",Long.class,farmerId);
        List<Map<String,Object>> items=jdbc.queryForList(baseListingSql()+" WHERE l.farmer_id=? ORDER BY l.updated_at DESC LIMIT ? OFFSET ?",farmerId,s,p*s).stream().map(this::mapListing).toList();
        return page(items,p,s,total==null?0:total);
    }

    @Transactional
    public Map<String,Object> create(long farmerId,ApiModels.ListingWrite input) {
        validateCropCategory(input);
        String attrs=writeJson(input.attributes());
        jdbc.update("INSERT INTO listings(farmer_id,category_id,dry_crop_code,title,variety,description,price_per_unit,unit,stock_qty,min_order_qty,district,status,attributes) VALUES(?,?,?,?,?,?,?,?,?,?,?,'DRAFT',CAST(? AS JSON))",
            farmerId,input.categoryId(),input.dryCropCode(),input.title().trim(),input.variety(),input.description(),input.pricePerUnit(),input.unit(),input.stockQty(),input.minOrderQty(),input.district().trim(),attrs);
        long id=jdbc.queryForObject("SELECT LAST_INSERT_ID()",Long.class);
        return listingForOwner(id,farmerId);
    }

    @Transactional
    public Map<String,Object> update(long farmerId,long id,ApiModels.ListingWrite input) {
        validateCropCategory(input);
        requireOwner(id,farmerId);
        jdbc.update("UPDATE listings SET category_id=?,dry_crop_code=?,title=?,variety=?,description=?,price_per_unit=?,unit=?,stock_qty=?,min_order_qty=?,district=?,attributes=CAST(? AS JSON),status=CASE WHEN ?=0 AND status='PUBLISHED' THEN 'SOLD_OUT' WHEN ?>0 AND status='SOLD_OUT' AND EXISTS(SELECT 1 FROM farmer_profiles WHERE user_id=? AND verification_status='VERIFIED') THEN 'PUBLISHED' ELSE status END WHERE id=? AND farmer_id=?",
            input.categoryId(),input.dryCropCode(),input.title().trim(),input.variety(),input.description(),input.pricePerUnit(),input.unit(),input.stockQty(),input.minOrderQty(),input.district().trim(),writeJson(input.attributes()),input.stockQty(),input.stockQty(),farmerId,id,farmerId);
        return listingForOwner(id,farmerId);
    }

    @Transactional
    public Map<String,Object> publish(long farmerId,long id) {
        requireOwner(id,farmerId);
        Map<String,Object> current=listingForOwner(id,farmerId);
        if("HIDDEN".equals(current.get("status")))throw ApiException.conflict("LISTING_HIDDEN","An admin has hidden this listing. Contact the admin before publishing it again.");
        String status=jdbc.queryForObject("SELECT verification_status FROM farmer_profiles WHERE user_id=?",String.class,farmerId);
        if(!"VERIFIED".equals(status))throw ApiException.unprocessable("FARMER_NOT_VERIFIED","An admin must verify your farmer profile before you can publish.");
        if(((BigDecimal)current.get("stockQty")).signum()<=0)throw ApiException.unprocessable("LISTING_EMPTY","Add available stock before publishing this listing.");
        jdbc.update("UPDATE listings SET status='PUBLISHED' WHERE id=? AND farmer_id=? AND status IN ('DRAFT','UNPUBLISHED','SOLD_OUT') AND stock_qty>0",id,farmerId);
        return listingForOwner(id,farmerId);
    }

    @Transactional
    public Map<String,Object> unpublish(long farmerId,long id) {
        requireOwner(id,farmerId);jdbc.update("UPDATE listings SET status='UNPUBLISHED' WHERE id=? AND farmer_id=? AND status<>'HIDDEN'",id,farmerId);return listingForOwner(id,farmerId);
    }

    @Transactional
    public Map<String,Object> softDelete(long farmerId,long id) {
        requireOwner(id,farmerId);jdbc.update("UPDATE listings SET status='UNPUBLISHED' WHERE id=? AND farmer_id=? AND status<>'HIDDEN'",id,farmerId);return Map.of("id",id,"status",listingForOwner(id,farmerId).get("status"));
    }

    @Transactional
    public Map<String,Object> addImage(long farmerId,long listingId,MultipartFile file) {
        requireOwner(listingId,farmerId);
        if(file==null||file.isEmpty()||file.getSize()>2*1024*1024)throw ApiException.unprocessable("INVALID_IMAGE","Choose a JPEG or PNG image up to 2 MB.");
        try {
            int count=jdbc.queryForObject("SELECT COUNT(*) FROM listing_images WHERE listing_id=?",Integer.class,listingId);
            if(count>=5)throw ApiException.unprocessable("IMAGE_LIMIT","A listing can have up to five photos.");
            BufferedImage source=readImage(file);
            String type=file.getContentType();String format="image/png".equalsIgnoreCase(type)?"png":"image/jpeg".equalsIgnoreCase(type)?"jpg":null;
            if(format==null)throw ApiException.unprocessable("INVALID_IMAGE","Choose a JPEG or PNG image.");
            int width=Math.min(source.getWidth(),1200);int height=Math.max(1,(int)Math.round(source.getHeight()*(width/(double)source.getWidth())));
            int imageType="png".equals(format)?BufferedImage.TYPE_INT_ARGB:BufferedImage.TYPE_INT_RGB;
            BufferedImage resized=new BufferedImage(width,height,imageType);var graphics=resized.createGraphics();
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION,RenderingHints.VALUE_INTERPOLATION_BICUBIC);graphics.drawImage(source,0,0,width,height,null);graphics.dispose();
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();ImageIO.write(resized,format,bytes);
            String name=UUID.randomUUID()+"."+format;Path folder=uploadRoot.resolve("listings").normalize();Files.createDirectories(folder);
            Path destination=folder.resolve(name).normalize();if(!destination.startsWith(folder))throw ApiException.badRequest("Invalid image path.");Files.write(destination,bytes.toByteArray());
            String url="/uploads/listings/"+name;
            int order=jdbc.queryForObject("SELECT COUNT(*) FROM listing_images WHERE listing_id=?",Integer.class,listingId);
            jdbc.update("INSERT INTO listing_images(listing_id,url,sort_order) VALUES(?,?,?)",listingId,url,order);
            return Map.of("url",url,"sortOrder",order);
        } catch(IOException e){throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR,"IMAGE_STORE_FAILED","The image could not be saved.");}
    }

    public Path uploadRoot(){return uploadRoot;}

    private BufferedImage readImage(MultipartFile file)throws IOException{
        try(ImageInputStream input=ImageIO.createImageInputStream(file.getInputStream())){
            if(input==null)throw ApiException.unprocessable("INVALID_IMAGE","The selected file is not a supported image.");
            Iterator<ImageReader> readers=ImageIO.getImageReaders(input);
            if(!readers.hasNext())throw ApiException.unprocessable("INVALID_IMAGE","Choose a JPEG or PNG image.");
            ImageReader reader=readers.next();
            try{
                reader.setInput(input,true,true);
                int width=reader.getWidth(0),height=reader.getHeight(0);
                if(width<1||height<1||(long)width*height>12_000_000L)throw ApiException.unprocessable("INVALID_IMAGE","The image dimensions are too large.");
                String format=reader.getFormatName().toLowerCase(java.util.Locale.ROOT);
                if(!List.of("jpeg","jpg","png").contains(format))throw ApiException.unprocessable("INVALID_IMAGE","Choose a JPEG or PNG image.");
                return reader.read(0);
            }finally{reader.dispose();}
        }
    }

    public Map<String,Object> listingForOwner(long id,long farmerId) {
        List<Map<String,Object>> rows=jdbc.queryForList(baseListingSql()+" WHERE l.id=? AND l.farmer_id=?",id,farmerId);
        if(rows.isEmpty())throw ApiException.notFound();return mapListing(rows.getFirst());
    }
    public void requireOwner(long id,long farmerId) {
        if(!listings.existsByIdAndFarmerId(id,farmerId))throw ApiException.notFound();
    }

    private void validateCropCategory(ApiModels.ListingWrite input) {
        if(input.attributes()==null || !(input.attributes().get("pin") instanceof String pin)
                || !pin.matches("[1-9][0-9]{5}") || !(input.attributes().get("grade") instanceof String grade)
                || grade.isBlank() || grade.length()>100)
            throw ApiException.badRequest("Enter a valid farm PIN code and cleaning or grade.");
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM dry_crops WHERE code=? AND category_id=?",
            Integer.class, input.dryCropCode(), input.categoryId());
        if (count == null || count != 1) throw ApiException.badRequest("Crop and category do not match.");
    }

    private String baseListingSql(){return "SELECT l.id,l.farmer_id AS farmerId,l.category_id AS categoryId,l.dry_crop_code AS dryCropCode,l.title,l.variety,l.description,l.price_per_unit AS pricePerUnit,l.unit,l.stock_qty AS stockQty,l.min_order_qty AS minOrderQty,l.district,l.status,l.attributes,l.demo_data AS demoData,l.created_at AS createdAt,l.updated_at AS updatedAt,c.name_en AS categoryNameEn,c.name_ta AS categoryNameTa,c.slug AS categorySlug,u.full_name AS farmerName,u.phone AS farmerPhone,fp.verification_status AS farmerVerificationStatus,fp.village AS farmerVillage,fp.district AS farmerDistrict,fp.bio AS farmerBio FROM listings l JOIN categories c ON c.id=l.category_id JOIN users u ON u.id=l.farmer_id LEFT JOIN farmer_profiles fp ON fp.user_id=l.farmer_id";}
    private Map<String,Object> mapListing(Map<String,Object> row){
        Map<String,Object> listing=new LinkedHashMap<>(row);
        Object attributes=listing.get("attributes");
        if(attributes instanceof String raw){
            try{listing.put("attributes",json.readValue(raw,Map.class));}
            catch(JsonProcessingException e){throw new IllegalStateException("Stored listing attributes are invalid JSON.",e);}
        }
        return listing;
    }
    private Map<String,Object> page(List<Map<String,Object>> rows,int p,int s,long total){return Map.of("items",rows,"page",p,"size",s,"totalItems",total);}
    private String writeJson(Map<String,Object> value){try{return json.writeValueAsString(value==null?Map.of():value);}catch(JsonProcessingException e){throw ApiException.badRequest("Invalid crop attributes.");}}
}
