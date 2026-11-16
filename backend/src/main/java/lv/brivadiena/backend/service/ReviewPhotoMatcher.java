package lv.brivadiena.backend.service;

import lv.brivadiena.backend.service.GoogleBusinessProfileClient.CustomerPhoto;
import lv.brivadiena.backend.service.GoogleBusinessProfileClient.Review;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Finds which customer photos belong to which review.
 *
 * Google lists customer photos separately, without the review they were added with. A photo is
 * given to a review only when it has the same author and was added within two days of the review
 * being written or last edited. With several candidates, the review closest in time gets it.
 * Photos added on their own, without a review, therefore stay unmatched and are not shown.
 */
final class ReviewPhotoMatcher {

    static final Duration WINDOW = Duration.ofDays(2);
    /** More photos than this on one review are dropped (the site shows a few anyway). */
    static final int MAX_PHOTOS_PER_REVIEW = 10;

    private ReviewPhotoMatcher() {
    }

    /** @return review id -> its photos, oldest first; reviews without photos are absent */
    static Map<String, List<CustomerPhoto>> match(List<Review> reviews, List<CustomerPhoto> photos) {
        Map<String, List<CustomerPhoto>> result = new HashMap<>();
        for (CustomerPhoto photo : photos) {
            if (photo.createTime() == null) {
                continue;
            }
            Review best = null;
            Duration bestDistance = null;
            for (Review review : reviews) {
                if (!sameAuthor(review, photo)) {
                    continue;
                }
                Duration distance = distance(review, photo.createTime());
                if (distance != null && distance.compareTo(WINDOW) <= 0
                        && (bestDistance == null || distance.compareTo(bestDistance) < 0)) {
                    best = review;
                    bestDistance = distance;
                }
            }
            if (best != null) {
                result.computeIfAbsent(best.reviewId(), id -> new ArrayList<>()).add(photo);
            }
        }
        result.replaceAll((id, list) -> list.stream()
                .sorted(Comparator.comparing(CustomerPhoto::createTime))
                .limit(MAX_PHOTOS_PER_REVIEW)
                .toList());
        return result;
    }

    /** The same profile photo (ignoring Google's size suffix), or failing that the same name. */
    private static boolean sameAuthor(Review review, CustomerPhoto photo) {
        String reviewPhoto = withoutSize(review.authorPhotoUrl());
        String photoPhoto = withoutSize(photo.authorPhotoUrl());
        if (reviewPhoto != null && photoPhoto != null) {
            return reviewPhoto.equals(photoPhoto);
        }
        return !review.authorName().isBlank() && review.authorName().equalsIgnoreCase(photo.authorName().strip());
    }

    /** "https://lh3.googleusercontent.com/a/abc=s120-c" -> "https://lh3.googleusercontent.com/a/abc" */
    private static String withoutSize(String url) {
        if (url == null || url.isBlank()) {
            return null;
        }
        int size = url.lastIndexOf('=');
        return size > url.lastIndexOf('/') ? url.substring(0, size) : url;
    }

    private static Duration distance(Review review, Instant photoTime) {
        Duration best = null;
        for (Instant time : new Instant[] {review.reviewTime(), review.updateTime()}) {
            if (time != null) {
                Duration d = Duration.between(time, photoTime).abs();
                if (best == null || d.compareTo(best) < 0) {
                    best = d;
                }
            }
        }
        return best;
    }
}
