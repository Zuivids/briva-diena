import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';

import { FaqService } from '../../shared/services/faq.service';
import { FaqItem } from '../../shared/models/faq.model';

@Component({
    selector: 'app-faq',
    imports: [],
    template: `
    <div class="faq-page">
    
      <div class="container py-5">
        <h2 class="page-title mb-4">BIEŽĀK UZDOTIE JAUTĀJUMI</h2>
        <div class="faq-list mx-auto">
          @if (faqItems.length === 0) {
            <div class="text-muted text-center py-5">
              Šobrīd nav pievienotu jautājumu.
            </div>
          }
          @for (item of faqItems; track item; let i = $index) {
            <div class="faq-item" [class.open]="openIndex === i">
              <button class="faq-question" (click)="toggle(i)">
                <span>{{ item.question }}</span>
                <span class="faq-icon">{{ openIndex === i ? '−' : '+' }}</span>
              </button>
              @if (openIndex === i) {
                <div class="faq-answer">
                  {{ item.answer }}
                </div>
              }
            </div>
          }
        </div>
      </div>
    
    </div>
    `,
    changeDetection: ChangeDetectionStrategy.Eager,
    styles: [`
    .faq-page { min-height: 60vh; }

    .page-title {
      color: #5C4033;
      font-weight: 700;
      text-align: center;
    }

    .faq-list {
      max-width: 760px;
    }

    .faq-item {
      border: 1px solid #e0e4ef;
      border-radius: 10px;
      margin-bottom: 12px;
      overflow: hidden;
      background: #fff;
      box-shadow: 0 1px 4px rgba(0,0,0,0.05);
    }

    .faq-question {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 18px 22px;
      background: none;
      border: none;
      text-align: left;
      font-size: 1rem;
      font-weight: 600;
      color: #1a1a2e;
      cursor: pointer;
      transition: background 0.15s;
    }

    .faq-question:hover { background: #f4f6fb; }

    .faq-item.open .faq-question { color: #5C4033; background: #f0f4ff; }

    .faq-icon {
      font-size: 1.3rem;
      font-weight: 400;
      color: #e87722;
      flex-shrink: 0;
      margin-left: 12px;
    }

    .faq-answer {
      padding: 0 22px 18px;
      font-size: 0.95rem;
      line-height: 1.7;
      color: #555;
      border-top: 1px solid #e8ebf4;
      padding-top: 14px;
    }
  `]
})
export class FAQComponent implements OnInit {
  faqItems: FaqItem[] = [];
  openIndex: number | null = null;

  constructor(private faqService: FaqService) {}

  ngOnInit(): void {
    this.faqService.getAll().subscribe({
      next: (items) => { this.faqItems = items; },
      error: () => {}
    });
  }

  toggle(index: number): void {
    this.openIndex = this.openIndex === index ? null : index;
  }
}
