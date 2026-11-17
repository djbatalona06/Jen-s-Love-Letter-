# 02 · TRD — Technical Requirements

- **Stack:** plain HTML, CSS and JavaScript (ES modules). No framework, no bundler, no npm packages.
- **Fonts:** Lora and Nunito from Google Fonts (both open licence). Everything else is local.
- **Hosting:** Cloudflare Workers with static assets (no server code), serving the `site` folder as set in `wrangler.toml`. Private GitHub repo.
- **Crypto:** Web Crypto API only. PBKDF2-SHA256 (250,000 rounds) turns a PIN into an AES-GCM key. HMAC-SHA256 makes the rotating PIN.
- **Storage:** IndexedDB (localStorage fallback) for the book; sessionStorage only to hand the admin key from `admin.html` to `index.html`.
- **Time:** every device agrees on "today" using the time zone in `site/js/config.js` (New York).
- **Tests:** `node --test tools/test-crypto.mjs` (lock maths) and `node tools/e2e.mjs` (Playwright, test PINs only).
- **Browser needs:** `<dialog>`, `crypto.subtle` (https or localhost), IndexedDB.

## Lock design
- `K`: random key that encrypts every letter. `S`: random secret that makes each day's PIN.
- Vault (`data/vault.json`) = `{S, K}` locked with the admin PIN.
- Sealed file (`data/letters.sealed.json`) = letters locked with `K`, plus one "wrap" of `K` per day, locked with that day's PIN (730 days).
- Reader types a PIN, the page tries today's and yesterday's wrap. Wrong PIN fails the AES-GCM check.
- 5 wrong PINs means a 5 minute wait (browser-side speed bump only).
