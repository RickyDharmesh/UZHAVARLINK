package com.uzhavarlink.controller;

import com.uzhavarlink.service.CatalogService;
import com.uzhavarlink.dto.ApiModels;
import com.uzhavarlink.service.UserContext;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api")
public class CatalogController {
    private final CatalogService catalog;
    public CatalogController(CatalogService catalog) { this.catalog=catalog; }

    @GetMapping("/categories") public Object categories() { return catalog.categories(); }

    @GetMapping("/listings")
    public Map<String,Object> search(@RequestParam(required=false) String q,@RequestParam(required=false) String category,
        @RequestParam(required=false) String district,@RequestParam(required=false) BigDecimal minPrice,
        @RequestParam(required=false) BigDecimal maxPrice,@RequestParam(defaultValue="newest") String sort,
        @RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="12") int size) {
        return catalog.search(q,category,district,minPrice,maxPrice,sort,page,size);
    }

    @GetMapping("/listings/{id}") public Map<String,Object> get(@PathVariable long id) { return catalog.get(id); }

    @GetMapping("/farmers/me/listings") @PreAuthorize("hasRole('FARMER')")
    public Map<String,Object> mine(@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="50") int size) { return catalog.mine(UserContext.id(),page,size); }

    @PostMapping("/listings") @PreAuthorize("hasRole('FARMER')") @ResponseStatus(HttpStatus.CREATED)
    public Map<String,Object> create(@Valid @RequestBody ApiModels.ListingWrite body) { return catalog.create(UserContext.id(),body); }

    @PutMapping("/listings/{id}") @PreAuthorize("hasRole('FARMER')")
    public Map<String,Object> update(@PathVariable long id,@Valid @RequestBody ApiModels.ListingWrite body) { return catalog.update(UserContext.id(),id,body); }

    @PostMapping("/listings/{id}/publish") @PreAuthorize("hasRole('FARMER')")
    public Map<String,Object> publish(@PathVariable long id) { return catalog.publish(UserContext.id(),id); }

    @PostMapping("/listings/{id}/unpublish") @PreAuthorize("hasRole('FARMER')")
    public Map<String,Object> unpublish(@PathVariable long id) { return catalog.unpublish(UserContext.id(),id); }

    @DeleteMapping("/listings/{id}") @PreAuthorize("hasRole('FARMER')")
    public Map<String,Object> delete(@PathVariable long id) { return catalog.softDelete(UserContext.id(),id); }

    @PostMapping("/listings/{id}/images") @PreAuthorize("hasRole('FARMER')") @ResponseStatus(HttpStatus.CREATED)
    public Map<String,Object> image(@PathVariable long id,@RequestParam("file") MultipartFile file) { return catalog.addImage(UserContext.id(),id,file); }
}
