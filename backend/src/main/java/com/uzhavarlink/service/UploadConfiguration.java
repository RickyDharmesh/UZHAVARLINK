package com.uzhavarlink.service;

import com.uzhavarlink.service.CatalogService;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class UploadConfiguration implements WebMvcConfigurer {
    private final CatalogService catalog;
    public UploadConfiguration(CatalogService catalog) { this.catalog=catalog; }
    @Override public void addResourceHandlers(ResourceHandlerRegistry registry) {
        String location=catalog.uploadRoot().toUri().toString();
        if(!location.endsWith("/"))location+="/";
        registry.addResourceHandler("/uploads/**").addResourceLocations(location);
    }
}
