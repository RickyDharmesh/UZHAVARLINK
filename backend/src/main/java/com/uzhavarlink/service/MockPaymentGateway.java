package com.uzhavarlink.service;

import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class MockPaymentGateway {
    public String newReference() {
        return "MOCK-" + UUID.randomUUID();
    }
}
