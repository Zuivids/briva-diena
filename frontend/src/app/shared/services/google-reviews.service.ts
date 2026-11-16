import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface GoogleReviewPhoto {
  url: string;
  thumbnailUrl: string;
}

export interface GoogleReview {
  id: number;
  authorName: string;
  authorPhotoUrl: string | null;
  rating: number;
  text: string;
  /** When the review was written, in milliseconds; null if unknown. */
  time: number | null;
  /** The agency's public reply, if any. */
  replyText: string | null;
  replyTime: number | null;
  /** Photos the customer added with the review. */
  photos: GoogleReviewPhoto[];
}

export type GoogleReviewSort = 'newest' | 'highest' | 'lowest';

export interface GoogleReviewsData {
  configured: boolean;
  overallRating: number | null;
  /** All ratings on Google, including those without text. */
  totalRatingCount: number | null;
  placeUrl: string | null;
  writeReviewUrl: string | null;
  lastFetchedAt: string | null;
  /** Only in the admin refresh response. */
  lastError?: string | null;
  /** One page of the reviews that have text. */
  reviews: GoogleReview[];
  totalReviews: number;
  hasMore: boolean;
}

export interface GoogleReviewsDisplay {
  reviewsPage: boolean;
  landing: boolean;
}

export interface GoogleReviewsSettings {
  clientId: string;
  /** The secrets are never sent to the browser, only whether they are saved. */
  clientSecretSet: boolean;
  refreshTokenSet: boolean;
  accountId: string;
  locationId: string;
  showOnReviewsPage: boolean;
  showOnLanding: boolean;
  /** Where the credentials in use come from. */
  credentialsSource: 'database' | 'environment' | 'none';
  storedReviews: number;
  overallRating: number | null;
  totalRatingCount: number | null;
  lastFetchedAt: string | null;
  lastError: string | null;
}

export interface GoogleReviewsSettingsUpdate {
  clientId?: string;
  clientSecret?: string;
  refreshToken?: string;
  accountId?: string;
  locationId?: string;
  showOnReviewsPage?: boolean;
  showOnLanding?: boolean;
  clearCredentials?: boolean;
}

export interface GoogleConnectionTest {
  ok: boolean;
  accountName?: string;
  locationTitle?: string;
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class GoogleReviewsService {
  private readonly base = '/api/google-reviews';

  constructor(private http: HttpClient) {}

  get(page = 0, size = 9, sort: GoogleReviewSort = 'newest'): Observable<GoogleReviewsData> {
    return this.http.get<GoogleReviewsData>(this.base, { params: { page, size, sort } });
  }

  /** Where our own list replaces the Elfsight widget (switched in the admin panel). */
  display(): Observable<GoogleReviewsDisplay> {
    return this.http.get<GoogleReviewsDisplay>(`${this.base}/display`);
  }

  /** Admin: the settings and the current state. */
  getSettings(): Observable<GoogleReviewsSettings> {
    return this.http.get<GoogleReviewsSettings>(`${this.base}/settings`);
  }

  /** Admin: save the settings. Empty clientSecret / refreshToken keep the saved ones. */
  saveSettings(settings: GoogleReviewsSettingsUpdate): Observable<GoogleReviewsSettings> {
    return this.http.put<GoogleReviewsSettings>(`${this.base}/settings`, settings);
  }

  /** Admin: sign in to Google with the saved credentials. */
  testConnection(): Observable<GoogleConnectionTest> {
    return this.http.post<GoogleConnectionTest>(`${this.base}/test-connection`, {});
  }

  /** Admin: fetch the reviews from Google now. They also refresh automatically twice a day. */
  refresh(): Observable<GoogleReviewsData> {
    return this.http.post<GoogleReviewsData>(`${this.base}/refresh`, {});
  }
}
