import { Component, HostListener, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TripService } from '../../shared/services/trip.service';
import { Trip, TripDay } from '../../shared/models/trip.model';
import { HttpStatusCode } from '@angular/common/http';
import { bgImageUrl } from '../../shared/utils/image-url.util';
import { tripSlug, tripDetailPath } from '../../shared/utils/trip-slug.util';
import { splitLines, trackByIndex } from '../../shared/utils/text-lines.util';
import { SeoService } from '../../shared/services/seo.service';

interface TripImage { id: number; path: string; isCover: boolean; }

@Component({
    selector: 'app-trip-detail',
    imports: [CommonModule, RouterLink],
    template: `
    <div class="trip-detail-page">
    
      <!-- Loading -->
      @if (loading) {
        <div class="text-center py-5">
          <div class="spinner-border text-primary"></div>
        </div>
      }
    
      <!-- Error -->
      @if (error) {
        <div class="container py-5 text-center">
          <p class="text-danger">{{ error }}</p>
          <a routerLink="/trips" class="btn btn-outline-primary btn-sm">Atpakaļ uz ceļojumiem</a>
        </div>
      }
    
      <!-- Content -->
      @if (!loading && trip) {
        <!-- Hero image -->
        <div class="trip-hero" [style.backgroundImage]="bgImageUrl(heroImage, imageBase)">
          <div class="trip-hero-overlay">
            <div class="container">
              <a routerLink="/trips" class="back-link">&#8592; Visi ceļojumi</a>
              <h1 class="trip-hero-title">{{ trip.name }}</h1>
              <div class="trip-hero-meta">
                <span class="meta-chip">{{ trip.startDate | date:'dd.MM.yyyy' }} &ndash; {{ trip.endDate | date:'dd.MM.yyyy' }}</span>
                <span class="meta-chip">{{ durationDays }} dienas</span>
                <span class="meta-chip spots" [class.few-spots]="trip.availableSpots <= 3">
                  {{ trip.availableSpots > 0 ? 'Brīvas vietas: ' + trip.availableSpots : 'Nav brīvu vietu' }}
                </span>
              </div>
            </div>
          </div>
        </div>
        <div class="container py-5">
          <div class="row g-5">
            <!-- ── Left column ── -->
            <div class="col-lg-8 order-2 order-lg-1">
              <!-- Ko mēs piedzīvosim / description -->
              @if (trip.description) {
                <section class="detail-section">
                  <h3 class="detail-heading">Ko mēs piedzīvosim</h3>
                  <div class="detail-text">
                    @for (line of splitLines(trip.description); track $index) {
                      <p>{{ line || ' ' }}</p>
                    }
                  </div>
                </section>
              }
              <!-- Itinerary days -->
              @if (itinerary.length > 0) {
                <section class="detail-section">
                  <h3 class="detail-heading">Dienas programma</h3>
                  @for (day of itinerary; track day) {
                    <div class="itinerary-day">
                      <div class="day-header">
                        <span class="day-badge">{{ day.dayNumber }}. diena</span>
                        @if (day.date) {
                          <span class="day-date">{{ day.date | date:'dd.MM.yyyy' }}</span>
                        }
                      </div>
                      <div class="day-body" [class.has-image]="day.imagePath">
                        <div class="day-desc">
                          @for (line of splitLines(day.description); track $index) {
                            <p>{{ line || ' ' }}</p>
                          }
                        </div>
                        @if (day.imagePath) {
                          <img [src]="imageBase + day.imagePath"
                            [alt]="'Diena ' + day.dayNumber"
                            class="day-img"
                            (click)="openLightbox(day.imagePath!)" />
                        }
                      </div>
                    </div>
                  }
                </section>
              }
              <!-- Price included / Extra charge -->
              @if (priceIncludedItems.length > 0 || extraChargeItems.length > 0) {
                <section class="detail-section">
                  @if (priceIncludedItems.length > 0) {
                    <div class="price-items-group">
                      <div class="price-group-label included-label">Iekļauts cenā</div>
                      <div class="price-chips-row">
                        @for (item of priceIncludedItems; track item) {
                          <span class="price-chip included-chip">
                            <span class="chip-icon">✓</span>{{ item }}
                          </span>
                        }
                      </div>
                    </div>
                  }
                  @if (extraChargeItems.length > 0) {
                    <div class="price-items-group extra-group">
                      <div class="price-group-label extra-label">Papildus izmaksas</div>
                      <div class="price-chips-row">
                        @for (item of extraChargeItems; track item) {
                          <span class="price-chip extra-chip">
                            <span class="chip-icon">✕</span>{{ item }}
                          </span>
                        }
                      </div>
                    </div>
                  }
                </section>
              }
              <!-- Flight schedule -->
              @if (flightSchedules.length > 0) {
                <section class="detail-section">
                  <h3 class="detail-heading">Lidojumu datumi un laiki</h3>
                  <div class="flight-schedule-list">
                    @for (entry of flightSchedules; track entry) {
                      <p class="flight-entry">{{ entry }}</p>
                    }
                  </div>
                </section>
              }
              <!-- Payment info -->
              @if (trip.paymentInfo) {
                <section class="detail-section">
                  <h3 class="detail-heading">Apmaksas kārtība</h3>
                  <p class="detail-text">{{ trip.paymentInfo }}</p>
                </section>
              }
              <!-- Image gallery (non-cover images) -->
              @if (galleryImages.length > 0) {
                <section class="detail-section">
                  <h3 class="detail-heading">Foto galerija</h3>
                  <div class="gallery-grid">
                    @for (img of galleryImages; track img; let i = $index) {
                      <img
                        [src]="imageBase + img.path"
                        [alt]="trip.name"
                        class="gallery-img"
                        (click)="openLightbox(img.path, i)"
                        />
                    }
                  </div>
                </section>
              }
            </div>
            <!-- booking card  -->
            <div class="col-lg-4 order-1 order-lg-2">
              <div class="booking-card">
                <div class="booking-price">
                  <span class="price-label">Cena </span>
                  <span class="price-value">&euro;{{ (trip.priceCents / 100) | number:'1.0-0' }}</span>
                  <span class="price-per"> personai</span>
                </div>
                <ul class="booking-info-list">
                  <li>
                    <span><strong>Brīvas vietas: </strong>
                    <span [class.text-danger]="trip.availableSpots <= 3">{{ trip.availableSpots }}</span>
                  </span>
                </li>
                <li>
                  <span><strong>Sākums:</strong> {{ trip.startDate | date:'dd.MM.yyyy' }}</span>
                </li>
                <li>
                  <span><strong>Beigas:</strong> {{ trip.endDate | date:'dd.MM.yyyy' }}</span>
                </li>
                <li>
                  <span><strong>Ilgums:</strong> {{ durationDays }} dienas</span>
                </li>
                @if (trip.airlineCompany) {
                  <li>
                    <span><strong>Aviosabiedrība:</strong> {{ trip.airlineCompany }}</span>
                  </li>
                }
                @if (trip.includedBaggageSize) {
                  <li>
                    <span><strong>Cenā iekļautā bagāža:</strong> {{ trip.includedBaggageSize }}</span>
                  </li>
                }
                @if (trip.groupSize) {
                  <li>
                    <span><strong>Dalībnieku skaits:</strong> {{ trip.groupSize }}</span>
                  </li>
                }
                @if (trip.transportationType) {
                  <li>
                    <span><strong>Pārvietošanās:</strong> {{ trip.transportationType }}</span>
                  </li>
                }
                @if (trip.accommodation) {
                  <li>
                    <span><strong>Naktsmītnes:</strong> {{ trip.accommodation }}</span>
                  </li>
                }
              </ul>
              @if (trip.availableSpots > 0) {
                <a
                  [routerLink]="['/registration', trip.id]"
                class="btn btn-book w-100">Pieteikties</a>
              }
              @if (trip.availableSpots === 0) {
                <button class="btn btn-book w-100" disabled>Pilns</button>
              }
            </div>
          </div>
        </div>
      </div>
    }
    
    <!-- Lightbox -->
    @if (lightboxSrc) {
      <div class="lightbox" (click)="closeLightbox()">
        <img [src]="imageBase + lightboxSrc" class="lightbox-img" (click)="$event.stopPropagation()" />
        <button class="lightbox-close" (click)="closeLightbox()">&#x2715;</button>
        @if (lightboxIndex !== null && galleryImages.length > 1) {
          <button
            class="lightbox-nav lightbox-prev"
            (click)="lightboxPrev(); $event.stopPropagation()">
            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="15 18 9 12 15 6"/>
            </svg>
          </button>
        }
        @if (lightboxIndex !== null && galleryImages.length > 1) {
          <button
            class="lightbox-nav lightbox-next"
            (click)="lightboxNext(); $event.stopPropagation()">
            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </button>
        }
      </div>
    }
    
    </div>
    `,
    changeDetection: ChangeDetectionStrategy.Eager,
    styles: [`
    .trip-detail-page {
      min-height: 100vh;
      background: #f8f9fc;
    }

    /* Hero */
    .trip-hero {
      height: 420px;
      background-size: cover;
      background-position: center;
      background-color: #aa7252;
      position: relative;
    }

    .trip-hero-overlay {
      height: 100%;
      /* background: linear-gradient(to bottom, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0.65) 100%); */
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      padding-bottom: 40px;
    }

    .back-link {
      color: rgba(255,255,255,0.8);
      font-size: 0.85rem;
      text-decoration: none;
      display: inline-block;
      margin-bottom: 12px;
    }

    .back-link:hover { color: #fff; }

    .trip-hero-title {
      color: #fff;
      font-size: 2.4rem;
      font-weight: 700;
      margin: 0 0 14px;
      text-shadow: 0 2px 8px rgba(0,0,0,0.4);
    }

    .trip-hero-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .meta-chip {
      background: rgba(255,255,255,0.18);
      color: #fff;
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 0.85rem;
      backdrop-filter: blur(4px);
    }

    .meta-chip.few-spots { background: rgba(220,53,69,0.6); }

    /* Sections */
    .detail-section { margin-bottom: 40px; }

    .detail-heading {
      font-size: 1.25rem;
      font-weight: 700;
      color: #aa7252;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 2px solid #e8eef8;
    }

    .detail-text {
      color: #444;
      line-height: 1.8;
    }

    .detail-text p {
      margin: 0;
    }

    /* Flight schedule */
    .flight-schedule-list { display: flex; flex-direction: column; gap: 6px; }

    .flight-entry {
      margin: 0;
      color: #333;
      font-size: 0.97rem;
      line-height: 1.6;
      padding: 8px 14px;
      background: #f4f6fb;
      border-left: 3px solid #aa7252;
      border-radius: 0 6px 6px 0;
    }

    /* Itinerary */
    .itinerary-day {
      margin-bottom: 24px;
      border: 1.5px solid #e0e8f5;
      border-radius: 10px;
      overflow: hidden;
    }

    .day-header {
      background: #aa7252;
      padding: 10px 16px;
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .day-badge {
      color: #fff;
      font-weight: 700;
      font-size: 0.92rem;
    }

    .day-date {
      color: rgba(255,255,255,0.75);
      font-size: 0.85rem;
    }

    .day-body {
      padding: 14px 16px;
      background: #f8faff;
    }

    .day-body.has-image {
      display: grid;
      grid-template-columns: 1fr 320px;
      gap: 16px;
      align-items: start;
    }

    .day-desc {
      color: #444;
      line-height: 1.7;
    }

    .day-desc p {
      margin: 0;
    }

    .day-img {
      width: 100%;
      border-radius: 8px;
      object-fit: cover;
      aspect-ratio: 4/3;
      cursor: pointer;
      transition: opacity 0.18s;
    }

    .day-img:hover { opacity: 0.88; }

    /* Price chips */
    .price-items-group { margin-bottom: 14px; }
    .price-items-group.extra-group { margin-bottom: 0; margin-top: 14px; border-top: 1px solid #f0f2f8; padding-top: 14px; }
    .price-group-label { font-weight: 700; font-size: 0.92rem; margin-bottom: 10px; }
    .included-label { color: #1a6e3a; }
    .extra-label { color: #a0540a; font-size: 0.82rem; }
    .price-chips-row { display: flex; flex-wrap: wrap; gap: 8px; }
    .price-chip { display: inline-flex; align-items: center; gap: 5px; padding: 5px 12px; border-radius: 20px; font-size: 0.88rem; }
    .included-chip { background: #f0faf4; border: 1.5px solid #b6e8c8; color: #1a4a2a; }
    .included-chip .chip-icon { color: #22a55a; font-weight: 700; }
    .extra-chip { background: #fff8f0; border: 1.5px solid #f5d9b0; color: #6b3a0a; font-size: 0.82rem; }
    .extra-chip .chip-icon { color: #e04040; font-weight: 700; }

    /* Gallery */
    .gallery-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 10px;
    }

    .gallery-img {
      width: 100%;
      aspect-ratio: 4/3;
      object-fit: cover;
      border-radius: 8px;
      cursor: pointer;
      transition: transform 0.18s, box-shadow 0.18s;
    }

    .gallery-img:hover {
      transform: scale(1.03);
      box-shadow: 0 4px 16px rgba(0,0,0,0.18);
    }

    /* Booking card */
    .booking-card {
      background: #fff;
      border-radius: 14px;
      padding: 28px;
      box-shadow: 0 4px 20px rgba(170, 114, 82, 0.1);
      position: sticky;
      top: 90px;
    }

    .booking-price {
      display: flex;
      align-items: baseline;
      gap: 6px;
      margin-bottom: 20px;
      flex-wrap: wrap;
    }

    .price-label { font-size: 0.8rem; color: #888; }
    .price-value { font-size: 2rem; font-weight: 700; color: #aa7252; }
    .price-per { font-size: 0.8rem; color: #888; }

    .booking-info-list {
      list-style: none;
      padding: 0;
      margin: 0 0 24px;
    }

    .booking-info-list li {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 8px 0;
      border-bottom: 1px solid #f0f2f8;
      font-size: 0.9rem;
      color: #444;
    }

    .booking-info-list li:last-child { border-bottom: none; }
    .info-icon { font-size: 1rem; min-width: 20px; }

    .btn-book {
      background: #e87722;
      color: #fff;
      border: none;
      border-radius: 8px;
      font-size: 1rem;
      font-weight: 600;
      padding: 12px;
      transition: background 0.18s;
    }

    .btn-book:hover:not(:disabled) { background: #cf6510; }
    .btn-book:disabled { background: #aaa; cursor: not-allowed; }

    /* Lightbox */
    .lightbox {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.88);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2000;
      cursor: pointer;
    }

    .lightbox-img {
      max-width: 90vw;
      max-height: 85vh;
      border-radius: 8px;
      cursor: default;
    }

    .lightbox-close {
      position: absolute;
      top: 20px;
      right: 28px;
      background: none;
      border: none;
      color: #fff;
      font-size: 2rem;
      cursor: pointer;
      line-height: 1;
    }

    .lightbox-nav {
      position: absolute;
      top: 50%;
      transform: translateY(-50%);
      background: rgba(255, 255, 255, 0.15);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      border: 1.5px solid rgba(255, 255, 255, 0.25);
      color: #fff;
      width: 56px;
      height: 56px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      z-index: 2001;
      transition:
        background 0.35s cubic-bezier(0.4, 0, 0.2, 1),
        transform 0.35s cubic-bezier(0.4, 0, 0.2, 1),
        box-shadow 0.35s cubic-bezier(0.4, 0, 0.2, 1),
        border-color 0.35s cubic-bezier(0.4, 0, 0.2, 1);
    }

    .lightbox-nav svg {
      transition: transform 0.35s cubic-bezier(0.4, 0, 0.2, 1);
    }

    .lightbox-prev { left: 24px; }
    .lightbox-next { right: 24px; }

    .lightbox-prev:hover {
      background: rgba(255, 255, 255, 0.28);
      border-color: rgba(255, 255, 255, 0.65);
      transform: translateY(-50%) scale(1.13) translateX(-3px);
      box-shadow: 0 0 0 8px rgba(255, 255, 255, 0.07), 0 8px 32px rgba(0, 0, 0, 0.45);
    }

    .lightbox-next:hover {
      background: rgba(255, 255, 255, 0.28);
      border-color: rgba(255, 255, 255, 0.65);
      transform: translateY(-50%) scale(1.13) translateX(3px);
      box-shadow: 0 0 0 8px rgba(255, 255, 255, 0.07), 0 8px 32px rgba(0, 0, 0, 0.45);
    }

    .lightbox-nav:hover svg {
      transform: scale(1.15);
    }

    .lightbox-nav:active {
      transition-duration: 0.1s;
      transform: translateY(-50%) scale(0.93);
    }

    @media (max-width: 576px) {
      .lightbox-nav { width: 40px; height: 40px; }
      .lightbox-prev { left: 10px; }
      .lightbox-next { right: 10px; }
    }

    @media (max-width: 576px) {
      .day-body.has-image { grid-template-columns: 1fr; }
    }

    @media (min-width: 577px) and (max-width: 1199px) {
      .day-body.has-image { display: block; }
      .day-body.has-image .day-img {
        float: right;
        width: 200px;
        margin-left: 16px;
        margin-bottom: 8px;
      }
      .day-body.has-image::after { content: ''; display: table; clear: both; }
    }
  `]
})
export class TripDetailComponent implements OnInit, OnDestroy {
  trip: Trip | null = null;
  images: TripImage[] = [];
  heroImage: string | null = null;
  lightboxSrc: string | null = null;
  lightboxIndex: number | null = null;
  loading = true;
  error = '';
  itinerary: TripDay[] = [];
  flightSchedules: string[] = [];
  priceIncludedItems: string[] = [];
  extraChargeItems: string[] = [];
  readonly imageBase = '/images/';
  readonly bgImageUrl = bgImageUrl;
  readonly splitLines = splitLines;
  readonly trackByIndex = trackByIndex;

  constructor(private route: ActivatedRoute, private tripService: TripService, private seo: SeoService) {}

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    const slugParam = this.route.snapshot.paramMap.get('slug');

    if (idParam) {
      // Legacy /trip/:id link — still resolves, but canonical tag points to the slug URL.
      this.tripService.getTrip(idParam).subscribe({
        next: (trip) => this.onTripLoaded(trip),
        error: () => this.onTripError()
      });
    } else if (slugParam) {
      // Canonical /:slug URL — the slug is the only identifier, so it has to be
      // matched against every trip's computed slug (keep in sync with the
      // Node build script that generates prerender routes / sitemap.xml).
      this.tripService.getAllTrips().subscribe({
        next: (trips) => {
          const match = trips.find(t => tripSlug(t.name, t.startDate) === slugParam);
          match ? this.onTripLoaded(match) : this.onTripError();
        },
        error: () => this.onTripError()
      });
    } else {
      this.onTripError();
    }
  }

  private onTripLoaded(trip: Trip): void {
    this.trip = trip;
    this.loading = false;
    if (trip.itineraryJson) {
      try { this.itinerary = JSON.parse(trip.itineraryJson); } catch { /* ignore */ }
    }
    if (trip.flightScheduleJson) {
      try { this.flightSchedules = JSON.parse(trip.flightScheduleJson); } catch { /* ignore */ }
    }
    this.priceIncludedItems = trip.priceIncluded
      ? trip.priceIncluded.split('\n').map(s => s.replace(/^[•\-\*]\s*/, '').trim()).filter(s => s)
      : [];
    this.extraChargeItems = trip.extraCharge
      ? trip.extraCharge.split('\n').map(s => s.replace(/^[•\-\*]\s*/, '').trim()).filter(s => s)
      : [];

    this.updateSeo();

    this.tripService.getTripImages(trip.id).subscribe({
      next: (imgs) => { this.images = imgs; },
      error: () => {}
    });
    this.tripService.getCoverImage(trip.id).subscribe({
      // 204 No Content (no cover set yet) resolves with a null body.
      next: (cover) => { this.heroImage = cover?.path ?? null; this.updateSeo(); },
      error: () => { this.heroImage = null; this.updateSeo(); }
    });
  }

  private onTripError(): void {
    this.error = 'Ceļojums nav atrasts.';
    this.loading = false;
  }

  private formatDisplayDate(iso: string): string {
    const [y, m, d] = iso.split('-');
    return `${d}.${m}.${y}`;
  }

  private buildMetaDescription(trip: Trip): string {
    const dateRange = `${this.formatDisplayDate(trip.startDate)}–${this.formatDisplayDate(trip.endDate)}`;
    const price = `no €${Math.round(trip.priceCents / 100)}`;
    const base = (trip.description || `${trip.name} ceļojums.`).trim().replace(/\s+/g, ' ');
    const full = `${base} ${dateRange}, ${price}.`;
    return full.length > 160 ? full.slice(0, 157).trimEnd() + '...' : full;
  }

  private buildJsonLd(trip: Trip, canonicalUrl: string): object {
    const itineraryItems = this.itinerary.map((day, idx) => {
      const position = day.dayNumber ?? idx + 1;
      return {
        '@type': 'ListItem',
        position,
        name: `${position}. diena`,
        description: day.description
      };
    });

    return {
      '@context': 'https://schema.org',
      '@type': 'TouristTrip',
      name: trip.name,
      description: trip.description || undefined,
      url: canonicalUrl,
      image: this.heroImage ? this.seo.absoluteUrl(this.imageBase + this.heroImage) : undefined,
      startDate: trip.startDate,
      endDate: trip.endDate,
      provider: {
        '@type': 'TravelAgency',
        name: 'Brīva Diena',
        url: this.seo.siteUrl
      },
      offers: {
        '@type': 'Offer',
        price: (trip.priceCents / 100).toFixed(2),
        priceCurrency: trip.currency || 'EUR',
        availability: trip.availableSpots > 0 ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut',
        url: canonicalUrl
      },
      itinerary: itineraryItems.length > 0 ? {
        '@type': 'ItemList',
        itemListElement: itineraryItems
      } : undefined
    };
  }

  private updateSeo(): void {
    const trip = this.trip;
    if (!trip) return;

    const canonicalPath = tripDetailPath(trip.name, trip.startDate);
    const canonicalUrl = this.seo.absoluteUrl(canonicalPath);

    this.seo.update({
      title: `${trip.name} | ${this.formatDisplayDate(trip.startDate)}–${this.formatDisplayDate(trip.endDate)} | Brīva Diena`,
      description: this.buildMetaDescription(trip),
      canonicalUrl,
      image: this.heroImage ? this.seo.absoluteUrl(this.imageBase + this.heroImage) : undefined,
      type: 'website'
    });

    this.seo.setJsonLd(this.buildJsonLd(trip, canonicalUrl));
  }

  get durationDays(): number {
    if (!this.trip) return 0;
    const start = new Date(this.trip.startDate);
    const end = new Date(this.trip.endDate);
    return Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  }

  get galleryImages(): TripImage[] {
    return this.images.filter(img => !img.isCover);
  }

  openLightbox(path: string, galleryIndex?: number): void {
    this.lightboxSrc = path;
    this.lightboxIndex = galleryIndex ?? null;
  }

  closeLightbox(): void {
    this.lightboxSrc = null;
    this.lightboxIndex = null;
  }

  lightboxPrev(): void {
    if (this.lightboxIndex === null) return;
    const imgs = this.galleryImages;
    this.lightboxIndex = (this.lightboxIndex - 1 + imgs.length) % imgs.length;
    this.lightboxSrc = imgs[this.lightboxIndex].path;
  }

  lightboxNext(): void {
    if (this.lightboxIndex === null) return;
    const imgs = this.galleryImages;
    this.lightboxIndex = (this.lightboxIndex + 1) % imgs.length;
    this.lightboxSrc = imgs[this.lightboxIndex].path;
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(e: KeyboardEvent): void {
    if (!this.lightboxSrc) return;
    if (e.key === 'Escape') { this.closeLightbox(); }
    if (e.key === 'ArrowLeft') { this.lightboxPrev(); }
    if (e.key === 'ArrowRight') { this.lightboxNext(); }
  }

  ngOnDestroy(): void {
    this.seo.removeJsonLd();
  }
}
