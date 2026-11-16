package lv.brivadiena.backend.model;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lv.brivadiena.backend.config.EncryptedStringConverter;

/** Settings of the Google reviews feature, edited in the admin panel (one row). */
@Entity
@Table(name = "google_reviews_settings")
public class GoogleReviewsSettings {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "client_id")
    private String clientId;

    @Convert(converter = EncryptedStringConverter.class)
    @Column(name = "client_secret", length = 1024)
    private String clientSecret;

    @Convert(converter = EncryptedStringConverter.class)
    @Column(name = "refresh_token", length = 2048)
    private String refreshToken;

    /** Optional; empty = the Google user's first account. */
    @Column(name = "account_id", length = 64)
    private String accountId;

    /** Optional; empty = the account's first location. */
    @Column(name = "location_id", length = 64)
    private String locationId;

    /** Our own review list replaces the Elfsight widget on /reviews. */
    @Column(name = "show_on_reviews_page", nullable = false)
    private boolean showOnReviewsPage;

    /** Our own review list replaces the Elfsight widget on the landing page. */
    @Column(name = "show_on_landing", nullable = false)
    private boolean showOnLanding;

    public Long getId() {
        return id;
    }

    public String getClientId() {
        return clientId;
    }

    public void setClientId(String clientId) {
        this.clientId = clientId;
    }

    public String getClientSecret() {
        return clientSecret;
    }

    public void setClientSecret(String clientSecret) {
        this.clientSecret = clientSecret;
    }

    public String getRefreshToken() {
        return refreshToken;
    }

    public void setRefreshToken(String refreshToken) {
        this.refreshToken = refreshToken;
    }

    public String getAccountId() {
        return accountId;
    }

    public void setAccountId(String accountId) {
        this.accountId = accountId;
    }

    public String getLocationId() {
        return locationId;
    }

    public void setLocationId(String locationId) {
        this.locationId = locationId;
    }

    public boolean isShowOnReviewsPage() {
        return showOnReviewsPage;
    }

    public void setShowOnReviewsPage(boolean showOnReviewsPage) {
        this.showOnReviewsPage = showOnReviewsPage;
    }

    public boolean isShowOnLanding() {
        return showOnLanding;
    }

    public void setShowOnLanding(boolean showOnLanding) {
        this.showOnLanding = showOnLanding;
    }
}
