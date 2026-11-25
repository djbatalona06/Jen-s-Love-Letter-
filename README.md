# Our Book

**Live site:** https://jen-s-love-letter.batalona06.workers.dev/

One small website for two people: 24 advent love letters, letters you write yourselves, a map and a bucket list, kept the same on both phones. Letters open only with a 4-digit PIN that changes every day. It installs on a phone like an app and opens even with no internet.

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
3. Check it: `npm run check-live` (after `npm install` once). The first check compares the files the live site serves with the ones in this repo and says plainly if the live site is not this commit. GitHub also runs this by itself after every merge (see "Automatic checks").

`wrangler.toml` now also has `main = "worker/index.js"` and the D1 database `jen-s-love-letter` (already made, table ready). Nothing else to set up.

## Put it on your phone (it is an app too)

- **iPhone:** open the site in **Safari**, tap **Share** (the square with the arrow), then **Add to Home Screen**. The "Install app" button at the top shows these steps too.
- **Android:** tap **Install app** at the top (or Chrome's menu, **Install app**).

It then opens full screen from its own icon, and works with no internet (letters still need the PIN; map pictures you have not seen before need the internet). When a new version is deployed, a small bar says **A new version is ready. Refresh**.

For whoever changes the code: bump `VERSION` at the top of `site/sw.js` when pictures change, and add any new page, script or style to its `SHELL` list (a test checks this).

## Keep both phones in step

Tap **Sync is off** at the top, then **Make a link code**. On the other phone, tap the same spot and type the code. Sync starts once each phone is unlocked with the PIN. After that first unlock, each phone keeps a sync-only key, so it syncs the moment the app opens, PIN or not. That key opens pins, notes, the bucket list and countries, never a letter. Pins, notes, the bucket list, countries, letters you wrote and which advent letters were opened then match on both. This replaces the old "Save our book / Open a book" files.

## Keep going

The sealed file covers 730 days of PINs. The admin page warns you 60 days before they run out; then seal again (step 3 and 4).

## Honest limits

A 4-digit PIN has only 10,000 possibilities. Someone who gets a copy of the sealed files could guess them offline. The private repo is the real protection. For more, put free Cloudflare Access in front of the site. Old plaintext copies of the letters stay in Git history, which is another reason to keep the repo private.

## Automatic checks (GitHub)

Two checks run on GitHub by themselves. Find them under the repo's **Actions** tab, and as green ticks or red crosses on each pull request.

- **Tests**: on every pull request and every merge. Quick checks first (the lock maths, sync, published edits, app files), then a robot browser walks through the whole book on a test copy: letters and PINs, admin, the Letter studio, two-phone sync, card looks, the Earth and the map hand-off, the app opening with no internet. The list of which step proves which feature is at the top of `tools/e2e.mjs`. Red = something broke; open the run, the failing step says what, and its screenshots are attached (when GitHub has storage room left).
- **Live site**: after every merge to `main`, every day, and whenever you press **Run workflow**. It waits up to 15 minutes for Cloudflare to serve exactly this commit's files, then checks every feature on the REAL site (including the NASA map pictures). Red on the first step = the deploy did not happen: see "Deploy" above.

Tip: GitHub → **Settings** → **Branches** → add a rule for `main` and tick "Require status checks", choosing **Unit and browser checks**. Then nothing can be merged while the Tests check is red.

## For the curious

Once, in the repo folder (it downloads Playwright, a robot browser):

```
npm install
```

Then:

```
npm test                            # fast checks: lock maths, sync and merge rules, published edits, sun position, app files
npm run e2e                         # a robot browser walks through a local copy (test PINs, pretend sync server, offline)
ONLY="Letter studio" npm run e2e    # just the steps whose names contain those words (| for several)
npm run check-live                  # the REAL site: is it this commit? letters, globe, NASA tiles, app, sync
```

Docs live in `docs/`.

## What's on each page

- **Letters**: 24 advent letters, each card its own color, shape and little topper (Santa hat, candy cane, …). Change any card's look on the admin page ("Card looks"), which makes `site/data/decor.json`. Logged in as admin, every letter opens for you any day, and your peeks don't count as "read". After one login, any new tab works too: tap a letter and type your admin PIN.
- **Admin page**: today's PIN, the **Letter studio**, seal letters.
- **Letter studio** (admin page): pick any letter, any date. Change the words, the card's hat, shape and color, and the greeting and sign-off. The preview shows the card, the envelope and the opened letter **while you type**, and "See it as Jen on…" shows how the card looks on any December day. **Publish to Jen's phone** sends it, still locked, through sync: no commit, no deploy. Her phone shows it within a minute while the book is open. "Back to the original" undoes it on her phone too. The first time, link the admin browser to her book (type her link code, or make one there). Optional: "Make it permanent" downloads the files with the edits baked in for a deploy.
- **Map**: a spinning Earth video on top, then your pins on a realistic 3D Earth: day and night where they really are right now, city lights at night, a glint of sun on the oceans, stars behind. Zoom in close and it becomes the flat map at the same spot; zoom all the way out to go back up. Flat map looks: Street, Satellite, NASA Earth, Night lights, Yesterday from space. Each pin has a color (Date night, Trip, A first, Home, Someday), a date and a note. Tap a pin in the list and the globe flies there.
- **Bucket**: a new date idea every day (365 of them, same on both phones), plus your own list and the date roulette.

## NASA map looks

The three NASA looks come from NASA GIBS (free, no key). If one shows nothing, NASA's server may be busy; the app says so and the other looks still work. `node tools/check-live.mjs` checks all three.

## Remake the app icons

```
npm run icons
```

It draws `site/icons/*.png` from `site/icons/icon.svg`.

## Remake the Earth video

```
npm pack three@0.170.0 && tar xzf three-0.170.0.tgz
node tools/render-earth.mjs package/build/three.module.min.js
```

## Credits

- Map: [Leaflet](https://leafletjs.com/) (BSD-2), tiles © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- Satellite: [Sentinel-2 cloudless - https://s2maps.eu](https://s2maps.eu) by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024), CC BY-NC-SA 4.0. Free for this non-commercial site.
- Globe: [globe.gl](https://github.com/vasturiano/globe.gl) (MIT), drawn with three.js (MIT).
- Earth pictures: NASA Blue Marble (day), NASA Black Marble (city lights), NASA elevation and ocean mask, and a star background, all from the [three-globe](https://github.com/vasturiano/three-globe) package (MIT; the NASA images are public domain).
- NASA map looks: imagery from [NASA EOSDIS GIBS](https://earthdata.nasa.gov/gibs) (public domain).
- App icon: drawn for this site (`site/icons/icon.svg`).
