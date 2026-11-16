import { Injectable, inject } from '@angular/core';
import { FetchBackend, HttpBackend, HttpEvent, HttpRequest } from '@angular/common/http';
import { Observable } from 'rxjs';

/**
 * Server-only HttpBackend (provided in app.config.server.ts, never shipped to
 * the browser). Node can't resolve a relative "/api/..." URL, so this
 * redirects the actual network call to the live backend — WITHOUT touching
 * HttpRequest.url. That distinction matters: Angular's HTTP transfer cache
 * (provideClientHydration) keys its cache by req.url, computed upstream of
 * the backend. Rewriting req.url in an interceptor (the previous approach)
 * made the server's cache key differ from the client's identical relative
 * request, so the transfer cache never hit — the client silently re-fetched
 * everything on hydration, and the resulting state mismatch corrupted the
 * DOM (this is what broke the "Gaidāmie ceļojumi" trip cards in production).
 */
@Injectable()
export class ServerApiBackend implements HttpBackend {
  private readonly delegate = inject(FetchBackend);

  handle(req: HttpRequest<any>): Observable<HttpEvent<any>> {
    const path = backendPath(req.url);
    if (path) {
      const base = (typeof process !== 'undefined' && process.env['API_BASE_URL']) || 'http://localhost:8080';
      req = req.clone({ url: base + path });
    }
    return this.delegate.handle(req);
  }
}

/** Hosts the SSR server renders for (same list as allowedHosts in server.ts). */
function siteHosts(): string[] {
  const extra = (typeof process !== 'undefined' && process.env['NG_ALLOWED_HOSTS']) || '';
  return ['brivadiena.lv', 'www.brivadiena.lv', 'localhost', '127.0.0.1',
    ...extra.split(',').map((h) => h.trim()).filter(Boolean)];
}

/**
 * The "/api/..." or "/images/..." path of a request meant for our backend, or null.
 * Since Angular 19 the server turns relative URLs into absolute ones on the page's own host
 * (e.g. http://localhost:4000/api/trips) before they reach this backend, so both forms are handled.
 * Absolute URLs on other hosts are left alone.
 */
function backendPath(url: string): string | null {
  let path = url;
  if (/^https?:\/\//i.test(url)) {
    const parsed = new URL(url);
    if (!siteHosts().includes(parsed.hostname)) {
      return null;
    }
    path = parsed.pathname + parsed.search;
  }
  return /^\/(api|images)(\/|\?|$)/.test(path) ? path : null;
}
