# 02 · TRD — Technical Requirements

- **Stack:** plain HTML, CSS and JavaScript (ES modules). No framework, no bundler, no npm packages. Vendored: Leaflet, globe.gl.
- **Fonts:** Lora and Nunito from Google Fonts (both open licence). Everything else is local.
- **Hosting:** Cloudflare Workers with static assets, serving the `site` folder (`wrangler.toml`). A small Worker (`worker/index.js`) answers only `/api/sync`, backed by one D1 database (`jen-s-love-letter`). Private GitHub repo.
- **Map tiles:** OpenStreetMap (street) and EOX Sentinel-2 cloudless 2024 (satellite, CC BY-NC-SA 4.0, credit shown). Esri World Imagery was not used: its terms need an ArcGIS account.
- **Crypto:** Web Crypto API only. PBKDF2-SHA256 (250,000 rounds) turns a PIN into an AES-GCM key. HMAC-SHA256 makes the rotating PIN.
- **Storage:** IndexedDB (localStorage fallback) for the book, as an offline copy; D1 for the encrypted sync copy. The admin's K, locked with the admin PIN, in localStorage; K itself only in memory and in sessionStorage for an admin tab.
- **Time:** every device agrees on "today" using the time zone in `site/js/config.js` (New York).
- **Tests:** `node --test tools/test-*.mjs` (lock maths, merge rules, sync server, card looks) and `node tools/e2e.mjs` (Playwright, test PINs only, in-memory sync server).
- **Browser needs:** `<dialog>`, `crypto.subtle` (https or localhost), IndexedDB.

## Lock design
- `K`: random key that encrypts every letter. `S`: random secret that makes each day's PIN.
- Vault (`data/vault.json`) = `{S, K}` locked with the admin PIN.
- Sealed file (`data/letters.sealed.json`) = letters locked with `K`, plus one "wrap" of `K` per day, locked with that day's PIN (730 days).
- Reader types a PIN, the page tries today's and yesterday's wrap. Wrong PIN fails the AES-GCM check.
- 5 wrong PINs means a 5 minute wait (browser-side speed bump only).

## Sync design
- One phone makes a 16-character link code; the other types it. `token = SHA-256("auth|" + code)` is sent; the server names the book `SHA-256("book|" + token)`.
- Each item (pin, bucket item, country, letter you wrote, "opened" mark, or a delete marker) is encrypted with AES-GCM using a key made from K (HKDF). Its server name is an HMAC of its kind and id, so the server cannot even see which country.
- Merge: newer edit (`u`) wins; earliest `openedAt` / `unlockedAt` wins; deletes leave a tombstone (`gone`) so they reach the other phone. Rules live in `site/js/merge.js`.
- Runs a moment after each change, when the page comes back into view, and on unlock. Needs K, so it waits for the PIN.
