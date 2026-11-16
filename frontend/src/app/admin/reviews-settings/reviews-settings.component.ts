import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  GoogleConnectionTest,
  GoogleReviewsService,
  GoogleReviewsSettings,
  GoogleReviewsSettingsUpdate
} from '../../shared/services/google-reviews.service';

/**
 * Admin: settings of our own Google reviews (/admin/atsauksmes).
 * Google access, where the list replaces the Elfsight widget, and fetching the reviews.
 */
@Component({
  selector: 'app-admin-reviews-settings',
  imports: [FormsModule, RouterLink, DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="settings-page">
      <div class="container py-4">
        <h2 class="page-title mb-4">Atsauksmes</h2>

        @if (loadError()) {
          <div class="alert alert-danger">{{ loadError() }}</div>
        }

        @if (settings(); as s) {
          <!-- Status -->
          <section class="panel">
            <h3 class="panel-title">Statuss</h3>
            <dl class="status">
              <div>
                <dt>Google piekļuve</dt>
                <dd>
                  @switch (s.credentialsSource) {
                    @case ('database') { <span class="pill pill-ok">Ievadīta šeit</span> }
                    @case ('environment') { <span class="pill pill-ok">No servera konfigurācijas</span> }
                    @default { <span class="pill pill-off">Nav ievadīta</span> }
                  }
                </dd>
              </div>
              <div>
                <dt>Saglabātas atsauksmes</dt>
                <dd>{{ s.storedReviews }}</dd>
              </div>
              <div>
                <dt>Vērtējums Google</dt>
                <dd>
                  @if (s.overallRating !== null) {
                    {{ s.overallRating | number:'1.1-1' }} ({{ s.totalRatingCount }})
                  } @else { – }
                </dd>
              </div>
              <div>
                <dt>Pēdējoreiz ielādēts</dt>
                <dd>{{ s.lastFetchedAt ? (s.lastFetchedAt | date:'dd.MM.yyyy HH:mm') : '–' }}</dd>
              </div>
            </dl>
            @if (s.lastError) {
              <div class="alert alert-warning mt-3 mb-0">{{ s.lastError }}</div>
            }
            <div class="actions">
              <button type="button" class="btn-outline" [disabled]="busy() || s.credentialsSource === 'none'" (click)="testConnection()">
                Pārbaudīt savienojumu
              </button>
              <button type="button" class="btn-solid" [disabled]="busy() || s.credentialsSource === 'none'" (click)="refresh()">
                {{ busy() === 'refresh' ? 'Ielādē…' : 'Ielādēt tagad' }}
              </button>
              <a routerLink="/reviews-test" target="_blank" class="link">Atvērt testa lapu (/reviews-test)</a>
            </div>
            @if (connection(); as c) {
              <div class="alert mt-3 mb-0" [class.alert-success]="c.ok" [class.alert-danger]="!c.ok">
                @if (c.ok) {
                  Savienojums darbojas: {{ c.locationTitle || 'uzņēmums atrasts' }}@if (c.accountName) {<span> (konts: {{ c.accountName }})</span>}
                } @else {
                  Savienojums neizdevās: {{ c.message }}
                }
              </div>
            }
            <p class="hint mt-3 mb-0">Atsauksmes tiek ielādētas automātiski divreiz dienā.</p>
          </section>

          <!-- Where to show -->
          <section class="panel">
            <h3 class="panel-title">Kur rādīt</h3>
            <p class="hint">
              Kamēr slēdzis ir izslēgts (vai nav nevienas atsauksmes), lapā tiek rādīts līdzšinējais Elfsight logrīks.
              Testa lapā /reviews-test jaunais saraksts ir redzams vienmēr.
            </p>
            <label class="switch-row">
              <input type="checkbox" [ngModel]="s.showOnReviewsPage" [disabled]="!!busy()"
                     (ngModelChange)="saveSwitch({ showOnReviewsPage: $event })" />
              <span>Atsauksmju lapā (/reviews)</span>
            </label>
            <label class="switch-row">
              <input type="checkbox" [ngModel]="s.showOnLanding" [disabled]="!!busy()"
                     (ngModelChange)="saveSwitch({ showOnLanding: $event })" />
              <span>Sākumlapā</span>
            </label>
          </section>

          <!-- Google access -->
          <section class="panel">
            <h3 class="panel-title">Google piekļuves dati</h3>
            <p class="hint">
              No Google Cloud projekta, kuram piešķirta piekļuve Google Business Profile API.
              Slepenās vērtības pēc saglabāšanas vairs netiek rādītas; atstājiet lauku tukšu, lai tās nemainītu.
            </p>
            <form (ngSubmit)="saveCredentials()" autocomplete="off">
              <label class="field">
                <span>Client ID</span>
                <input type="text" name="clientId" [(ngModel)]="form.clientId" autocomplete="off" />
              </label>
              <label class="field">
                <span>Client secret</span>
                <input type="password" name="clientSecret" [(ngModel)]="form.clientSecret" autocomplete="new-password"
                       [placeholder]="s.clientSecretSet ? 'Saglabāts — atstājiet tukšu, lai nemainītu' : ''" />
              </label>
              <label class="field">
                <span>Refresh token</span>
                <input type="password" name="refreshToken" [(ngModel)]="form.refreshToken" autocomplete="new-password"
                       [placeholder]="s.refreshTokenSet ? 'Saglabāts — atstājiet tukšu, lai nemainītu' : ''" />
              </label>
              <div class="field-pair">
                <label class="field">
                  <span>Account ID <em>(nav obligāts)</em></span>
                  <input type="text" name="accountId" [(ngModel)]="form.accountId" autocomplete="off" />
                </label>
                <label class="field">
                  <span>Location ID <em>(nav obligāts)</em></span>
                  <input type="text" name="locationId" [(ngModel)]="form.locationId" autocomplete="off" />
                </label>
              </div>
              <p class="hint">Account ID un Location ID vajadzīgi tikai tad, ja Google kontam ir vairāki uzņēmumi.</p>
              <div class="actions">
                <button type="submit" class="btn-solid" [disabled]="!!busy()">
                  {{ busy() === 'save' ? 'Saglabā…' : 'Saglabāt' }}
                </button>
                @if (s.credentialsSource === 'database') {
                  <button type="button" class="btn-danger" [disabled]="!!busy()" (click)="clearCredentials()">
                    Dzēst piekļuves datus
                  </button>
                }
              </div>
            </form>
          </section>

          @if (message()) {
            <div class="toast-msg" [class.toast-error]="messageIsError()">{{ message() }}</div>
          }
        }
      </div>
    </div>
  `,
  styles: [`
    .settings-page { min-height: 100vh; background: #f8f9fc; }
    .container { max-width: 860px; }
    .page-title { color: #5C4033; font-weight: 700; }

    .panel {
      background: #fff;
      border: 1px solid #e8ebf4;
      border-radius: 12px;
      padding: 22px 24px;
      margin-bottom: 20px;
    }
    .panel-title { font-size: 1.1rem; font-weight: 700; color: #5C4033; margin-bottom: 14px; }
    .hint { font-size: 0.85rem; color: #777; }

    .status { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 14px; margin: 0; }
    .status dt { font-size: 0.78rem; font-weight: 600; color: #888; }
    .status dd { margin: 2px 0 0; font-weight: 600; color: #333; }
    .pill { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 0.8rem; font-weight: 600; }
    .pill-ok { background: #e3f4e8; color: #1f6b3a; }
    .pill-off { background: #f1f1f4; color: #777; }

    .actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 18px; }
    .btn-solid, .btn-outline, .btn-danger {
      border-radius: 8px;
      padding: 9px 18px;
      font-size: 0.88rem;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-solid { background: #5C4033; color: #fff; border: 1.5px solid #5C4033; }
    .btn-outline { background: #fff; color: #5C4033; border: 1.5px solid #5C4033; }
    .btn-danger { background: #fff; color: #b3261e; border: 1.5px solid #b3261e; }
    .btn-solid:disabled, .btn-outline:disabled, .btn-danger:disabled { opacity: 0.55; cursor: default; }
    .link { font-size: 0.88rem; color: #e07b2e; font-weight: 600; }

    .switch-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; cursor: pointer; }
    .switch-row input { width: 18px; height: 18px; accent-color: #5C4033; }

    .field { display: block; margin-bottom: 14px; }
    .field span { display: block; font-size: 0.82rem; font-weight: 600; color: #555; margin-bottom: 4px; }
    .field em { font-weight: 400; color: #999; font-style: normal; }
    .field input {
      width: 100%;
      border: 1px solid #d9dce6;
      border-radius: 8px;
      padding: 9px 12px;
      font-size: 0.9rem;
    }
    .field-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    @media (max-width: 600px) { .field-pair { grid-template-columns: 1fr; } }

    .toast-msg {
      position: fixed;
      bottom: 24px;
      left: 50%;
      transform: translateX(-50%);
      background: #2f6f4f;
      color: #fff;
      padding: 10px 20px;
      border-radius: 8px;
      font-size: 0.9rem;
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.2);
      z-index: 1090;
    }
    .toast-error { background: #b3261e; }
  `]
})
export class AdminReviewsSettingsComponent implements OnInit {
  readonly settings = signal<GoogleReviewsSettings | null>(null);
  readonly loadError = signal('');
  /** Which request is running, or '' when idle. */
  readonly busy = signal<'' | 'save' | 'refresh' | 'test'>('');
  readonly connection = signal<GoogleConnectionTest | null>(null);
  readonly message = signal('');
  readonly messageIsError = signal(false);

  form = { clientId: '', clientSecret: '', refreshToken: '', accountId: '', locationId: '' };

  private messageTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private googleReviewsService: GoogleReviewsService) {}

  ngOnInit(): void {
    this.googleReviewsService.getSettings().subscribe({
      next: (settings) => this.apply(settings),
      error: () => this.loadError.set('Neizdevās ielādēt iestatījumus.')
    });
  }

  saveCredentials(): void {
    this.save({
      clientId: this.form.clientId,
      clientSecret: this.form.clientSecret,
      refreshToken: this.form.refreshToken,
      accountId: this.form.accountId,
      locationId: this.form.locationId
    }, 'Piekļuves dati saglabāti.');
  }

  saveSwitch(change: GoogleReviewsSettingsUpdate): void {
    this.save(change, 'Saglabāts.');
  }

  clearCredentials(): void {
    if (confirm('Dzēst saglabātos Google piekļuves datus? Jau ielādētās atsauksmes paliks.')) {
      this.save({ clearCredentials: true }, 'Piekļuves dati dzēsti.');
    }
  }

  testConnection(): void {
    this.busy.set('test');
    this.connection.set(null);
    this.googleReviewsService.testConnection().subscribe({
      next: (result) => {
        this.connection.set(result);
        this.busy.set('');
      },
      error: () => {
        this.connection.set({ ok: false, message: 'Serveris neatbildēja.' });
        this.busy.set('');
      }
    });
  }

  /** Fetch the reviews from Google now, then show the new state. */
  refresh(): void {
    this.busy.set('refresh');
    this.googleReviewsService.refresh().subscribe({
      next: (data) => {
        this.busy.set('');
        this.reload();
        if (data.lastError) {
          this.show('Atsauksmes neizdevās ielādēt.', true);
        } else {
          this.show('Atsauksmes ielādētas.');
        }
      },
      error: () => {
        this.busy.set('');
        this.show('Atsauksmes neizdevās ielādēt.', true);
      }
    });
  }

  private save(change: GoogleReviewsSettingsUpdate, done: string): void {
    this.busy.set('save');
    this.googleReviewsService.saveSettings(change).subscribe({
      next: (settings) => {
        this.apply(settings);
        this.busy.set('');
        this.show(done);
      },
      error: (err) => {
        this.busy.set('');
        // Put the switches back to the saved state
        const current = this.settings();
        if (current) {
          this.settings.set({ ...current });
        }
        this.show(err?.error?.error || 'Neizdevās saglabāt.', true);
      }
    });
  }

  private reload(): void {
    this.googleReviewsService.getSettings().subscribe({ next: (settings) => this.apply(settings) });
  }

  private apply(settings: GoogleReviewsSettings): void {
    this.settings.set(settings);
    this.form = {
      clientId: settings.clientId,
      clientSecret: '',
      refreshToken: '',
      accountId: settings.accountId,
      locationId: settings.locationId
    };
  }

  private show(text: string, isError = false): void {
    this.message.set(text);
    this.messageIsError.set(isError);
    if (this.messageTimer) {
      clearTimeout(this.messageTimer);
    }
    this.messageTimer = setTimeout(() => this.message.set(''), 3500);
  }
}
