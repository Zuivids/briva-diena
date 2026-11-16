-- Photos the customer added with the review: a JSON list of {"url": "...", "thumbnailUrl": "..."}.
-- Google lists customer photos separately from reviews; GoogleReviewsService matches them by author and time.
ALTER TABLE google_review ADD COLUMN photos_json TEXT NULL;
