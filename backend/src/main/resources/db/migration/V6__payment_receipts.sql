ALTER TABLE payments
    ADD COLUMN method VARCHAR(20) NULL,
    ADD COLUMN transaction_ref VARCHAR(120) NULL UNIQUE,
    ADD COLUMN test_payment BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN paid_at TIMESTAMP NULL;

UPDATE payments SET test_payment = TRUE WHERE provider = 'mock';
