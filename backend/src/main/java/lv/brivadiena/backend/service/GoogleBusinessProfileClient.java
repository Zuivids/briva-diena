package lv.brivadiena.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Reads the agency's own reviews from the Google Business Profile APIs.
 *
 * Access is as the Google account that owns or manages the business profile: a one-time consent
 * gives a refresh token, which is exchanged here for a short-lived access token on every refresh.
 * The credentials are entered in the admin panel (or come from the environment).
 * See backend/GOOGLE_REVIEWS_SETUP.md.
 */
@Component
public class GoogleBusinessProfileClient {

    private static final Logger log = LoggerFactory.getLogger(GoogleBusinessProfileClient.class);

    /** Google's largest page size for reviews. */
    private static final int PAGE_SIZE = 50;
    /** Safety stop: 200 pages = 10 000 reviews. */
    private static final int MAX_PAGES = 200;

    private static final Map<String, Integer> STAR_RATINGS =
            Map.of("ONE", 1, "TWO", 2, "THREE", 3, "FOUR", 4, "FIVE", 5);

    public record Review(String reviewId, String authorName, String authorPhotoUrl, int rating, String text,
            Instant reviewTime, Instant updateTime, String replyText, Instant replyTime) {
    }

    /** A photo a customer added to the business profile, with or without a review. */
    public record CustomerPhoto(String url, String thumbnailUrl, String authorName, String authorPhotoUrl,
            Instant createTime) {
    }

    /**
     * @param customerPhotos null when the photos could not be fetched (the reviews are still valid)
     */
    public record ReviewsResult(List<Review> reviews, Double averageRating, Integer totalReviewCount,
            String mapsUrl, String writeReviewUrl, List<CustomerPhoto> customerPhotos) {
    }

    @Value("${app.google-business.client-id:}")
    private String clientId;

    @Value("${app.google-business.client-secret:}")
    private String clientSecret;

    @Value("${app.google-business.refresh-token:}")
    private String refreshToken;

    /** Optional. Empty = the first account the Google user has. */
    @Value("${app.google-business.account-id:}")
    private String accountId;

    /** Optional. Empty = the first location of the account. */
    @Value("${app.google-business.location-id:}")
    private String locationId;

    // Google's addresses; properties only so that tests can point them at a stand-in server
    @Value("${app.google-business.token-url:https://oauth2.googleapis.com/token}")
    private String tokenUrl;

    @Value("${app.google-business.accounts-url:https://mybusinessaccountmanagement.googleapis.com/v1}")
    private String accountsUrl;

    @Value("${app.google-business.locations-url:https://mybusinessbusinessinformation.googleapis.com/v1}")
    private String locationsUrl;

    @Value("${app.google-business.reviews-url:https://mybusiness.googleapis.com/v4}")
    private String reviewsUrl;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final RestClient restClient = RestClient.create();

    /**
     * What is needed to read the business profile. accountId and locationId may be empty: then the
     * Google user's first account and its first location are used.
     */
    public record Credentials(String clientId, String clientSecret, String refreshToken, String accountId,
            String locationId) {

        public Credentials {
            clientId = clientId == null ? "" : clientId.strip();
            clientSecret = clientSecret == null ? "" : clientSecret.strip();
            refreshToken = refreshToken == null ? "" : refreshToken.strip();
            accountId = accountId == null ? "" : accountId.strip();
            locationId = locationId == null ? "" : locationId.strip();
        }

        public boolean isComplete() {
            return !clientId.isBlank() && !clientSecret.isBlank() && !refreshToken.isBlank();
        }
    }

    /** The business the credentials give access to, for the admin panel's connection test. */
    public record Connection(String accountName, String locationTitle) {
    }

    /** The credentials from the server's environment (app.google-business.*); used when none are saved in the admin panel. */
    public Credentials environmentCredentials() {
        return new Credentials(clientId, clientSecret, refreshToken, accountId, locationId);
    }

    /** Signs in and finds the business, without reading reviews. Throws if anything does not work. */
    public Connection testConnection(Credentials credentials) throws Exception {
        String accessToken = fetchAccessToken(credentials);
        JsonNode accounts = get(accountsUrl + "/accounts", accessToken).path("accounts");
        String account = credentials.accountId().isBlank() ? firstAccountId(accessToken) : credentials.accountId();
        String accountName = "";
        for (JsonNode node : accounts) {
            if (node.path("name").asText().equals("accounts/" + account)) {
                accountName = node.path("accountName").asText("");
            }
        }
        JsonNode location = credentials.locationId().isBlank()
                ? firstLocation(accessToken, account)
                : location(accessToken, credentials.locationId());
        return new Connection(accountName, location.path("title").asText(""));
    }

    /** Every review of the business, newest first, with the overall rating and the profile links. */
    public ReviewsResult fetchAllReviews(Credentials credentials) throws Exception {
        String accessToken = fetchAccessToken(credentials);
        String account = credentials.accountId().isBlank() ? firstAccountId(accessToken) : credentials.accountId();
        JsonNode location = credentials.locationId().isBlank()
                ? firstLocation(accessToken, account)
                : location(accessToken, credentials.locationId());
        String locationName = location.path("name").asText(); // "locations/123"

        List<Review> reviews = new ArrayList<>();
        Double averageRating = null;
        Integer totalReviewCount = null;
        String pageToken = null;
        for (int page = 0; page < MAX_PAGES; page++) {
            UriComponentsBuilder uri = UriComponentsBuilder
                    .fromUriString(reviewsUrl + "/accounts/" + account + "/" + locationName + "/reviews")
                    .queryParam("pageSize", PAGE_SIZE)
                    .queryParam("orderBy", "updateTime desc");
            if (pageToken != null) {
                uri.queryParam("pageToken", pageToken);
            }
            JsonNode body = get(uri.build().toUriString(), accessToken);
            if (body.hasNonNull("averageRating")) {
                averageRating = body.get("averageRating").asDouble();
            }
            if (body.hasNonNull("totalReviewCount")) {
                totalReviewCount = body.get("totalReviewCount").asInt();
            }
            for (JsonNode node : body.path("reviews")) {
                Review review = toReview(node);
                if (review != null) {
                    reviews.add(review);
                }
            }
            pageToken = body.hasNonNull("nextPageToken") ? body.get("nextPageToken").asText() : null;
            if (pageToken == null || pageToken.isBlank()) {
                break;
            }
        }

        List<CustomerPhoto> customerPhotos;
        try {
            customerPhotos = fetchCustomerPhotos(accessToken, account, locationName);
        } catch (Exception e) {
            // Photos are an extra: the reviews must not fail with them
            log.warn("Could not fetch customer photos from the Business Profile: {}", e.getMessage());
            customerPhotos = null;
        }

        JsonNode metadata = location.path("metadata");
        return new ReviewsResult(reviews, averageRating, totalReviewCount,
                textOrNull(metadata, "mapsUri"), textOrNull(metadata, "newReviewUri"), customerPhotos);
    }

    /** Every photo customers have added to the profile. Videos are skipped. */
    private List<CustomerPhoto> fetchCustomerPhotos(String accessToken, String account, String locationName)
            throws Exception {
        List<CustomerPhoto> photos = new ArrayList<>();
        String pageToken = null;
        for (int page = 0; page < MAX_PAGES; page++) {
            UriComponentsBuilder uri = UriComponentsBuilder
                    .fromUriString(reviewsUrl + "/accounts/" + account + "/" + locationName + "/media/customers")
                    .queryParam("pageSize", 100);
            if (pageToken != null) {
                uri.queryParam("pageToken", pageToken);
            }
            JsonNode body = get(uri.build().toUriString(), accessToken);
            for (JsonNode item : body.path("mediaItems")) {
                String url = textOrNull(item, "googleUrl");
                if (url == null || "VIDEO".equals(item.path("mediaFormat").asText())) {
                    continue;
                }
                String thumbnail = textOrNull(item, "thumbnailUrl");
                JsonNode attribution = item.path("attribution");
                photos.add(new CustomerPhoto(url, thumbnail != null ? thumbnail : url,
                        attribution.path("profileName").asText(""), textOrNull(attribution, "profilePhotoUrl"),
                        instantOrNull(item, "createTime")));
            }
            pageToken = body.hasNonNull("nextPageToken") ? body.get("nextPageToken").asText() : null;
            if (pageToken == null || pageToken.isBlank()) {
                break;
            }
        }
        return photos;
    }

    private String fetchAccessToken(Credentials credentials) throws Exception {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "refresh_token");
        form.add("client_id", credentials.clientId());
        form.add("client_secret", credentials.clientSecret());
        form.add("refresh_token", credentials.refreshToken());
        String response = restClient.post()
                .uri(tokenUrl)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(String.class);
        JsonNode token = objectMapper.readTree(response).path("access_token");
        if (token.isMissingNode() || token.asText().isBlank()) {
            throw new IllegalStateException("Google did not return an access token");
        }
        return token.asText();
    }

    private String firstAccountId(String accessToken) throws Exception {
        JsonNode accounts = get(accountsUrl + "/accounts", accessToken).path("accounts");
        if (!accounts.isArray() || accounts.isEmpty()) {
            throw new IllegalStateException("The Google user has no Business Profile account");
        }
        return accounts.get(0).path("name").asText().replace("accounts/", "");
    }

    private JsonNode firstLocation(String accessToken, String account) throws Exception {
        JsonNode locations = get(locationsUrl + "/accounts/" + account + "/locations?readMask=name,title,metadata&pageSize=10",
                accessToken).path("locations");
        if (!locations.isArray() || locations.isEmpty()) {
            throw new IllegalStateException("The Business Profile account has no location");
        }
        return locations.get(0);
    }

    private JsonNode location(String accessToken, String id) throws Exception {
        return get(locationsUrl + "/locations/" + id + "?readMask=name,title,metadata", accessToken);
    }

    private JsonNode get(String url, String accessToken) throws Exception {
        String response = restClient.get()
                .uri(url)
                .header("Authorization", "Bearer " + accessToken)
                .retrieve()
                .body(String.class);
        return objectMapper.readTree(response);
    }

    private static Review toReview(JsonNode node) {
        String reviewId = node.path("reviewId").asText("");
        Integer rating = STAR_RATINGS.get(node.path("starRating").asText(""));
        if (reviewId.isBlank() || rating == null) {
            return null;
        }
        JsonNode reviewer = node.path("reviewer");
        JsonNode reply = node.path("reviewReply");
        return new Review(
                reviewId,
                reviewer.path("displayName").asText(""),
                textOrNull(reviewer, "profilePhotoUrl"),
                rating,
                originalText(textOrNull(node, "comment")),
                instantOrNull(node, "createTime"),
                instantOrNull(node, "updateTime"),
                originalText(textOrNull(reply, "comment")),
                instantOrNull(reply, "updateTime"));
    }

    /**
     * Google returns a review written in another language than the profile's as
     * "(Translated by Google) translation\n\n(Original)\noriginal". Only the original is kept.
     */
    static String originalText(String comment) {
        if (comment == null) {
            return null;
        }
        String text = comment;
        int original = text.indexOf("(Original)");
        if (original >= 0) {
            text = text.substring(original + "(Original)".length());
        } else {
            int translated = text.indexOf("(Translated by Google)");
            if (translated > 0) {
                text = text.substring(0, translated);
            }
        }
        text = text.strip();
        return text.isEmpty() ? null : text;
    }

    private static String textOrNull(JsonNode node, String field) {
        return node.hasNonNull(field) && !node.get(field).asText().isBlank() ? node.get(field).asText() : null;
    }

    private static Instant instantOrNull(JsonNode node, String field) {
        String value = textOrNull(node, field);
        try {
            return value == null ? null : Instant.parse(value);
        } catch (Exception e) {
            return null;
        }
    }
}
