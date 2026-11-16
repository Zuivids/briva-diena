package lv.brivadiena.backend.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lv.brivadiena.backend.model.GoogleReview;
import lv.brivadiena.backend.model.GoogleReviewsCache;
import lv.brivadiena.backend.model.GoogleReviewsSettings;
import lv.brivadiena.backend.service.GoogleReviewsService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/google-reviews")
public class GoogleReviewsController {

    @Autowired
    private GoogleReviewsService googleReviewsService;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private static final ObjectMapper PHOTO_MAPPER = new ObjectMapper();

    /**
     * GET /api/google-reviews?page=0&size=9&sort=newest - Stored Google reviews (public).
     * sort: newest (default), highest, lowest.
     */
    @GetMapping
    public ResponseEntity<Map<String, Object>> getReviews(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "9") int size,
            @RequestParam(defaultValue = "newest") String sort) {
        Map<String, Object> body = toMap(googleReviewsService.getOrCreateCache(), page, size, sort);
        // Error details are for admins only (the refresh response below)
        body.remove("lastError");
        return ResponseEntity.ok(body);
    }

    /**
     * POST /api/google-reviews/refresh - Fetch the reviews from Google now (admin).
     * They are also refreshed automatically twice a day.
     */
    @PostMapping("/refresh")
    public ResponseEntity<Map<String, Object>> refresh() {
        return ResponseEntity.ok(toMap(googleReviewsService.refresh(), 0, 9, "newest"));
    }

    /**
     * GET /api/google-reviews/display - Where our own list replaces the Elfsight widget (public).
     * A page shows our list only when it is switched on in the admin panel AND there are reviews.
     */
    @GetMapping("/display")
    public ResponseEntity<Map<String, Object>> display() {
        GoogleReviewsSettings settings = googleReviewsService.getSettings();
        boolean hasReviews = googleReviewsService.storedReviews(0, 1, "newest").getTotalElements() > 0;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("reviewsPage", settings.isShowOnReviewsPage() && hasReviews);
        m.put("landing", settings.isShowOnLanding() && hasReviews);
        return ResponseEntity.ok(m);
    }

    /** GET /api/google-reviews/settings - The settings and the current state (admin). */
    @GetMapping("/settings")
    public ResponseEntity<Map<String, Object>> getSettings() {
        return ResponseEntity.ok(settingsMap());
    }

    /**
     * PUT /api/google-reviews/settings - Save the settings (admin).
     * clientSecret and refreshToken are never sent back to the browser; leaving them empty keeps the
     * saved ones. "clearCredentials": true removes all saved credentials.
     */
    @PutMapping("/settings")
    public ResponseEntity<?> saveSettings(@RequestBody Map<String, Object> body) {
        GoogleReviewsSettings settings = googleReviewsService.getSettings();
        for (String field : List.of("clientId", "clientSecret", "refreshToken", "accountId", "locationId")) {
            if (text(body, field).length() > 1500) {
                return ResponseEntity.badRequest().body(Map.of("error", "Lauks " + field + " ir par garu"));
            }
        }
        if (Boolean.TRUE.equals(body.get("clearCredentials"))) {
            settings.setClientId(null);
            settings.setClientSecret(null);
            settings.setRefreshToken(null);
            settings.setAccountId(null);
            settings.setLocationId(null);
        } else {
            if (body.containsKey("clientId")) {
                settings.setClientId(blankToNull(text(body, "clientId")));
            }
            if (!text(body, "clientSecret").isBlank()) {
                settings.setClientSecret(text(body, "clientSecret"));
            }
            if (!text(body, "refreshToken").isBlank()) {
                settings.setRefreshToken(text(body, "refreshToken"));
            }
            if (body.containsKey("accountId")) {
                settings.setAccountId(blankToNull(text(body, "accountId")));
            }
            if (body.containsKey("locationId")) {
                settings.setLocationId(blankToNull(text(body, "locationId")));
            }
        }
        if (body.get("showOnReviewsPage") instanceof Boolean show) {
            settings.setShowOnReviewsPage(show);
        }
        if (body.get("showOnLanding") instanceof Boolean show) {
            settings.setShowOnLanding(show);
        }
        googleReviewsService.saveSettings(settings);
        return ResponseEntity.ok(settingsMap());
    }

    /** POST /api/google-reviews/test-connection - Sign in to Google with the saved credentials (admin). */
    @PostMapping("/test-connection")
    public ResponseEntity<Map<String, Object>> testConnection() {
        Map<String, Object> m = new LinkedHashMap<>();
        if (!googleReviewsService.isBusinessProfileConfigured()) {
            m.put("ok", false);
            m.put("message", "Nav ievadīti Google piekļuves dati.");
            return ResponseEntity.ok(m);
        }
        try {
            var connection = googleReviewsService.testConnection();
            m.put("ok", true);
            m.put("accountName", connection.accountName());
            m.put("locationTitle", connection.locationTitle());
        } catch (Exception e) {
            m.put("ok", false);
            m.put("message", e.getMessage());
        }
        return ResponseEntity.ok(m);
    }

    private Map<String, Object> settingsMap() {
        GoogleReviewsSettings settings = googleReviewsService.getSettings();
        GoogleReviewsCache cache = googleReviewsService.getOrCreateCache();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("clientId", settings.getClientId() == null ? "" : settings.getClientId());
        // The secrets themselves never leave the server
        m.put("clientSecretSet", settings.getClientSecret() != null && !settings.getClientSecret().isBlank());
        m.put("refreshTokenSet", settings.getRefreshToken() != null && !settings.getRefreshToken().isBlank());
        m.put("accountId", settings.getAccountId() == null ? "" : settings.getAccountId());
        m.put("locationId", settings.getLocationId() == null ? "" : settings.getLocationId());
        m.put("showOnReviewsPage", settings.isShowOnReviewsPage());
        m.put("showOnLanding", settings.isShowOnLanding());
        m.put("credentialsSource", googleReviewsService.credentialsSource());
        m.put("storedReviews", googleReviewsService.storedReviewCount());
        m.put("overallRating", cache.getOverallRating());
        m.put("totalRatingCount", cache.getTotalRatingCount());
        m.put("lastFetchedAt", cache.getLastFetchedAt());
        m.put("lastError", cache.getLastError());
        return m;
    }

    private static String text(Map<String, Object> body, String field) {
        Object value = body.get(field);
        return value == null ? "" : value.toString().strip();
    }

    private static String blankToNull(String value) {
        return value.isBlank() ? null : value;
    }

    private Map<String, Object> toMap(GoogleReviewsCache cache, int page, int size, String sort) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("configured", googleReviewsService.isBusinessProfileConfigured() || googleReviewsService.isConfigured());
        m.put("overallRating", cache.getOverallRating());
        m.put("totalRatingCount", cache.getTotalRatingCount());
        m.put("placeUrl", cache.getPlaceUrl());
        m.put("writeReviewUrl", cache.getWriteReviewUrl());
        m.put("lastFetchedAt", cache.getLastFetchedAt());
        m.put("lastError", cache.getLastError());

        Page<GoogleReview> stored = googleReviewsService.storedReviews(page, size, sort);
        if (stored.getTotalElements() > 0) {
            m.put("reviews", stored.getContent().stream().map(GoogleReviewsController::toMap).toList());
            m.put("totalReviews", stored.getTotalElements());
            m.put("hasMore", stored.hasNext());
        } else {
            // Nothing from the Business Profile yet: the reviews of the older Places API source, if any
            List<Map<String, Object>> legacy = legacyReviews(cache);
            int from = Math.min(Math.max(page, 0) * Math.max(size, 1), legacy.size());
            int to = Math.min(from + Math.max(size, 1), legacy.size());
            m.put("reviews", legacy.subList(from, to));
            m.put("totalReviews", legacy.size());
            m.put("hasMore", to < legacy.size());
        }
        return m;
    }

    private static Map<String, Object> toMap(GoogleReview review) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", review.getId());
        m.put("authorName", review.getAuthorName());
        m.put("authorPhotoUrl", review.getAuthorPhotoUrl());
        m.put("rating", review.getRating());
        m.put("text", review.getReviewText());
        m.put("time", review.getReviewTime() == null ? null : review.getReviewTime().toEpochMilli());
        m.put("replyText", review.getReplyText());
        m.put("replyTime", review.getReplyTime() == null ? null : review.getReplyTime().toEpochMilli());
        m.put("photos", photos(review.getPhotosJson()));
        return m;
    }

    private static List<Map<String, Object>> photos(String photosJson) {
        if (photosJson == null || photosJson.isBlank()) {
            return List.of();
        }
        try {
            return PHOTO_MAPPER.readValue(photosJson, new TypeReference<>() {});
        } catch (Exception e) {
            return List.of();
        }
    }

    /** Reviews stored by the Places API source, in the same shape as the Business Profile ones. */
    private List<Map<String, Object>> legacyReviews(GoogleReviewsCache cache) {
        List<Map<String, Object>> result = new ArrayList<>();
        try {
            List<Map<String, Object>> stored = objectMapper.readValue(cache.getReviewsJson(), new TypeReference<>() {});
            long id = -1;
            for (Map<String, Object> r : stored) {
                Object text = r.get("text");
                if (text == null || text.toString().isBlank()) {
                    continue;
                }
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", id--);
                m.put("authorName", r.getOrDefault("authorName", ""));
                m.put("authorPhotoUrl", r.get("authorPhotoUrl"));
                m.put("rating", r.getOrDefault("rating", 5));
                m.put("text", text);
                // The Places API gives seconds, the site uses milliseconds
                Object time = r.get("time");
                m.put("time", time instanceof Number n && n.longValue() > 0 ? n.longValue() * 1000 : null);
                m.put("replyText", null);
                m.put("replyTime", null);
                m.put("photos", List.of());
                result.add(m);
            }
        } catch (Exception e) {
            // Unreadable stored JSON: show no reviews rather than fail the page
        }
        return result;
    }
}
