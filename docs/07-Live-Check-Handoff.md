# 07 · Live Check Handoff

**Goal:** confirm that everything merged in PR #7 and PR #8 is actually live on
https://jen-s-love-letter.batalona06.workers.dev/ . Fix only what is broken.

**Why this is a handoff:** the session that built it ran in a sandbox that could not reach
`*.workers.dev` (every request failed with `ERR_TUNNEL_CONNECTION_FAILED`), so the live check
has never been run against the real site. Everything passed against a local copy.

## What should be live

| Page | What to see |
| --- | --- |
| Letters | 24 cards, each its own color/shape/size with a topper (Santa hat, candy cane, holly, star…). Envelope + wax seal take the card's color. |
| Letters (admin) | Log in at `/admin.html`, press "Open the book as admin" (same tab): yellow "Admin view" banner, every letter opens any day, no "read" marks added. "Lock again" brings the date lock back. |
| Map | Spinning Earth video on top (`/media/earth.mp4`). Leaflet map with real OpenStreetMap tiles. 5-color legend (Date night, Trip, A first, Home, Someday) that hides/shows pins. "Globe" button shows a 3D Earth. Tap a pin → edit note + color. |
| Bucket | "Today's date idea" card (365 ideas, same on both phones, changes at midnight New York) + "Save to our bucket". |
| README | Live link at the top. |

## Step 1: run the checks (from a machine/session that can reach the site)

```bash
npm install --no-save playwright && npx playwright install chromium
```
```bash
node tools/check-live.mjs
```

It only reads the site (never logs in). All 10 lines should say `ok`.
Also run the offline checks: `node --test tools/test-*.mjs` (20 pass) and `node tools/e2e.mjs` (13 pass).

## Step 2: if a check fails

| Failure | Most likely cause | Where to look |
| --- | --- | --- |
| Every check fails / old page shows | Cloudflare didn't deploy `main`, or a cached old build | Cloudflare dashboard → Workers → `jen-s-love-letter` → Deployments. Redeploy `main`. |
| "24 sealed letters" fails, cards look plain | Old CSS/JS cached | Hard refresh; check `/js/decor.js` returns 200 |
| "real map tiles" fails | OpenStreetMap refused tiles (needs a Referer) | `site/js/places.js` tile layer has `referrerPolicy: 'strict-origin-when-cross-origin'`; `_headers` sets `no-referrer` site-wide. If OSM still refuses, switch tiles to another free provider that allows it. |
| Earth video doesn't play | File missing or wrong type | `/media/earth.mp4` should be 200 with `Content-Type: video/mp4` |
| Globe fails | `/vendor/globe.gl.min.js` or `/media/earth-blue-marble.jpg` missing | Check both return 200 |
| Admin login fails | `site/data/vault.json` not deployed | `/data/vault.json` should be 200 |

## Step 3: by hand, on a phone (one minute)

1. Open the site → cards look festive, nothing sticks out sideways.
2. Map → video spins, map shows streets, add a pin with a color + note, tap it, change the note.
3. Globe → drag to spin; your pin is there.
4. Bucket → today's idea shows; save it.
5. Admin → log in → open the book → open letter 24 → it opens.

## Rules for the next session

- No Claude/co-author lines or session IDs in commits or PRs. PR text in plain words.
- Don't change features. Only fix what a failing check shows.
