# 02 · TRD — Technical Requirements

## Stack (same habits as the `advent/` project: plain files, no build step)
| Part | Choice | Why |
|---|---|---|
| Pages | `public/index.html` (HTML only) + `styles.css` + `app.js` | Plain files, easy to read and fix |
| Map | Leaflet 1.9.4, self-hosted in `public/vendor/leaflet` | No third-party script host; tiles from OpenStreetMap |
| API | Cloudflare Pages Functions, one router: `functions/api/[[path]].js` | Same deploy as the site |
| Database | Cloudflare D1 (SQLite), schema in `migrations/` | "Save to the cloud" |
| Sign-in | Cloudflare Access, email one-time PIN, two allowed emails | No passwords, no auth code to write |
| Deploy | `wrangler pages deploy` (`npm run deploy`) | Cloudflare, as asked |

Root `index.html` and `advent/` are untouched and keep running on GitHub Pages.

## Rules the server enforces (never the page)
1. Every `/api` call needs a valid Access token **and** an email on `ALLOWED_EMAILS`.
2. A letter opens only when the viewer's local date >= Dec N 2026 (`src/time.js`). Locked letters never send their words.
3. Bucket items and map outlines record who added them. Anyone can tick "done"; only the author edits or deletes.
4. The 4-digit pin is made on the server (`crypto.getRandomValues`) when a signed-in person presses the button. Five wrong guesses per hour, then a wait.
5. Writes need an `x-ob: 1` header, which stops other websites from posting to the API.

## Wiring sign-in for two emails (the reminder)
1. **Create the site first** so it has a URL (see Deploy below), e.g. `our-book.pages.dev`.
2. Cloudflare dashboard → **Zero Trust** → *Access* → *Applications* → **Add an application** → *Self-hosted*.
3. Application domain: `our-book.pages.dev`. Add a second entry `*.our-book.pages.dev` so preview links are protected too.
4. **Policy**: Action *Allow*, Include → *Emails* → add Jen's email and her partner's. Login method: *One-time PIN* (on by default).
5. Save, then copy two values: the **Application Audience (AUD) tag** (application → Overview) and your **team domain** (`<team>.cloudflareaccess.com`, Zero Trust → Settings).
6. Give them to the site (secrets are not in git):
```bash
npx wrangler pages secret put ACCESS_TEAM_DOMAIN --project-name our-book
npx wrangler pages secret put ACCESS_AUD --project-name our-book
npx wrangler pages secret put ALLOWED_EMAILS --project-name our-book   # jen@x.com,partner@y.com
```
7. Never set `DEV_AUTH` in production. It lives only in `.dev.vars` (git-ignored) and lets you test locally with `?as=name@example.test`.

Two locks on purpose: Access guards the front door; the function re-checks the token so a direct hit cannot slip past.

## Deploy
```bash
cd ourbook && npm install
npx wrangler login
npx wrangler d1 create our-book            # copy database_id into wrangler.toml
npx wrangler pages project create our-book --production-branch main
npm run deploy                             # applies migrations, then publishes
```

## Known limits
- The lock follows the viewer's clock zone (sent by the page), as the spec asks. Someone could claim a zone up to ~14 hours ahead and peek early. For a loving couple that is fine; to tighten, switch to one fixed zone.
- Pin attempts are rate-limited per email, not per network.
- Key cache for tokens lasts as long as the function instance; a redeploy refreshes it.
