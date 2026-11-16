import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { GoogleReviewsComponent } from '../../shared/components/google-reviews/google-reviews.component';
import { GoogleReviewsService } from '../../shared/services/google-reviews.service';

/**
 * /reviews. Shows the Elfsight widget, unless our own Google reviews are switched on for this page
 * in the admin panel (Atsauksmes) and there are reviews to show.
 */
@Component({
    selector: 'app-reviews',
    imports: [GoogleReviewsComponent],
    template: `
    <div class="reviews-page">
      <div class="container py-5">
        <h2 class="page-title mb-5">ATSAUKSMES</h2>
        @if (useOwnReviews() === true) {
          <app-google-reviews mode="page" />
        } @else if (useOwnReviews() === false) {
          <div class="elfsight-app-6601583c-d804-470b-9bd7-9fc8d21ba0c3" data-elfsight-app-lazy></div>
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
  `]
})
export class ReviewsComponent implements OnInit {
  /** null until the admin's choice has loaded. */
  readonly useOwnReviews = signal<boolean | null>(null);

  constructor(private googleReviewsService: GoogleReviewsService) {}

  ngOnInit(): void {
    this.googleReviewsService.display().subscribe({
      next: (display) => this.useOwnReviews.set(display.reviewsPage),
      error: () => this.useOwnReviews.set(false)
    });
  }
}
