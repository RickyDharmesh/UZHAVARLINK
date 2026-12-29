package com.uzhavarlink.controller;

import com.uzhavarlink.dto.ApiModels;
import com.uzhavarlink.service.MarketService;
import com.uzhavarlink.service.UserContext;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/market")
@PreAuthorize("hasAnyRole('FARMER','CONSUMER','BUSINESS')")
public class MarketController {
    private final MarketService market;

    public MarketController(MarketService market) {
        this.market = market;
    }

    @GetMapping("/activity")
    public Map<String, Object> activity() {
        return market.activity(UserContext.id());
    }

    @PostMapping("/enquiries")
    @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS')")
    public Map<String, Long> enquire(@Valid @RequestBody ApiModels.EnquiryWrite input) {
        return Map.of("id", market.enquire(UserContext.id(), input));
    }

    @PostMapping("/cart")
    @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS')")
    public void changeCart(@Valid @RequestBody ApiModels.CartChange input) {
        market.changeCart(UserContext.id(), input);
    }

    @PostMapping("/cart/checkout")
    @PreAuthorize("hasAnyRole('CONSUMER','BUSINESS')")
    public List<Long> checkout(@Valid @RequestBody ApiModels.CartCheckout input) {
        return market.checkout(UserContext.id(), input);
    }
}
