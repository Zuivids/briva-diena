-- Settings of the Google reviews feature, edited in the admin panel (one row).
-- client_secret and refresh_token are stored encrypted (EncryptedStringConverter).
CREATE TABLE IF NOT EXISTS google_reviews_settings (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  client_id VARCHAR(255) NULL,
  client_secret VARCHAR(1024) NULL,
  refresh_token VARCHAR(2048) NULL,
  account_id VARCHAR(64) NULL,
  location_id VARCHAR(64) NULL,
  -- Where our own review list replaces the Elfsight widget
  show_on_reviews_page BOOLEAN NOT NULL DEFAULT FALSE,
  show_on_landing BOOLEAN NOT NULL DEFAULT FALSE
);

INSERT INTO google_reviews_settings (show_on_reviews_page, show_on_landing) VALUES (FALSE, FALSE);
