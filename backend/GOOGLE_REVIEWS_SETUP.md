# Google reviews from the Business Profile

The site shows the agency's Google reviews from our own database (`google_review` table). The backend
fetches them from the Google Business Profile API 45 seconds after every start and then every 12 hours.
Everything is configured in the admin panel under **Atsauksmes**; no code change is needed.
`/reviews` and the landing page show the Elfsight widget until our own list is switched on there.

All of this is done once, by someone who is an **owner or manager of the Brīva Diena Google Business
Profile**. Never commit the values; they go in `backend/.env` on the server.

## 1. Ask Google for API access (takes days)

1. Create a project at https://console.cloud.google.com/ (any name, e.g. "Briva Diena website").
2. Fill in the access request form: https://developers.google.com/my-business/content/prereqs
   ("Request access to the API"). Use the project number from step 1 and an email on the business's
   own domain if possible. Google requires a verified profile that has been active for 60+ days.
3. Wait for the approval email. Until then the APIs answer "quota 0" and nothing below works.

## 2. Enable the APIs and create credentials

In the same Google Cloud project:

1. **APIs & Services → Library**: enable *My Business Account Management API*,
   *My Business Business Information API* and *Google My Business API* (the last one appears only
   after approval; it is the one that has the reviews).
2. **APIs & Services → OAuth consent screen**: user type *External*, add your own Google account as a
   test user, then press **Publish app** (in "Testing" state the refresh token stops working after 7 days).
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**: type *Web application*,
   authorised redirect URI `https://developers.google.com/oauthplayground`.
   Copy the **client ID** and **client secret**.

## 3. Get the refresh token (one-time consent)

1. Open https://developers.google.com/oauthplayground
2. Gear icon (top right) → tick **Use your own OAuth credentials** → paste the client ID and secret.
3. In "Input your own scopes" enter `https://www.googleapis.com/auth/business.manage` → **Authorize APIs**
   → sign in with the Google account that manages the business profile → allow.
4. **Exchange authorization code for tokens** → copy the **refresh token**.

## 4. Enter the values in the admin panel

Log in to the admin panel and open **Atsauksmes** (`/admin/atsauksmes`):

1. Under *Google piekļuves dati* enter the client ID, client secret and refresh token, and save.
   The two secrets are stored encrypted in the database and are never shown again.
2. Press **Pārbaudīt savienojumu**: it should name the business.
3. Press **Ielādēt tagad** to fetch the reviews immediately.
4. Open `/reviews-test` to see the new list. This page always shows it, is not in the menu, and is
   hidden from search engines.
5. When it looks right, switch it on under *Kur rādīt* for `/reviews` and/or the landing page.
   Until then those pages keep showing the Elfsight widget.

Only if the Google account manages several businesses, also fill in Account ID and Location ID (the
numbers from the profile's API names `accounts/…` and `locations/…`); otherwise the first account and
its first location are used.

The same credentials can instead come from the server's environment
(`APP_GOOGLE_BUSINESS_CLIENT_ID`, `_CLIENT_SECRET`, `_REFRESH_TOKEN`, optional `_ACCOUNT_ID` and
`_LOCATION_ID`; `setup-production.sh` passes them on). Values saved in the admin panel win.

## How it behaves

- New reviews are added, edited ones updated, and reviews deleted on Google are deleted here too.
- Ratings without text count in the overall rating but are not listed.
- Photos: Google lists customers' photos separately from reviews, so they are matched to a review by
  the same author and a time within two days of the review (`ReviewPhotoMatcher`). A photo added on
  its own, without a review, is not shown. If a review's photos are missing or wrong, that rule is the
  place to look. If the photo list cannot be fetched, the reviews still refresh and keep their photos.
- If Google cannot be reached, the stored reviews stay and the error is in the backend log and in the
  response of `POST /api/google-reviews/refresh` (admin only), which also fetches immediately.
- Once both switches under *Kur rādīt* are on and the list works, the Elfsight subscription can be
  cancelled. Removing the Elfsight code (the `elfsight-app-…` blocks in `reviews.component.ts` and
  `landing.component.ts`, and the `platform.js` script in `index.html`) is then optional cleanup;
  keep in mind that with it removed, a page with a switch off or no reviews shows nothing.
