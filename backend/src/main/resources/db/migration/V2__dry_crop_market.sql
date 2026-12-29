CREATE TABLE dry_crops (
  code VARCHAR(24) PRIMARY KEY,
  category_id BIGINT NOT NULL,
  name_en VARCHAR(80) NOT NULL,
  name_ta VARCHAR(80) NOT NULL,
  FOREIGN KEY (category_id) REFERENCES categories(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO categories(name_en,name_ta,slug) VALUES ('Wheat','கோதுமை','wheat')
ON DUPLICATE KEY UPDATE slug='wheat';

INSERT INTO dry_crops(code,category_id,name_en,name_ta)
SELECT 'millet',id,'Pearl millet','கம்பு' FROM categories WHERE slug='millets'
UNION ALL SELECT 'paddy',id,'Dried paddy','உலர் நெல்' FROM categories WHERE slug='paddy'
UNION ALL SELECT 'peanut',id,'Dried groundnuts','உலர் நிலக்கடலை' FROM categories WHERE slug='oilseeds'
UNION ALL SELECT 'wheat',id,'Wheat','கோதுமை' FROM categories WHERE slug='wheat'
UNION ALL SELECT 'cotton',id,'Cotton fibre','பருத்தி நார்' FROM categories WHERE slug='fibre'
UNION ALL SELECT 'chickpea',id,'Dried chickpeas','உலர் கொண்டைக்கடலை' FROM categories WHERE slug='pulses';

ALTER TABLE listings ADD COLUMN dry_crop_code VARCHAR(24) NULL,
  ADD FOREIGN KEY (dry_crop_code) REFERENCES dry_crops(code);

CREATE TABLE pickup_requests (
  buyer_id BIGINT NOT NULL,
  request_key CHAR(36) NOT NULL,
  listing_id BIGINT NOT NULL,
  kg INT NOT NULL,
  quoted_price DECIMAL(12,2) NOT NULL,
  order_id BIGINT UNIQUE,
  PRIMARY KEY(buyer_id,request_key),
  FOREIGN KEY (buyer_id) REFERENCES users(id),
  FOREIGN KEY (listing_id) REFERENCES listings(id),
  FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB;

