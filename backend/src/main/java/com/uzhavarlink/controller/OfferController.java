package com.uzhavarlink.controller;

import com.uzhavarlink.service.OfferService;
import com.uzhavarlink.dto.ApiModels;
import com.uzhavarlink.service.UserContext;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController @RequestMapping("/api/offers")
public class OfferController {
    private final OfferService offers;
    public OfferController(OfferService offers){this.offers=offers;}
    @PostMapping @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS')") @ResponseStatus(HttpStatus.CREATED)
    public Map<String,Object> create(@Valid @RequestBody ApiModels.OfferWrite body){return offers.create(UserContext.id(),body);}
    @GetMapping @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS','FARMER')")
    public Map<String,Object> list(@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="30") int size){return offers.list(UserContext.id(),page,size);}
    @PostMapping("/{id}/accept") @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS','FARMER')")
    public Map<String,Object> accept(@PathVariable long id){return offers.accept(UserContext.id(),UserContext.role(),id);}
    @PostMapping("/{id}/reject") @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS','FARMER')")
    public Map<String,Object> reject(@PathVariable long id){return offers.reject(UserContext.id(),UserContext.role(),id);}
    @PostMapping("/{id}/counter") @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS','FARMER')")
    public Map<String,Object> counter(@PathVariable long id,@Valid @RequestBody ApiModels.CounterWrite body){return offers.counter(UserContext.id(),UserContext.role(),id,body);}
    @PostMapping("/{id}/withdraw") @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS')")
    public Map<String,Object> withdraw(@PathVariable long id){return offers.withdraw(UserContext.id(),id);}
}
