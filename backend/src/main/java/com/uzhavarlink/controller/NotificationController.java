package com.uzhavarlink.controller;

import com.uzhavarlink.service.NotificationService;
import com.uzhavarlink.service.UserContext;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController @RequestMapping("/api/notifications") @PreAuthorize("isAuthenticated()")
public class NotificationController {
    private final NotificationService notifications;
    public NotificationController(NotificationService notifications){this.notifications=notifications;}
    @GetMapping public Map<String,Object> list(@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return notifications.list(UserContext.id(),page,size);}
    @PostMapping("/{id}/read") public Map<String,Object> read(@PathVariable long id){return notifications.markRead(UserContext.id(),id);}
}
