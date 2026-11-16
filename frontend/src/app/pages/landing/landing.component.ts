import { Component, OnInit, AfterViewInit, OnDestroy, Inject, PLATFORM_ID, DOCUMENT, ChangeDetectionStrategy, signal } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AdminStateService } from '../../shared/services/admin-state.service';
import { TripService } from '../../shared/services/trip.service';
import { InstagramService } from '../../shared/services/instagram.service';
import { HeroImageService } from '../../shared/services/hero-image.service';
import { SiteContentService } from '../../shared/services/site-content.service';
import { SplashService } from '../../shared/services/splash.service';
import { Trip } from '../../shared/models/trip.model';
import { Observable, of, forkJoin } from 'rxjs';
import { catchError, switchMap, map } from 'rxjs/operators';
import { NewsletterSignupModalComponent } from '../../shared/components/newsletter-signup-modal/newsletter-signup-modal.component';
import { GoogleReviewsComponent } from '../../shared/components/google-reviews/google-reviews.component';
import { GoogleReviewsService } from '../../shared/services/google-reviews.service';
import { FutureTripsCardService } from '../../shared/services/future-trips-card.service';
import { bgImageUrl } from '../../shared/utils/image-url.util';
import { splitLines, trackByIndex } from '../../shared/utils/text-lines.util';
import { tripDetailPath } from '../../shared/utils/trip-slug.util';
import { SeoService } from '../../shared/services/seo.service';

@Component({
    selector: 'app-landing',
    imports: [CommonModule, RouterLink, NewsletterSignupModalComponent, GoogleReviewsComponent],
    template: `
    <div class="landing-page">
    
      <!-- Hero Section -->
      <section class="hero-section">
        @if (heroImageLoaded) {
          <img [src]="(adminState.heroImageSrc$ | async) || 'landing_page_image.png'" alt="Hero image" class="hero-image" />
        }
        <div class="hero-overlay" [style.background]="heroOverlayBg"></div>
        <div class="hero-text" [ngStyle]="heroTextPositionStyle">
          <h1
            [style.fontFamily]="heroTextFont"
            [style.fontWeight]="heroTextBold ? 700 : 400"
            [style.fontSize]="heroFontSizeStyle">
            {{ heroTextContent }}
          </h1>
        </div>
      </section>
    
      <!-- TOP Trips Section -->
      <section class="featured-trips py-5">
        <div class="container">
          <h2 class="section-title mb-4">GAIDĀMIE CEĻOJUMI</h2>
    
          @if (topTrips.length > 0 || futureCardEnabled) {
            <div class="row g-4 mb-4" [class.justify-content-center]="gaidamieCardCount < 3">
              @for (trip of topTrips; track trip) {
                <div class="col-md-4">
                  <a [routerLink]="tripDetailPath(trip.name, trip.startDate)" class="trip-card-link">
                    <div class="trip-card">
                      <div class="trip-card-img" [style.backgroundImage]="bgImageUrl(coverMapTop[trip.id])" [class.no-cover]="!coverMapTop[trip.id]">
                        @if (trip.availableSpots === 0) {
                          <div class="soldout-overlay">Izpārdots</div>
                        }
                      </div>
                      <div class="trip-card-body">
                        <h2 class="trip-title">{{ trip.name }}</h2>
                        <p class="trip-dates mb-2">
                          {{ trip.startDate | date:'dd.MM.yyyy' }} &ndash; {{ trip.endDate | date:'dd.MM.yyyy' }}
                        </p>
                        <p class="trip-spots mb-2">Brīvās vietas: <strong>{{ trip.availableSpots }}</strong></p>
                        <div class="trip-footer">
                          <span class="trip-price">&#8364;{{ (trip.priceCents / 100) | number:'1.0-0' }}</span>
                          <div class="trip-actions">
                            <button type="button" class="btn btn-sm btn-outline-secondary" (click)="$event.preventDefault(); $event.stopPropagation(); goToTrip(trip)">Apskatīt</button>
                            <button type="button" class="btn btn-sm btn-register-sm" (click)="$event.preventDefault(); $event.stopPropagation(); goToRegistration(trip)">Pieteikties</button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </a>
                </div>
              }
              <!-- Future trips teaser card -->
              @if (futureCardEnabled) {
                <div class="col-md-4">
                  <div class="trip-card">
                    <div class="trip-card-img" [style.backgroundImage]="bgImageUrl(futureCardImagePath)" [class.no-cover]="!futureCardImagePath"></div>
                    <div class="trip-card-body">
                      <h2 class="trip-title">{{ futureCardTitle }}</h2>
                      <div class="trip-footer future-footer">
                        <div class="trip-actions">
                          <a routerLink="/jaunumi-par-celojumiem" class="btn btn-sm btn-outline-secondary">Apskatīt</a>
                          <button type="button" class="btn btn-sm btn-register-sm" (click)="futureModalOpen = true">Pieteikties</button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              }
            </div>
          }
          @if (topTrips.length === 0 && !futureCardEnabled && !topLoading) {
            <p class="text-muted">Šobrīd nav izvēlētu "Gaidāmie ceļojumi".</p>
          }
    
          <div class="text-center mt-2">
            <a routerLink="/trips" class="btn btn-primary btn-lg">Apskatīt visus</a>
          </div>
        </div>
      </section>
    
      <!-- About Section -->
      <section class="about-section py-5 bg-light">
        <div class="container">
          <h2 class="section-title">KAS IR BRĪVA DIENA?</h2>
          <div class="about-text">
            @for (line of splitLines(adminState.aboutText$ | async); track $index) {
              <p>{{ line || ' ' }}</p>
            }
          </div>
        </div>
      </section>
    
      <!-- Last Chance Section -->
      @if (lastChanceTrips.length > 0) {
        <section class="last-chance-section py-5">
          <div class="container">
            <h2 class="section-title mb-4">PĒDĒJĀ IESPĒJA</h2>
            <div class="row g-4 mb-4">
              @for (trip of lastChanceTrips; track trip) {
                <div class="col-md-4">
                  <a [routerLink]="tripDetailPath(trip.name, trip.startDate)" class="trip-card-link">
                    <div class="trip-card">
                      <div class="trip-card-img" [style.backgroundImage]="bgImageUrl(coverMapLastChance[trip.id])" [class.no-cover]="!coverMapLastChance[trip.id]">
                        @if (trip.availableSpots === 0) {
                          <div class="soldout-overlay">Izpārdots</div>
                        }
                      </div>
                      <div class="trip-card-body">
                        <h2 class="trip-title">{{ trip.name }}</h2>
                        <p class="trip-dates small mb-2">
                          {{ trip.startDate | date:'dd.MM.yyyy' }} &ndash; {{ trip.endDate | date:'dd.MM.yyyy' }}
                        </p>
                        <p class="trip-spots small mb-2">Brīvās vietas: <strong>{{ trip.availableSpots }}</strong></p>
                        @if (trip.description) {
                          <p class="trip-desc small text-muted">{{ trip.description }}</p>
                        }
                        <div class="trip-footer">
                          <span class="trip-price">&#8364;{{ (trip.priceCents / 100) | number:'1.0-0' }}</span>
                          <div class="trip-actions">
                            <button type="button" class="btn btn-sm btn-outline-secondary" (click)="$event.preventDefault(); $event.stopPropagation(); goToTrip(trip)">Apskatīt</button>
                            <button type="button" class="btn btn-sm btn-register-sm" (click)="$event.preventDefault(); $event.stopPropagation(); goToRegistration(trip)">Pieteikties</button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </a>
                </div>
              }
            </div>
          </div>
        </section>
      }
    
      <!-- Instagram Section -->
      @if (instagramUrls.length > 0) {
        <section class="instagram-section py-5 bg-light">
          <div class="container">
            <h2 class="section-title mb-4">IESKATIES</h2>
            <div class="instagram-scroll">
              @for (url of instagramUrls; track url) {
                <div class="instagram-item">
                  <blockquote
                    class="instagram-media"
                    [attr.data-instgrm-permalink]="url"
                    data-instgrm-version="14"
                    style="background:#FFF;border:0;border-radius:3px;box-shadow:0 0 1px 0 rgba(0,0,0,.5),0 1px 10px 0 rgba(0,0,0,.15);margin:0;max-width:320px;min-width:280px;padding:0;width:100%;">
                  </blockquote>
                </div>
              }
            </div>
            <div class="text-center mt-4">
              <a href="https://www.instagram.com/briva.diena/" target="_blank" rel="noopener noreferrer" class="btn btn-outline-dark">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16" class="me-2" style="vertical-align:-2px">
                  <path d="M8 0C5.829 0 5.556.01 4.703.048 3.85.088 3.269.222 2.76.42a3.9 3.9 0 0 0-1.417.923A3.9 3.9 0 0 0 .42 2.76C.222 3.268.087 3.85.048 4.7.01 5.555 0 5.827 0 8.001c0 2.172.01 2.444.048 3.297.04.852.174 1.433.372 1.942.205.526.478.972.923 1.417.444.445.89.719 1.416.923.51.198 1.09.333 1.942.372C5.555 15.99 5.827 16 8 16s2.444-.01 3.298-.048c.851-.04 1.434-.174 1.943-.372a3.9 3.9 0 0 0 1.416-.923c.445-.445.718-.891.923-1.417.197-.509.332-1.09.372-1.942C15.99 10.445 16 10.173 16 8s-.01-2.445-.048-3.299c-.04-.851-.175-1.433-.372-1.941a3.9 3.9 0 0 0-.923-1.417A3.9 3.9 0 0 0 13.24.42c-.51-.198-1.092-.333-1.943-.372C10.443.01 10.172 0 7.998 0zm.003 1.44c2.136 0 2.389.009 3.233.048.778.036 1.203.166 1.485.276.373.145.64.319.92.599s.453.546.598.92c.11.281.24.706.275 1.485.039.843.047 1.096.047 3.231s-.008 2.389-.047 3.232c-.035.778-.166 1.203-.275 1.485a2.47 2.47 0 0 1-.599.919c-.28.28-.546.453-.92.598-.28.11-.706.241-1.485.276-.843.038-1.096.047-3.232.047s-2.39-.009-3.233-.047c-.778-.036-1.203-.166-1.484-.276a2.47 2.47 0 0 1-.92-.598 2.47 2.47 0 0 1-.6-.92c-.109-.281-.24-.706-.275-1.485C1.449 10.39 1.44 10.136 1.44 8s.009-2.389.047-3.232c.036-.778.166-1.203.276-1.485.145-.373.319-.64.599-.92s.546-.453.92-.598c.282-.11.706-.24 1.485-.276.842-.038 1.096-.047 3.232-.047z"/>
                  <path d="M8 3.892a4.108 4.108 0 1 0 0 8.216 4.108 4.108 0 0 0 0-8.216zm0 6.775a2.667 2.667 0 1 1 0-5.334 2.667 2.667 0 0 1 0 5.334zm5.23-6.937a.96.96 0 1 1-1.92 0 .96.96 0 0 1 1.92 0z"/>
                </svg>
                Pieseko!
              </a>
            </div>
          </div>
        </section>
      }
    
      <!-- Reviews Section -->
      <section class="reviews-section py-5">
        <div class="container">
          <h2 class="section-title mb-5">ATSAUKSMES</h2>
          <!-- The Elfsight widget, unless our own Google reviews are switched on for the landing page in the admin panel -->
          @if (useOwnReviews() === true) {
            <app-google-reviews mode="preview" />
          } @else if (useOwnReviews() === false) {
            <div class="elfsight-app-6601583c-d804-470b-9bd7-9fc8d21ba0c3" data-elfsight-app-lazy></div>
          }
        </div>
      </section>
    
    </div>
    
    <app-newsletter-signup-modal [open]="futureModalOpen" (closed)="futureModalOpen = false"></app-newsletter-signup-modal>
    
    `,
    changeDetection: ChangeDetectionStrategy.Eager,
    styles: [`
    .landing-page { min-height: 100vh; }

    .hero-section { position: relative; width: 100%; overflow: hidden; }
    .hero-image { width: 100%; height: auto; max-height: 40vh; display: block; object-fit: cover; }
    .hero-overlay { position: absolute; inset: 0; pointer-events: none; }
    .hero-text {
      position: absolute; top: 50%;
    }
    .hero-text h1 {
      color: #fff; font-weight: 700;
      text-shadow: 0 2px 12px rgba(0,0,0,0.45); margin: 0; line-height: 1.2;
      white-space: nowrap;
    }

    .section-title { color: #5C4033;text-align: center; font-weight: 700; }

    .trip-card-link {
      display: block;
      text-decoration: none;
      color: inherit;
      height: 100%;
    }
    .trip-card-link:hover { color: inherit; }

    .trip-card {
      border: 1px solid #e8ebf4; border-radius: 0; height: 100%;
      background: #fff; box-shadow: 0 2px 10px rgba(0,0,0,0.06);
      transition: transform 0.18s, box-shadow 0.18s;
      overflow: hidden;
    }
    .trip-card:hover { transform: translateY(-3px); box-shadow: 0 6px 20px rgba(0,0,0,0.1); }
    .trip-card-img {
      width: 100%;
      height: 170px;
      background-size: cover;
      background-position: center;
      background-color: #e8eef8;
      position: relative;
    }
    .spots-badge {
      position: absolute;
      top: 10px;
      left: 10px;
      background: rgba(0, 0, 0, 0.55);
      color: #fff;
      font-size: 0.75rem;
      font-weight: 600;
      padding: 3px 10px;
      border-radius: 20px;
      backdrop-filter: blur(4px);
      letter-spacing: 0.01em;
    }
    .trip-card-img.no-cover {
      background-image: linear-gradient(135deg, #c8d6f0 0%, #e8eef8 100%);
    }
    .soldout-overlay {
      position: absolute;
      inset: 0;
      background: rgba(0, 0, 0, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      font-size: 1.3rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .trip-card-body { padding: 20px; }
    .trip-title { font-weight: 600; margin-bottom: 4px; }
    .trip-dates { color: #666; }
    .trip-spots { color: #666; margin-bottom: 8px !important; }
    .trip-footer { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; }
    .trip-footer.future-footer { justify-content: flex-end; }
    .trip-price { font-size: 2rem; font-weight: 700; color: #e87722; }
    .trip-actions { display: flex; gap: 6px; }
    .btn-register-sm {
      background: #e87722; color: #fff; border: none;
      border-radius: 6px; font-size: 0.8rem; font-weight: 500; padding: 4px 12px;
    }
    .btn-register-sm:hover { background: #cf6510; color: #fff; }

    .about-text { font-size: 1.05rem; line-height: 1.7; color: #444; }
    .about-text p { margin: 0; }

    .instagram-scroll {
      display: flex;
      gap: 20px;
      overflow-x: auto;
      padding-bottom: 12px;
      scroll-snap-type: x mandatory;
    }
    .instagram-scroll::-webkit-scrollbar { height: 4px; }
    .instagram-scroll::-webkit-scrollbar-thumb { background: #c0c8e0; border-radius: 4px; }

    .instagram-item {
      flex-shrink: 0;
      width: 320px;
      scroll-snap-align: start;
    }

  `]
})
export class LandingComponent implements OnInit, AfterViewInit, OnDestroy {
  readonly bgImageUrl = bgImageUrl;
  /** null until the admin's choice has loaded; false shows the Elfsight widget. */
  readonly useOwnReviews = signal<boolean | null>(null);
  readonly splitLines = splitLines;
  readonly trackByIndex = trackByIndex;
  readonly tripDetailPath = tripDetailPath;

  heroImageLoaded = false;
  heroOverlayBg = 'none';
  heroTextContent = 'Mazas grupas \u2013 lieli iespaidi';
  heroTextFont = 'inherit';
  heroTextBold = true;
  heroTextSize = 32;
  heroTextPosition = 'left';
  topTrips: Trip[] = [];
  lastChanceTrips: Trip[] = [];
  coverMapTop: Record<string, string> = {};
  coverMapLastChance: Record<string, string> = {};
  topLoading = true;
  lastChanceLoading = true;
  instagramUrls: string[] = [];
  futureCardEnabled = false;
  futureCardTitle = 'Uzzini par jaunākiem ceļojumiem 2027';
  futureCardImagePath = '';
  futureModalOpen = false;

  get gaidamieCardCount(): number {
    return this.topTrips.length + (this.futureCardEnabled ? 1 : 0);
  }

  constructor(
    public adminState: AdminStateService,
    private tripService: TripService,
    private instagramService: InstagramService,
    private heroImageService: HeroImageService,
    private siteContentService: SiteContentService,
    private futureTripsCardService: FutureTripsCardService,
    private splashService: SplashService,
    @Inject(DOCUMENT) private document: Document,
    @Inject(PLATFORM_ID) private platformId: Object,
    private seo: SeoService,
    private router: Router,
    private googleReviewsService: GoogleReviewsService
  ) {}

  goToTrip(trip: Trip): void {
    this.router.navigateByUrl(tripDetailPath(trip.name, trip.startDate));
  }

  goToRegistration(trip: Trip): void {
    this.router.navigate(['/registration', trip.id]);
  }

  ngOnInit(): void {
    this.googleReviewsService.display().subscribe({
      next: (display) => this.useOwnReviews.set(display.landing),
      error: () => this.useOwnReviews.set(false)
    });
    this.seo.update({
      title: 'Brīva Diena – Ceļojumi, kas iedvesmo',
      description: 'Brīva Diena organizē nelielu grupu ceļojumus uz iedvesmojošiem galamērķiem visā pasaulē.',
      canonicalUrl: this.seo.absoluteUrl('/')
    });
    this.heroImageService.getHeroImage().subscribe({
      next: (res) => {
        if (res.path) {
          this.adminState.heroImageSrc$.next('/images/' + res.path);
        }
        const opacity = res.overlayOpacity ?? 0;
        if (opacity < 0) {
          this.heroOverlayBg = `rgba(0,0,0,${Math.abs(opacity) / 100})`;
        } else if (opacity > 0) {
          this.heroOverlayBg = `rgba(255,255,255,${opacity / 100})`;
        } else {
          this.heroOverlayBg = 'none';
        }
        this.heroTextContent = res.textContent || 'Mazas grupas \u2013 lieli iespaidi';
        this.heroTextFont = res.textFont || 'inherit';
        this.heroTextBold = res.textBold ?? true;
        this.heroTextSize = res.textSize || 32;
        this.heroTextPosition = res.textPosition || 'left';
        const fontNames = (res.googleFonts || '').split(',').map((f: string) => f.trim()).filter(Boolean);
        this.loadGoogleFonts(fontNames);
        this.heroImageLoaded = true;
      },
      error: () => { this.heroImageLoaded = true; }
    });
    this.siteContentService.get('about_text').subscribe({
      next: (res) => { this.adminState.aboutText$.next(res.value); },
      error: () => {}
    });
    this.futureTripsCardService.get().subscribe({
      next: (res) => {
        this.futureCardEnabled = res.enabled;
        if (res.title) this.futureCardTitle = res.title;
        this.futureCardImagePath = res.imagePath || '';
      },
      error: () => {}
    });
    forkJoin([this.loadSection('TOP'), this.loadSection('LAST_CHANCE')])
      .subscribe(() => this.splashService.markReady());
    this.adminState.instagramPostUrls$.subscribe(urls => {
      this.instagramUrls = urls;
      setTimeout(() => this.processInstagramEmbeds(), 200);
    });
    this.instagramService.getAll().subscribe({
      next: (posts) => {
        const urls = posts.map(p => p.url);
        this.adminState.instagramPostUrls$.next(urls);
      },
      error: () => {}
    });
  }

  ngOnDestroy(): void {}

  get heroFontSizeStyle(): string {
    // Scale proportionally with viewport width; cap at admin-set size
    // Assumes the design reference width is ~1400px
    const vw = +(this.heroTextSize / 14).toFixed(2);
    return `clamp(0.75rem, ${vw}vw, ${this.heroTextSize}px)`;
  }

  get heroTextPositionStyle(): { [key: string]: string } {
    switch (this.heroTextPosition) {
      case 'center':
        return { left: '50%', right: 'auto', transform: 'translate(-50%, -50%)', width: '100%', textAlign: 'center', padding: '0 2rem' };
      case 'right':
        return { left: 'auto', right: '0', transform: 'translateY(-50%)', textAlign: 'right', padding: '0 2rem' };
      default:
        return { left: '0', right: 'auto', transform: 'translateY(-50%)', textAlign: 'left', padding: '0 2rem' };
    }
  }

  private loadGoogleFonts(fontNames: string[]): void {
    fontNames.forEach(name => {
      const encoded = name.replace(/\s+/g, '+');
      const href = `https://fonts.googleapis.com/css2?family=${encoded}:wght@400;700&display=swap`;
      if (!this.document.querySelector(`link[href="${href}"]`)) {
        const link = this.document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        this.document.head.appendChild(link);
      }
    });
  }

  ngAfterViewInit(): void {
    this.processInstagramEmbeds();
  }

  private processInstagramEmbeds(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.instagramUrls.length === 0) return;
    const win = window as any;
    if (win.instgrm) {
      win.instgrm.Embeds.process();
    } else if (!this.document.getElementById('instagram-embed-js')) {
      const script = this.document.createElement('script');
      script.id = 'instagram-embed-js';
      script.src = 'https://www.instagram.com/embed.js';
      script.async = true;
      this.document.body.appendChild(script);
    }
  }

  private preloadImage(src: string): Observable<void> {
    return new Observable(observer => {
      const img = new Image();
      img.onload = () => { observer.next(); observer.complete(); };
      img.onerror = () => { observer.next(); observer.complete(); };
      img.src = src;
    });
  }

  private loadSection(section: 'TOP' | 'LAST_CHANCE'): Observable<void> {
    return this.tripService.getLandingTrips(section).pipe(
      switchMap(trips => {
        if (section === 'TOP') {
          this.topTrips = trips;
          this.topLoading = false;
        } else {
          this.lastChanceTrips = trips;
          this.lastChanceLoading = false;
        }
        if (trips.length === 0) return of(undefined as void);
        const imageLoads = trips.map(t =>
          this.tripService.getCoverImage(t.id).pipe(
            catchError(() => of(null)),
            switchMap(r => {
              if (r) {
                if (section === 'TOP') this.coverMapTop = { ...this.coverMapTop, [t.id]: r.path };
                else this.coverMapLastChance = { ...this.coverMapLastChance, [t.id]: r.path };
                return this.preloadImage('/images/' + r.path);
              }
              return of(undefined as void);
            })
          )
        );
        return forkJoin(imageLoads).pipe(map(() => undefined as void));
      }),
      catchError(() => {
        if (section === 'TOP') this.topLoading = false;
        else this.lastChanceLoading = false;
        return of(undefined as void);
      })
    );
  }

}

