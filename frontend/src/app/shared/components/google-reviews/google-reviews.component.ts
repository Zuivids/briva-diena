import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnInit, afterNextRender, computed, input, output, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { formatDistanceToNow } from 'date-fns';
import { lv } from 'date-fns/locale';
import { GoogleReview, GoogleReviewSort, GoogleReviewsData, GoogleReviewsService } from '../../services/google-reviews.service';

const AVATAR_COLORS = ['#e87722', '#5C4033', '#2f6f4f', '#3a5a8c', '#8c3a5a', '#a87c3f'];
/** Longer texts are cut, with a "read more" button. */
const LONG_TEXT = 170;

/** An older backend answers without "photos": treat that as no photos. */
function withPhotos(reviews: GoogleReview[]): GoogleReview[] {
  return reviews.map((review) => (review.photos ? review : { ...review, photos: [] }));
}

/**
 * The agency's Google reviews, from our own backend (/api/google-reviews).
 *
 * mode "page": the full list with sorting and "load more" (the /reviews page).
 * mode "preview": the newest three with a link to the full list (the landing page).
 *
 * Emits (loaded) once with whether there are any reviews, so the parent can show something else
 * while Google access is not set up yet.
 */
@Component({
  selector: 'app-google-reviews',
  imports: [DecimalPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data(); as d) {
      @if (reviews().length > 0) {
        <div class="reviews">
          <div class="summary">
            <svg class="google-logo" viewBox="0 0 24 24" width="34" height="34" aria-hidden="true">
              <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/>
              <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.1-4 1.1-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1C3.4 21.4 7.4 24 12 24z"/>
              <path fill="#FBBC05" d="M5.4 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.4C.5 8.3 0 10.1 0 12s.5 3.7 1.4 5.4l4-3.1z"/>
              <path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.4 0 3.4 2.6 1.4 6.6l4 3.1c.9-2.8 3.5-4.9 6.6-4.9z"/>
            </svg>
            <div class="summary-text">
              <div class="summary-line">
                @if (d.overallRating !== null) {
                  <span class="summary-rating">{{ d.overallRating | number:'1.1-1' }}</span>
                  <span class="stars stars-lg" role="img" [attr.aria-label]="'Vērtējums ' + (d.overallRating | number:'1.1-1') + ' no 5'">
                    <span class="stars-fill" [style.width.%]="(d.overallRating / 5) * 100">★★★★★</span>★★★★★
                  </span>
                }
              </div>
              <div class="summary-label">
                Google atsauksmes@if (d.totalRatingCount) {<span> &middot; {{ d.totalRatingCount }}</span>}
              </div>
            </div>
            @if (d.writeReviewUrl || d.placeUrl; as reviewUrl) {
              <a [href]="reviewUrl" target="_blank" rel="noopener noreferrer" class="btn-solid">Rakstīt atsauksmi</a>
            }
          </div>

          @if (mode() === 'page' && d.totalReviews > 1) {
            <div class="toolbar">
              <label for="review-sort">Kārtot:</label>
              <select id="review-sort" [value]="sort()" (change)="changeSort($any($event.target).value)">
                <option value="newest">Jaunākās</option>
                <option value="highest">Augstākais vērtējums</option>
                <option value="lowest">Zemākais vērtējums</option>
              </select>
            </div>
          }

          <div class="grid" [class.loading]="loading()">
            @for (r of reviews(); track r.id) {
              <article class="rv-card">
                <header class="rv-head">
                  @if (r.authorPhotoUrl && !photoFailed(r)) {
                    <img [src]="r.authorPhotoUrl" alt="" class="avatar" loading="lazy" referrerpolicy="no-referrer"
                         [attr.data-review-id]="r.id" (error)="markPhotoFailed(r)" />
                  } @else {
                    <div class="avatar avatar-fallback" [style.background]="avatarColor(r.authorName)" aria-hidden="true">
                      {{ initials(r.authorName) }}
                    </div>
                  }
                  <div class="author-block">
                    <div class="author">{{ r.authorName || 'Google lietotājs' }}</div>
                    @if (r.time) {
                      <div class="time">{{ relativeTime(r.time) }}</div>
                    }
                  </div>
                </header>
                <div class="stars" role="img" [attr.aria-label]="'Vērtējums ' + r.rating + ' no 5'">
                  <span class="stars-fill" [style.width.%]="(r.rating / 5) * 100">★★★★★</span>★★★★★
                </div>
                <p class="text">{{ isExpanded(r) ? r.text : shortText(r.text) }}@if (isLong(r.text)) {
                  <button type="button" class="link-btn" (click)="toggle(r)">
                    {{ isExpanded(r) ? 'Rādīt mazāk' : 'Lasīt vairāk' }}
                  </button>
                }</p>
                @if (r.photos.length > 0) {
                  <div class="photos" [class.photos-single]="r.photos.length === 1">
                    @for (photo of r.photos.slice(0, 4); track photo.url; let i = $index) {
                      <button type="button" class="photo" (click)="openPhoto(r, i)"
                              [attr.aria-label]="'Atvērt ' + (i + 1) + '. fotoattēlu'">
                        <img [src]="photo.thumbnailUrl" alt="" loading="lazy" referrerpolicy="no-referrer" />
                        @if (i === 3 && r.photos.length > 4) {
                          <span class="photo-more">+{{ r.photos.length - 4 }}</span>
                        }
                      </button>
                    }
                  </div>
                }
                @if (r.replyText) {
                  <div class="reply">
                    <div class="reply-title">Brīva Diena atbilde</div>
                    <p class="reply-text">{{ r.replyText }}</p>
                  </div>
                }
              </article>
            }
          </div>

          <div class="footer">
            @if (mode() === 'page') {
              @if (d.hasMore) {
                <button type="button" class="btn-outline" [disabled]="loading()" (click)="loadMore()">
                  {{ loading() ? 'Ielādē…' : 'Rādīt vairāk' }}
                </button>
              }
            } @else if (d.totalReviews > reviews().length) {
              <a routerLink="/reviews" class="btn-outline">Skatīt visas atsauksmes</a>
            }
          </div>
        </div>

        @if (viewer(); as v) {
          <div class="viewer" role="dialog" aria-modal="true" aria-label="Atsauksmes fotoattēls"
               tabindex="-1" (click)="closePhoto()">
            <button type="button" class="viewer-btn viewer-close" aria-label="Aizvērt" (click)="closePhoto()">&times;</button>
            @if (v.review.photos.length > 1) {
              <button type="button" class="viewer-btn viewer-prev" aria-label="Iepriekšējais"
                      (click)="stepPhoto(-1); $event.stopPropagation()">&#8249;</button>
              <button type="button" class="viewer-btn viewer-next" aria-label="Nākamais"
                      (click)="stepPhoto(1); $event.stopPropagation()">&#8250;</button>
            }
            <figure class="viewer-figure" (click)="$event.stopPropagation()">
              <img [src]="v.review.photos[v.index].url" alt="" referrerpolicy="no-referrer" />
              <figcaption>
                {{ v.review.authorName }}@if (v.review.photos.length > 1) {<span> &middot; {{ v.index + 1 }} / {{ v.review.photos.length }}</span>}
              </figcaption>
            </figure>
          </div>
        }
      }
    }
  `,
  styles: [`
    .summary {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 14px 22px;
      flex-wrap: wrap;
      margin-bottom: 26px;
      padding: 22px 24px;
      background: #f3f4f8;
      border-radius: 14px;
    }
    .google-logo { flex-shrink: 0; }
    .summary-line { display: flex; align-items: center; gap: 10px; line-height: 1; }
    .summary-rating { font-size: 2.4rem; font-weight: 700; color: #2b2019; }
    .summary-label { font-size: 0.85rem; color: #777; margin-top: 4px; }

    /* Five grey stars with the gold ones clipped over them to the rating's width */
    .stars {
      position: relative;
      display: inline-block;
      color: #dcdfe8;
      font-size: 1.25rem;
      letter-spacing: 1px;
      line-height: 1;
      white-space: nowrap;
    }
    .stars-lg { font-size: 1.45rem; }
    .stars-fill {
      position: absolute;
      top: 0;
      left: 0;
      overflow: hidden;
      color: #f5b324;
    }

    .btn-solid, .btn-outline {
      display: inline-block;
      border-radius: 8px;
      padding: 10px 22px;
      font-size: 0.88rem;
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;
      transition: background 0.15s, color 0.15s;
    }
    .btn-solid { background: #e07b2e; color: #fff; border: 1.5px solid #e07b2e; border-radius: 999px; }
    .btn-solid:hover { background: #c96a22; border-color: #c96a22; color: #fff; }
    .btn-outline { background: transparent; color: #5C4033; border: 1.5px solid #5C4033; }
    .btn-outline:hover:not(:disabled) { background: #5C4033; color: #fff; }
    .btn-outline:disabled { opacity: 0.6; cursor: default; }

    .toolbar {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      margin-bottom: 14px;
      font-size: 0.85rem;
      color: #666;
    }
    .toolbar select {
      border: 1px solid #d9dce6;
      border-radius: 8px;
      padding: 6px 10px;
      background: #fff;
      color: #333;
      font-size: 0.85rem;
    }

    /* Columns instead of a grid: cards of different heights pack without gaps */
    .grid { columns: 3 300px; column-gap: 22px; transition: opacity 0.15s; }
    .grid.loading { opacity: 0.6; }

    .rv-card {
      break-inside: avoid;
      background: #f3f4f8;
      border-radius: 12px;
      padding: 20px;
      margin: 0 0 22px;
    }
    .rv-head { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
    .avatar { width: 44px; height: 44px; border-radius: 50%; object-fit: cover; flex-shrink: 0; }
    .avatar-fallback {
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      font-weight: 700;
      font-size: 0.9rem;
    }
    .author-block { min-width: 0; }
    .author { font-weight: 700; font-size: 0.95rem; color: #2b2019; overflow-wrap: anywhere; }
    .time { font-size: 0.76rem; color: #999; }

    .text {
      font-size: 0.9rem;
      color: #555;
      line-height: 1.6;
      margin: 10px 0 0;
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
    .link-btn {
      background: none;
      border: none;
      display: block;
      color: #e07b2e;
      font-size: 0.88rem;
      font-weight: 600;
      cursor: pointer;
      padding: 2px 0 0;
    }

    .reply {
      margin-top: 14px;
      padding: 10px 14px;
      background: #fff;
      border-left: 3px solid #e07b2e;
      border-radius: 0 8px 8px 0;
    }
    .reply-title { font-size: 0.78rem; font-weight: 700; color: #5C4033; margin-bottom: 4px; }
    .reply-text {
      font-size: 0.85rem;
      color: #555;
      line-height: 1.55;
      margin: 0;
      white-space: pre-line;
      overflow-wrap: anywhere;
    }

    .footer { text-align: center; margin-top: 10px; }

    /* Photos the customer added with the review: up to four thumbnails, two per row */
    .photos { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 14px; }
    .photos-single { grid-template-columns: 1fr; }
    .photo {
      position: relative;
      padding: 0;
      border: none;
      border-radius: 8px;
      overflow: hidden;
      aspect-ratio: 1;
      background: #e4e6ee;
      cursor: zoom-in;
    }
    .photos-single .photo { aspect-ratio: 4 / 3; }
    .photo img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.2s; }
    .photo:hover img { transform: scale(1.04); }
    .photo-more {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(0, 0, 0, 0.5);
      color: #fff;
      font-size: 1.3rem;
      font-weight: 700;
    }

    .viewer {
      position: fixed;
      inset: 0;
      z-index: 1080;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background: rgba(15, 10, 8, 0.88);
    }
    .viewer-figure { margin: 0; max-width: min(1100px, 100%); text-align: center; }
    .viewer-figure img { max-width: 100%; max-height: 82vh; border-radius: 8px; display: block; margin: 0 auto; }
    .viewer-figure figcaption { color: #eee; font-size: 0.9rem; margin-top: 10px; }
    .viewer-btn {
      position: absolute;
      width: 46px;
      height: 46px;
      border: none;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.14);
      color: #fff;
      font-size: 1.8rem;
      line-height: 1;
      cursor: pointer;
    }
    .viewer-btn:hover { background: rgba(255, 255, 255, 0.28); }
    .viewer-close { top: 16px; right: 16px; }
    .viewer-prev { left: 16px; top: 50%; transform: translateY(-50%); }
    .viewer-next { right: 16px; top: 50%; transform: translateY(-50%); }
  `]
})
export class GoogleReviewsComponent implements OnInit {
  readonly mode = input<'page' | 'preview'>('page');
  /** Emitted once, after the first load: are there any reviews to show? */
  readonly loaded = output<boolean>();

  readonly data = signal<GoogleReviewsData | null>(null);
  readonly reviews = signal<GoogleReview[]>([]);
  readonly sort = signal<GoogleReviewSort>('newest');
  readonly loading = signal(false);
  /** The photo open in the full-size viewer, or null. */
  readonly viewer = signal<{ review: GoogleReview; index: number } | null>(null);

  private readonly expanded = signal<ReadonlySet<number>>(new Set());
  private readonly failedPhotos = signal<ReadonlySet<number>>(new Set());
  private readonly pageSize = computed(() => (this.mode() === 'preview' ? 3 : 9));
  private page = 0;

  constructor(private googleReviewsService: GoogleReviewsService, host: ElementRef<HTMLElement>) {
    // A server-rendered photo can fail before Angular listens for its error event: catch those too
    afterNextRender(() => {
      const failed = new Set(this.failedPhotos());
      host.nativeElement.querySelectorAll<HTMLImageElement>('img.avatar').forEach((img) => {
        if (img.complete && img.naturalWidth === 0) {
          failed.add(Number(img.dataset['reviewId']));
        }
      });
      this.failedPhotos.set(failed);
    });
  }

  ngOnInit(): void {
    this.googleReviewsService.get(0, this.pageSize(), this.sort()).subscribe({
      next: (data) => {
        this.data.set(data);
        this.reviews.set(withPhotos(data.reviews));
        this.loaded.emit(data.reviews.length > 0);
      },
      error: () => this.loaded.emit(false)
    });
  }

  changeSort(sort: GoogleReviewSort): void {
    this.sort.set(sort);
    this.load(0, false);
  }

  loadMore(): void {
    this.load(this.page + 1, true);
  }

  private load(page: number, append: boolean): void {
    this.loading.set(true);
    this.googleReviewsService.get(page, this.pageSize(), this.sort()).subscribe({
      next: (data) => {
        this.page = page;
        this.data.set(data);
        this.reviews.set(append ? [...this.reviews(), ...withPhotos(data.reviews)] : withPhotos(data.reviews));
        this.loading.set(false);
      },
      error: () => this.loading.set(false)
    });
  }

  isLong(text: string): boolean {
    return text.length > LONG_TEXT;
  }

  shortText(text: string): string {
    return this.isLong(text) ? text.slice(0, LONG_TEXT).trimEnd() + '…' : text;
  }

  isExpanded(review: GoogleReview): boolean {
    return this.expanded().has(review.id);
  }

  toggle(review: GoogleReview): void {
    const next = new Set(this.expanded());
    if (!next.delete(review.id)) {
      next.add(review.id);
    }
    this.expanded.set(next);
  }

  /** A profile photo that does not load is replaced by the initials. */
  photoFailed(review: GoogleReview): boolean {
    return this.failedPhotos().has(review.id);
  }

  markPhotoFailed(review: GoogleReview): void {
    this.failedPhotos.set(new Set(this.failedPhotos()).add(review.id));
  }

  openPhoto(review: GoogleReview, index: number): void {
    this.viewer.set({ review, index });
  }

  closePhoto(): void {
    this.viewer.set(null);
  }

  /** Next (1) or previous (-1) photo of the open review, wrapping around. */
  stepPhoto(step: number): void {
    const v = this.viewer();
    if (v) {
      const count = v.review.photos.length;
      this.viewer.set({ review: v.review, index: (v.index + step + count) % count });
    }
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (!this.viewer()) {
      return;
    }
    if (event.key === 'Escape') {
      this.closePhoto();
    } else if (event.key === 'ArrowRight') {
      this.stepPhoto(1);
    } else if (event.key === 'ArrowLeft') {
      this.stepPhoto(-1);
    }
  }

  /** "pirms 3 mēnešiem" */
  relativeTime(time: number): string {
    return formatDistanceToNow(new Date(time), { addSuffix: true, locale: lv });
  }

  initials(name: string): string {
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase();
  }

  avatarColor(name: string): string {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
  }
}
