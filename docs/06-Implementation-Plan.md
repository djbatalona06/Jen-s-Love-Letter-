# 06 · Implementation Plan

| Phase | What | Status |
|---|---|---|
| 1 | Lock maths (`site/js/crypto.js`) and unit tests | done |
| 2 | Framer tokens and shared layout (`site/css/`) | done |
| 3 | Letters tab, PIN gate, reveal (`letters.js`, `gate.js`, `reveal.js`) | done |
| 4 | Admin page: first run, login, daily PIN, seal, change PIN (`admin.html`, `admin.js`) | done |
| 5 | Letters you write (`composer.js`), map, bucket, Us (`places.js`, `bucket.js`, `us.js`) | done |
| 6 | Browser tests (`tools/e2e.mjs`) and phone check at 390px | done |
| 7 | Old sites removed, README and docs rewritten, Cloudflare Pages config | done |
| 8 | Make the repo private, choose the admin PIN, seal the 24 letters, connect Cloudflare Pages | you (see README) |

## Later ideas
- A second reader PIN for a different person.
- Per-letter background photos (the old advent site supported `images/day-NN.jpg`).
- Cloudflare Access in front of the site for a real second lock.
