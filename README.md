# Our Book

**Live site:** https://jen-s-love-letter.batalona06.workers.dev/

One small website for two people: 24 advent love letters, letters you write yourselves, a map and a bucket list, kept the same on both phones. Letters open only with a 4-digit PIN that changes every day.

Plain files, no build step. One tiny server part (`worker/`) only keeps the two phones in sync, and it only ever sees scrambled data. Open `site/index.html` through any static server to try the site (sync needs `npx wrangler dev`).

## How the locks work (in plain words)

- **Rotating PIN.** A new 4-digit PIN every day (midnight, New York time). Only the admin can see it.
- **Admin PIN.** Your own personal PIN (4 to 8 digits, 6+ is safer). You choose it the first time you open `site/admin.html`. It is never written in the repo.
- **Date lock.** Letter N also waits for December N.
- **Sealed letters.** The words are encrypted. The public files hold only scrambled text, so reading the page source shows nothing.

## Set it up (once)

1. Make this GitHub repository **private**.
2. On your computer, in the repo folder: `node tools/export-plain.mjs` (this makes `private/letters-plain.json`, which Git ignores).
3. Serve the site (`npx serve site`), open `/admin.html`, choose your admin PIN, pick `private/letters-plain.json`, press **Seal letters**.
4. Download the two files it offers and put them in `site/data/` (`letters.sealed.json` and `vault.json`). Commit and push.
5. In Cloudflare (Workers & Pages), connect the repo. Build command: none. Deploy command: `npx wrangler deploy`. `wrangler.toml` already points at the `site` folder, so nothing else is needed. The project name in Cloudflare must be `jen-s-love-letter`.

Each day: open `/admin.html`, log in, read today's PIN, send it to her.

## Deploy (and why the live site was stuck)

In November 2026 the live site was still the build from commit `7b3ff44`, which is also the last commit on the old branch `gng/busy-mayer-8bqvul`. Nothing merged into `main` after that went live. So Cloudflare is most likely building that old branch, or every build since then failed. To fix it:

1. Cloudflare dashboard → **Workers & Pages** → `jen-s-love-letter` → **Settings** → **Build**. Set the production branch to `main`. Deploy command: `npx wrangler deploy`.
2. **Deployments**: open the newest build. If it failed, the log says why. Press **Retry** or push any commit to `main`.
3. Check it: `node tools/check-live.mjs`. The first check says plainly if the live site is still an old build.

`wrangler.toml` now also has `main = "worker/index.js"` and the D1 database `jen-s-love-letter` (already made, table ready). Nothing else to set up.

## Keep both phones in step

Tap **Sync is off** at the top, then **Make a link code**. On the other phone, tap the same spot and type the code. Sync starts once each phone is unlocked with the PIN. Pins, notes, the bucket list, countries, letters you wrote and which advent letters were opened then match on both. This replaces the old "Save our book / Open a book" files.

## Keep going

The sealed file covers 730 days of PINs. The admin page warns you 60 days before they run out; then seal again (step 3 and 4).

## Honest limits

A 4-digit PIN has only 10,000 possibilities. Someone who gets a copy of the sealed files could guess them offline. The private repo is the real protection. For more, put free Cloudflare Access in front of the site. Old plaintext copies of the letters stay in Git history, which is another reason to keep the repo private.

## For the curious

```
node --test tools/test-*.mjs        # fast checks: lock maths, sync and merge rules, card looks, pin colors, files
node tools/e2e.mjs                  # a robot browser walks through a local copy (test PINs, pretend sync server)
node tools/check-live.mjs           # a robot browser checks the REAL site: newest build?, letters, globe, tiles, idea, sync
```

The last two need Playwright (`npm install --no-save playwright && npx playwright install chromium`).

Docs live in `docs/`.

## What's on each page

- **Letters**: 24 advent letters, each card its own color, shape and little topper (Santa hat, candy cane, …). Change any card's look on the admin page ("Card looks"), which makes `site/data/decor.json`. Logged in as admin, every letter opens for you any day, and your peeks don't count as "read". After one login, any new tab works too: tap a letter and type your admin PIN.
- **Admin page**: today's PIN, edit a letter's words ("Edit a letter", downloads a new `letters.sealed.json`), card looks, seal letters.
- **Map**: a spinning Earth video on top, then your pins on a 3D globe, or on a flat map (street or satellite). Each pin has a color (Date night, Trip, A first, Home, Someday), a date and a note.
- **Bucket**: a new date idea every day (365 of them, same on both phones), plus your own list and the date roulette.

## Remake the Earth video

```
npm pack three@0.170.0 && tar xzf three-0.170.0.tgz
node tools/render-earth.mjs package/build/three.module.min.js
```

## Credits

- Map: [Leaflet](https://leafletjs.com/) (BSD-2), tiles © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- Satellite: [Sentinel-2 cloudless - https://s2maps.eu](https://s2maps.eu) by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0. Free for this non-commercial site.
- Globe: [globe.gl](https://github.com/vasturiano/globe.gl) (MIT), drawn with three.js (MIT).
- Earth picture: NASA Blue Marble (public domain), from the three-globe package.
