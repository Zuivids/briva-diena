import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';

import { AdminStateService } from '../../shared/services/admin-state.service';
import { AboutImageService } from '../../shared/services/about-image.service';
import { SiteContentService } from '../../shared/services/site-content.service';
import { splitLines, trackByIndex } from '../../shared/utils/text-lines.util';

@Component({
    selector: 'app-about',
    imports: [],
    template: `
    <div class="about-page">
    
      <div class="container py-5">
        <h2 class="page-title mb-5">BRĪVA DIENA</h2>
    
        @for (t of sectionTexts; track t; let i = $index) {
          <div
            class="about-row"
            [class.reversed]="i === 1">
            <div class="about-row-text">
              @if (sectionTexts[i]) {
                <div class="about-para">
                  @for (line of splitLines(sectionTexts[i]); track $index) {
                    <p>{{ line || ' ' }}</p>
                  }
                </div>
              }
            </div>
            @if (slotImages[i]) {
              <div class="about-row-image">
                <img [src]="slotImages[i]" alt="Par mums" class="about-image" />
              </div>
            }
          </div>
        }
    
      </div>
    
    </div>
    `,
    changeDetection: ChangeDetectionStrategy.Eager,
    styles: [`
    .about-page { min-height: 60vh; }

    .page-title {
      color: #5C4033;
      font-weight: 700;
      text-align: center;
    }

    .about-row {
      display: flex;
      gap: 48px;
      align-items: center;
      margin-bottom: 64px;
      max-width: 1000px;
      margin-left: auto;
      margin-right: auto;
    }

    .about-row.reversed {
      flex-direction: row-reverse;
    }

    .about-row-text {
      flex: 1;
      min-width: 0;
    }

    .about-row-image {
      flex-shrink: 0;
      width: 340px;
      overflow: hidden;
      border-radius: 2px;
    }

    .about-para {
      font-size: 1.05rem;
      line-height: 1.8;
      color: #444;
      margin-bottom: 0;
    }

    .about-para p {
      margin: 0;
    }

    .about-image {
      width: 100%;
      object-fit: cover;
      box-shadow: 0 4px 20px rgba(0,0,0,0.12);
      display: block;
      transform: scale(1);
      filter: brightness(1);
      transition: transform 0.7s cubic-bezier(0.25, 0.46, 0.45, 0.94),
                  filter 0.7s ease,
                  box-shadow 0.7s ease;
    }

    .about-row-image:hover .about-image {
      transform: scale(1.06);
      filter: brightness(1.06);
      box-shadow: 0 16px 48px rgba(0,0,0,0.22);
    }

    @media (max-width: 768px) {
      .about-row,
      .about-row.reversed {
        flex-direction: column;
        gap: 24px;
      }
      .about-row-image {
        width: 100%;
      }
    }
  `]
})
export class AboutComponent implements OnInit {
  readonly splitLines = splitLines;
  readonly trackByIndex = trackByIndex;
  sectionTexts: string[] = ['', '', ''];
  slotImages: (string | null)[] = [null, null, null];

  constructor(
    private adminState: AdminStateService,
    private aboutImageService: AboutImageService,
    private siteContentService: SiteContentService
  ) {}

  ngOnInit(): void {
    this.siteContentService.get('about_page_content').subscribe({
      next: (res) => {
        const parts = res.value.split('\n\n');
        this.sectionTexts = [parts[0] ?? '', parts[1] ?? '', parts[2] ?? ''];
        this.adminState.aboutPageContent$.next(res.value);
      },
      error: () => {
        const content = this.adminState.aboutPageContent$.value;
        const parts = content.split('\n\n');
        this.sectionTexts = [parts[0] ?? '', parts[1] ?? '', parts[2] ?? ''];
      }
    });
    this.aboutImageService.getImages().subscribe({
      next: (imgs) => {
        const slots: (string | null)[] = [null, null, null];
        imgs.forEach(img => { if (img.slotIndex >= 0 && img.slotIndex <= 2) slots[img.slotIndex] = '/images/' + img.path; });
        this.slotImages = slots;
      },
      error: () => { this.slotImages = [null, null, null]; }
    });
  }
}
