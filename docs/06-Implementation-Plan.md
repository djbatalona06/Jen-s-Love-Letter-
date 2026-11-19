# 06 · Implementation Plan

| Phase | What | Status |
|---|---|---|
| 1 | Lock maths (`site/js/crypto.js`) and unit tests | done |
| 2 | Framer tokens and shared layout (`site/css/`) | done |
| 3 | Letters tab, PIN gate, reveal (`letters.js`, `gate.js`, `reveal.js`) | done |
| 4 | Admin page: first run, login, daily PIN, seal, change PIN (`admin.html`, `admin.js`) | done |
| 5 | Letters you write (`composer.js`), map, bucket (`places.js`, `bucket.js`) | done |
| 6 | Browser tests (`tools/e2e.mjs`) and phone check at 390px | done |
| 7 | Old sites removed, README and docs rewritten, Cloudflare config | done |
| 8 | Make the repo private, choose the admin PIN, seal the 24 letters, connect Cloudflare | you (see README) |
| 9 | Admin remembered per browser, letter editor (`sealOneLetter`) | done |
| 10 | Globe first, satellite flat map (EOX) | done |
| 11 | Us page removed; two-phone sync (`sync.js`, `merge.js`, `worker/`, D1) | done |
| 12 | Card looks file and editor (`decor.json`, new hats, gingerbread house, extras) | done |
| 13 | Point Cloudflare's build at `main` so new commits go live | you (see README, "Deploy") |

## Later ideas
- A second reader PIN for a different person.
- Per-letter background photos (the old advent site supported `images/day-NN.jpg`).
- Cloudflare Access in front of the site for a real second lock.
