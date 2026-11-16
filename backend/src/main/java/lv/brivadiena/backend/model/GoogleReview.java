package lv.brivadiena.backend.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/** One review from the agency's Google Business Profile. */
@Entity
@Table(name = "google_review")
public class GoogleReview {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Google's id of the review; stays the same when the reviewer edits it. */
    @Column(name = "review_id", nullable = false, unique = true)
    private String reviewId;

    @Column(name = "author_name", nullable = false)
    private String authorName = "";

    @Column(name = "author_photo_url", length = 1024)
    private String authorPhotoUrl;

    @Column(nullable = false)
    private int rating;

    /** Null for a rating without text. */
    @Column(name = "review_text", columnDefinition = "TEXT")
    private String reviewText;

    /** The agency's public reply, if any. */
    @Column(name = "reply_text", columnDefinition = "TEXT")
    private String replyText;

    @Column(name = "reply_time")
    private Instant replyTime;

    @Column(name = "review_time")
    private Instant reviewTime;

    /** Photos added with the review: a JSON list of {"url", "thumbnailUrl"}; null when there are none. */
    @Column(name = "photos_json", columnDefinition = "TEXT")
    private String photosJson;

    public Long getId() {
        return id;
    }

    public String getReviewId() {
        return reviewId;
    }

    public void setReviewId(String reviewId) {
        this.reviewId = reviewId;
    }

    public String getAuthorName() {
        return authorName;
    }

    public void setAuthorName(String authorName) {
        this.authorName = authorName;
    }

    public String getAuthorPhotoUrl() {
        return authorPhotoUrl;
    }

    public void setAuthorPhotoUrl(String authorPhotoUrl) {
        this.authorPhotoUrl = authorPhotoUrl;
    }

    public int getRating() {
        return rating;
    }

    public void setRating(int rating) {
        this.rating = rating;
    }

    public String getReviewText() {
        return reviewText;
    }

    public void setReviewText(String reviewText) {
        this.reviewText = reviewText;
    }

    public String getReplyText() {
        return replyText;
    }

    public void setReplyText(String replyText) {
        this.replyText = replyText;
    }

    public Instant getReplyTime() {
        return replyTime;
    }

    public void setReplyTime(Instant replyTime) {
        this.replyTime = replyTime;
    }

    public String getPhotosJson() {
        return photosJson;
    }

    public void setPhotosJson(String photosJson) {
        this.photosJson = photosJson;
    }

    public Instant getReviewTime() {
        return reviewTime;
    }

    public void setReviewTime(Instant reviewTime) {
        this.reviewTime = reviewTime;
    }
}
