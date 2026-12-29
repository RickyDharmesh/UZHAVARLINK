ALTER TABLE offers
    ADD COLUMN pickup_at TIMESTAMP NULL,
    ADD COLUMN order_id BIGINT NULL UNIQUE,
    ADD CONSTRAINT fk_offer_order FOREIGN KEY (order_id) REFERENCES orders(id);

CREATE TABLE market_enquiries (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    listing_id BIGINT NOT NULL,
    buyer_id BIGINT NOT NULL,
    kind ENUM('call','bulk') NOT NULL,
    quantity DECIMAL(12,3) NOT NULL,
    price DECIMAL(12,2) NOT NULL,
    sample_call BOOLEAN NOT NULL,
    pickup_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (listing_id) REFERENCES listings(id),
    FOREIGN KEY (buyer_id) REFERENCES users(id),
    INDEX idx_enquiry_buyer (buyer_id, created_at)
);

CREATE TABLE market_cart (
    buyer_id BIGINT NOT NULL,
    listing_id BIGINT NOT NULL,
    quantity DECIMAL(12,3) NOT NULL,
    PRIMARY KEY (buyer_id, listing_id),
    FOREIGN KEY (buyer_id) REFERENCES users(id),
    FOREIGN KEY (listing_id) REFERENCES listings(id)
);
