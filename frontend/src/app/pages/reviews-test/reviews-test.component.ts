import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, signal } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { GoogleReviewsComponent } from '../../shared/components/google-reviews/google-reviews.component';

/**
 * /reviews-test. Always shows our own Google reviews, to check them before they replace the
 * Elfsight widget on /reviews (switched in the admin panel, Atsauksmes). Not linked from the menu
 * and hidden from search engines.
 */
@Component({
    selector: 'app-reviews-test',
    imports: [GoogleReviewsComponent],
    template: `
    <div class="reviews-page">
      <div class="container py-5">
        <h2 class="page-title mb-5">ATSAUKSMES</h2>
        <app-google-reviews mode="page" (loaded)="hasReviews.set($event)" />
        @if (hasReviews() === false) {
          <p class="empty">
            Atsauksmes vēl nav ielādētas. Ievadiet Google piekļuves datus admin panelī (Atsauksmes)
            un nospiediet "Ielādēt tagad".
          </p>
        }
      </div>
    </div>
  `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    styles: [`
    .reviews-page {
      min-height: 100vh;
      background: #f8f9fc;
    }

    .page-title {
      color: #5C4033;
      font-weight: 700;
      text-align: center;
    }

    .empty {
      max-width: 560px;
      margin: 0 auto;
      text-align: center;
      color: #777;
    }
  `]
})
export class ReviewsTestComponent implements OnInit, OnDestroy {
  /** null until the reviews have loaded. */
  readonly hasReviews = signal<boolean | null>(null);

  constructor(private meta: Meta) {}

  ngOnInit(): void {
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
  }

  ngOnDestroy(): void {
    this.meta.removeTag('name="robots"');
  }
}
