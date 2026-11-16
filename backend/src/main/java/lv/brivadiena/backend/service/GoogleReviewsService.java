package lv.brivadiena.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lv.brivadiena.backend.model.GoogleReview;
import lv.brivadiena.backend.model.GoogleReviewsCache;
import lv.brivadiena.backend.model.GoogleReviewsSettings;
import lv.brivadiena.backend.repository.GoogleReviewRepository;
import lv.brivadiena.backend.repository.GoogleReviewsCacheRepository;
import lv.brivadiena.backend.repository.GoogleReviewsSettingsRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class GoogleReviewsService {

    private static final Logger log = LoggerFactory.getLogger(GoogleReviewsService.class);
    private static final String PLACE_DETAILS_URL = "https://maps.googleapis.com/maps/api/place/details/json";
    private static final String OUTSCRAPER_REVIEWS_URL = "https://api.app.outscraper.com/maps/reviews-v3";

    @Autowired
    private GoogleReviewsCacheRepository repository;

    @Autowired
    private GoogleReviewRepository reviewRepository;

    @Autowired
    private GoogleBusinessProfileClient businessProfileClient;

    @Autowired
    private GoogleReviewsSettingsRepository settingsRepository;

    @Value("${app.google-places-api-key:}")
    private String apiKey;

    @Value("${app.google-places-place-id:}")
    private String placeId;

    @Value("${app.outscraper-api-key:}")
    private String outscraperApiKey;

    @Value("${app.outscraper-query:}")
    private String outscraperQuery;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final RestClient restClient = RestClient.create();

    public GoogleReviewsCache getOrCreateCache() {
        return repository.findAll().stream()
                .findFirst()
                .orElseGet(() -> repository.save(new GoogleReviewsCache()));
    }

    public boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank() && placeId != null && !placeId.isBlank();
    }

    public boolean isFullReviewsConfigured() {
        return outscraperApiKey != null && !outscraperApiKey.isBlank()
                && outscraperQuery != null && !outscraperQuery.isBlank();
    }

    /**
     * One page of the stored Business Profile reviews that have text.
     *
     * @param sort "newest" (default), "highest" or "lowest"
     */
    public Page<GoogleReview> storedReviews(int page, int size, String sort) {
        Sort newestFirst = Sort.by(Sort.Direction.DESC, "reviewTime");
        Sort order = switch (sort == null ? "" : sort) {
            case "highest" -> Sort.by(Sort.Direction.DESC, "rating").and(newestFirst);
            case "lowest" -> Sort.by(Sort.Direction.ASC, "rating").and(newestFirst);
            default -> newestFirst;
        };
        return reviewRepository.findByReviewTextIsNotNull(
                PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 50), order));
    }

    public boolean isBusinessProfileConfigured() {
        return credentials().isComplete();
    }

    public GoogleReviewsSettings getSettings() {
        return settingsRepository.findAll().stream()
                .findFirst()
                .orElseGet(() -> settingsRepository.save(new GoogleReviewsSettings()));
    }

    public GoogleReviewsSettings saveSettings(GoogleReviewsSettings settings) {
        return settingsRepository.save(settings);
    }

    /** "database" (saved in the admin panel), "environment" (server configuration) or "none". */
    public String credentialsSource() {
        if (savedCredentials().isComplete()) {
            return "database";
        }
        return businessProfileClient.environmentCredentials().isComplete() ? "environment" : "none";
    }

    /** The credentials saved in the admin panel, or else the ones from the server's environment. */
    private GoogleBusinessProfileClient.Credentials credentials() {
        GoogleBusinessProfileClient.Credentials saved = savedCredentials();
        return saved.isComplete() ? saved : businessProfileClient.environmentCredentials();
    }

    private GoogleBusinessProfileClient.Credentials savedCredentials() {
        GoogleReviewsSettings s = getSettings();
        return new GoogleBusinessProfileClient.Credentials(s.getClientId(), s.getClientSecret(), s.getRefreshToken(),
                s.getAccountId(), s.getLocationId());
    }

    /** Signs in to Google with the current credentials and names the business found. */
    public GoogleBusinessProfileClient.Connection testConnection() throws Exception {
        return businessProfileClient.testConnection(credentials());
    }

    public long storedReviewCount() {
        return reviewRepository.count();
    }

    /**
     * Keeps the reviews up to date without anyone pressing a button: shortly after every start and
     * then twice a day. Does nothing until a review source is configured.
     */
    @Scheduled(initialDelayString = "PT45S", fixedDelayString = "PT12H")
    public void scheduledRefresh() {
        if (isBusinessProfileConfigured() || isConfigured()) {
            refresh();
        }
    }

    public synchronized GoogleReviewsCache refresh() {
        if (isBusinessProfileConfigured()) {
            return refreshFromBusinessProfile();
        }
        return refreshFromPlacesApi();
    }

    /**
     * Replaces the stored reviews with the business profile's current ones: new reviews are added,
     * edited ones updated, and reviews deleted on Google are deleted here too.
     * If Google cannot be reached, the stored reviews stay as they are.
     */
    private GoogleReviewsCache refreshFromBusinessProfile() {
        GoogleReviewsCache cache = getOrCreateCache();
        try {
            GoogleBusinessProfileClient.ReviewsResult result = businessProfileClient.fetchAllReviews(credentials());

            Map<String, GoogleReview> stored = new HashMap<>();
            for (GoogleReview review : reviewRepository.findAll()) {
                stored.put(review.getReviewId(), review);
            }
            boolean googleSaysThereAreReviews = result.totalReviewCount() == null || result.totalReviewCount() > 0;
            if (result.reviews().isEmpty() && !stored.isEmpty() && googleSaysThereAreReviews) {
                // An empty answer that is not a real "no reviews" must not wipe the stored ones
                throw new IllegalStateException("Google returned no reviews");
            }
            // null = the photos could not be fetched this time: keep the stored ones
            Map<String, List<GoogleBusinessProfileClient.CustomerPhoto>> photos = result.customerPhotos() == null
                    ? null
                    : ReviewPhotoMatcher.match(result.reviews(), result.customerPhotos());
            List<GoogleReview> toSave = new ArrayList<>();
            for (GoogleBusinessProfileClient.Review fetched : result.reviews()) {
                GoogleReview review = stored.remove(fetched.reviewId());
                if (review == null) {
                    review = new GoogleReview();
                    review.setReviewId(fetched.reviewId());
                }
                review.setAuthorName(fetched.authorName());
                review.setAuthorPhotoUrl(fetched.authorPhotoUrl());
                review.setRating(fetched.rating());
                review.setReviewText(fetched.text());
                review.setReviewTime(fetched.reviewTime());
                review.setReplyText(fetched.replyText());
                review.setReplyTime(fetched.replyTime());
                if (photos != null) {
                    review.setPhotosJson(photosJson(photos.get(fetched.reviewId())));
                }
                toSave.add(review);
            }
            reviewRepository.saveAll(toSave);
            reviewRepository.deleteAll(stored.values());

            cache.setOverallRating(result.averageRating());
            cache.setTotalRatingCount(result.totalReviewCount() != null ? result.totalReviewCount() : toSave.size());
            cache.setPlaceUrl(result.mapsUrl());
            cache.setWriteReviewUrl(result.writeReviewUrl());
            cache.setLastError(null);
            log.info("Google reviews refreshed from the Business Profile: {} reviews", toSave.size());
        } catch (Exception e) {
            log.warn("Failed to refresh Google reviews from the Business Profile", e);
            cache.setLastError("Neizdevās ielādēt atsauksmes no Google Business Profile: " + e.getMessage());
        }
        cache.setLastFetchedAt(LocalDateTime.now());
        return repository.save(cache);
    }

    private String photosJson(List<GoogleBusinessProfileClient.CustomerPhoto> photos) throws Exception {
        if (photos == null || photos.isEmpty()) {
            return null;
        }
        List<ObjectNode> nodes = new ArrayList<>();
        for (GoogleBusinessProfileClient.CustomerPhoto photo : photos) {
            ObjectNode node = objectMapper.createObjectNode();
            node.put("url", photo.url());
            node.put("thumbnailUrl", photo.thumbnailUrl());
            nodes.add(node);
        }
        return objectMapper.writeValueAsString(nodes);
    }

    /** The older source: at most 5 reviews from the Places API (or more through Outscraper). */
    private GoogleReviewsCache refreshFromPlacesApi() {
        GoogleReviewsCache cache = getOrCreateCache();

        if (!isConfigured()) {
            cache.setLastError("Google Places API nav konfigurēts (trūkst API atslēgas vai Place ID).");
            cache.setLastFetchedAt(LocalDateTime.now());
            return repository.save(cache);
        }

        try {
            String response = restClient.get()
                    .uri(PLACE_DETAILS_URL + "?place_id={placeId}&fields=rating,user_ratings_total,reviews,url&language=lv&key={apiKey}",
                            placeId, apiKey)
                    .retrieve()
                    .body(String.class);

            JsonNode root = objectMapper.readTree(response);
            String status = root.path("status").asText("");
            if (!"OK".equals(status)) {
                String errorMessage = root.path("error_message").asText(status);
                cache.setLastError("Google Places API kļūda: " + errorMessage);
                cache.setLastFetchedAt(LocalDateTime.now());
                return repository.save(cache);
            }

            JsonNode result = root.path("result");
            cache.setOverallRating(result.hasNonNull("rating") ? result.get("rating").asDouble() : null);
            cache.setTotalRatingCount(result.hasNonNull("user_ratings_total") ? result.get("user_ratings_total").asInt() : null);
            cache.setPlaceUrl(result.hasNonNull("url") ? result.get("url").asText() : null);

            List<ObjectNode> reviews = new ArrayList<>();
            for (JsonNode r : result.path("reviews")) {
                ObjectNode review = objectMapper.createObjectNode();
                review.put("authorName", r.path("author_name").asText(""));
                review.put("authorPhotoUrl", r.hasNonNull("profile_photo_url") ? r.get("profile_photo_url").asText() : null);
                review.put("rating", r.path("rating").asInt(5));
                review.put("relativeTimeDescription", r.path("relative_time_description").asText(""));
                review.put("text", r.path("text").asText(""));
                review.put("time", r.path("time").asLong(0));
                reviews.add(review);
            }
            List<ObjectNode> fullReviews = fetchOutscraperReviews();
            cache.setReviewsJson(objectMapper.writeValueAsString(fullReviews != null && !fullReviews.isEmpty() ? fullReviews : reviews));
            cache.setLastError(null);
            cache.setLastFetchedAt(LocalDateTime.now());
        } catch (Exception e) {
            log.warn("Failed to refresh Google reviews", e);
            cache.setLastError("Neizdevās ielādēt atsauksmes: " + e.getMessage());
            cache.setLastFetchedAt(LocalDateTime.now());
        }

        return repository.save(cache);
    }

    /**
     * Fetches the full review list (not capped at 5) via Outscraper, which scrapes Google Maps directly.
     * Returns null if not configured or the call fails — refresh() falls back to the 5 reviews from the
     * official Places API in that case, so this is a pure enhancement, never a hard requirement.
     */
    private List<ObjectNode> fetchOutscraperReviews() {
        if (!isFullReviewsConfigured()) {
            return null;
        }
        try {
            String response = restClient.get()
                    .uri(OUTSCRAPER_REVIEWS_URL + "?query={query}&reviewsLimit=100&sort=newest&async=false",
                            outscraperQuery)
                    .header("X-API-KEY", outscraperApiKey)
                    .retrieve()
                    .body(String.class);

            JsonNode root = objectMapper.readTree(response);
            JsonNode dataArray = root.isArray() ? root : root.path("data");
            if (!dataArray.isArray() || dataArray.isEmpty()) {
                return null;
            }
            JsonNode reviewsData = dataArray.get(0).path("reviews_data");
            if (!reviewsData.isArray() || reviewsData.isEmpty()) {
                return null;
            }

            List<ObjectNode> reviews = new ArrayList<>();
            for (JsonNode r : reviewsData) {
                ObjectNode review = objectMapper.createObjectNode();
                review.put("authorName", firstText(r, "", "author_title", "author_name"));
                String photo = firstTextOrNull(r, "author_image", "author_photo_url");
                if (photo != null) {
                    review.put("authorPhotoUrl", photo);
                } else {
                    review.putNull("authorPhotoUrl");
                }
                review.put("rating", firstInt(r, 5, "review_rating", "rating"));
                review.put("relativeTimeDescription", firstText(r, "", "review_datetime_utc", "review_time", "review_date"));
                review.put("text", firstText(r, "", "review_text", "text"));
                review.put("time", firstLong(r, 0, "review_timestamp", "time"));
                reviews.add(review);
            }
            return reviews;
        } catch (Exception e) {
            log.warn("Failed to fetch full review list from Outscraper", e);
            return null;
        }
    }

    private String firstText(JsonNode node, String fallback, String... keys) {
        for (String key : keys) {
            if (node.hasNonNull(key)) {
                return node.get(key).asText();
            }
        }
        return fallback;
    }

    private String firstTextOrNull(JsonNode node, String... keys) {
        for (String key : keys) {
            if (node.hasNonNull(key)) {
                return node.get(key).asText();
            }
        }
        return null;
    }

    private int firstInt(JsonNode node, int fallback, String... keys) {
        for (String key : keys) {
            if (node.hasNonNull(key)) {
                return node.get(key).asInt(fallback);
            }
        }
        return fallback;
    }

    private long firstLong(JsonNode node, long fallback, String... keys) {
        for (String key : keys) {
            if (node.hasNonNull(key)) {
                return node.get(key).asLong(fallback);
            }
        }
        return fallback;
    }
}
