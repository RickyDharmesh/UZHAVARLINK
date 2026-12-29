package com.uzhavarlink.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.uzhavarlink.exception.ApiException;
import java.util.List;
import java.util.Map;
import com.uzhavarlink.repository.JdbcRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class NotificationService {
    private final JdbcRepository jdbc; private final ObjectMapper json;
    public NotificationService(JdbcRepository jdbc,ObjectMapper json){this.jdbc=jdbc;this.json=json;}
    public void create(long userId,String type,String key,Map<String,Object> params){
        try{jdbc.update("INSERT INTO notifications(user_id,type,message_key,params) VALUES(?,?,?,CAST(? AS JSON))",userId,type,key,json.writeValueAsString(params==null?Map.of():params));}
        catch(Exception e){throw new IllegalStateException("Notification could not be saved.",e);}
    }
    public Map<String,Object> list(long userId,int page,int size){
        int p=Math.max(0,page),s=Math.min(50,Math.max(1,size));
        Long total=jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE user_id=?",Long.class,userId);
        List<Map<String,Object>> items=jdbc.queryForList("SELECT id,type,message_key AS messageKey,params,read_at AS readAt,created_at AS createdAt FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT ? OFFSET ?",userId,s,p*s).stream().map(this::mapNotification).toList();
        Integer unread=jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE user_id=? AND read_at IS NULL",Integer.class,userId);
        return Map.of("items",items,"page",p,"size",s,"totalItems",total==null?0:total,"unreadCount",unread==null?0:unread);
    }
    @Transactional public Map<String,Object> markRead(long userId,long id){
        int changed=jdbc.update("UPDATE notifications SET read_at=COALESCE(read_at,CURRENT_TIMESTAMP) WHERE id=? AND user_id=?",id,userId);
        if(changed==0)throw ApiException.notFound();return Map.of("id",id,"read",true);
    }
    private Map<String,Object> mapNotification(Map<String,Object> row){
        Map<String,Object> item=new java.util.LinkedHashMap<>(row);
        Object params=item.get("params");
        if(params instanceof String raw){
            try{item.put("params",json.readValue(raw,Map.class));}
            catch(com.fasterxml.jackson.core.JsonProcessingException e){item.put("params",Map.of());}
        }
        return item;
    }
}
