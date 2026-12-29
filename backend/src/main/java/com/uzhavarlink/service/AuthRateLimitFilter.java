package com.uzhavarlink.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.uzhavarlink.exception.ApiError;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class AuthRateLimitFilter extends OncePerRequestFilter {
    private record Window(long start, int count) {}
    private final ConcurrentHashMap<String,Window> windows = new ConcurrentHashMap<>();
    private final ObjectMapper mapper;
    public AuthRateLimitFilter(ObjectMapper mapper) { this.mapper = mapper; }

    @Override protected boolean shouldNotFilter(HttpServletRequest request) {
        String path=request.getRequestURI();
        return !"POST".equals(request.getMethod()) || !(path.equals("/api/auth/login") || path.equals("/api/auth/register"));
    }

    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        String key = request.getRemoteAddr()+":"+request.getRequestURI();
        long now=System.currentTimeMillis();
        Window w=windows.compute(key,(k,current)-> current==null || now-current.start()>=60_000 ? new Window(now,1) : new Window(current.start(),current.count()+1));
        if(w.count()>10) {
            response.setStatus(429); response.setContentType("application/json");
            mapper.writeValue(response.getOutputStream(),new ApiError(Instant.now(),429,"RATE_LIMITED","Please wait a moment before trying again.",List.of()));
            return;
        }
        chain.doFilter(request,response);
    }
}
