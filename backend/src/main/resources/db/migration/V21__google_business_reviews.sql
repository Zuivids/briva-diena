-- All reviews of the agency's Google Business Profile, fetched by GoogleReviewsService.
-- utf8mb4 because reviews contain emoji.
CREATE TABLE IF NOT EXISTS google_review (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  review_id VARCHAR(255) NOT NULL,
  author_name VARCHAR(255) NOT NULL DEFAULT '',
  author_photo_url VARCHAR(1024) NULL,
  rating INT NOT NULL,
  review_text TEXT NULL,
  reply_text TEXT NULL,
  reply_time DATETIME NULL,
  review_time DATETIME NULL,
  CONSTRAINT uq_google_review_review_id UNIQUE (review_id)
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE INDEX idx_google_review_time ON google_review (review_time);

-- Link that opens Google's "write a review" window for the business
ALTER TABLE google_reviews_cache ADD COLUMN write_review_url VARCHAR(1024) NULL;
