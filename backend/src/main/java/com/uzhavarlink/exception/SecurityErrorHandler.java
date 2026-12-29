package com.uzhavarlink.exception;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;

@Component
public class SecurityErrorHandler implements AuthenticationEntryPoint, AccessDeniedHandler {
    private final ObjectMapper mapper;
    public SecurityErrorHandler(ObjectMapper mapper) { this.mapper=mapper; }

    @Override public void commence(HttpServletRequest request,HttpServletResponse response,AuthenticationException exception)throws IOException {
        write(response,HttpStatus.UNAUTHORIZED,"UNAUTHENTICATED","Sign in to continue.");
    }
    @Override public void handle(HttpServletRequest request,HttpServletResponse response,AccessDeniedException exception)throws IOException {
        write(response,HttpStatus.FORBIDDEN,"FORBIDDEN","You do not have permission to do that.");
    }
    private void write(HttpServletResponse response,HttpStatus status,String code,String message)throws IOException {
        response.setStatus(status.value());response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        mapper.writeValue(response.getOutputStream(),new ApiError(Instant.now(),status.value(),code,message,List.of()));
    }
}
