package com.uzhavarlink.controller;

import com.uzhavarlink.service.OrderService;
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

@RestController
@RequestMapping("/api/orders")
public class OrderController {
    private final OrderService orders;
    public OrderController(OrderService orders){this.orders=orders;}

    @PostMapping("/quote") @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS')")
    public Map<String,Object> quote(@Valid @RequestBody ApiModels.QuoteRequest body){return orders.quote(UserContext.id(),body);}

    @PostMapping @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS')") @ResponseStatus(HttpStatus.CREATED)
    public Map<String,Object> create(@Valid @RequestBody ApiModels.QuoteRequest body){return orders.create(UserContext.id(),body);}

    @GetMapping @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS','FARMER')")
    public Map<String,Object> list(@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return orders.list(UserContext.id(),page,size);}

    @GetMapping("/{id}") @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS','FARMER')")
    public Map<String,Object> get(@PathVariable long id){return orders.get(UserContext.id(),id);}

    @PostMapping("/{id}/status") @PreAuthorize("hasRole('FARMER')")
    public Map<String,Object> status(@PathVariable long id,@Valid @RequestBody ApiModels.StatusWrite body){return orders.updateStatus(UserContext.id(),id,body);}

    @PostMapping("/{id}/cancel") @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS','FARMER')")
    public Map<String,Object> cancel(@PathVariable long id){return orders.cancel(UserContext.id(),UserContext.role(),id);}

    @PostMapping("/{id}/dispute") @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS')") @ResponseStatus(HttpStatus.CREATED)
    public Map<String,Object> dispute(@PathVariable long id,@Valid @RequestBody ApiModels.DisputeWrite body){return orders.dispute(UserContext.id(),id,body);}
}
