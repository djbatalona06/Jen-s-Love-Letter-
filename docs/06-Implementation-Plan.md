# 06 · Implementation Plan

| Phase | What | Status |
|---|---|---|
| 1 | Scaffold `ourbook/` (Pages + D1 + wrangler) | done |
| 2 | Schema + seed the 24 letters | done |
| 3 | Sign-in check (Access token + two-email list) + unit test | done |
| 4 | Date lock + letters API | done |
| 5 | Bucket API with authors | done |
| 6 | Map API: button-made pin, join, outlines | done |
| 7 | Page: Letters, Map, Bucket, phone bottom bar, Save button | done |
| 8 | Tests: `node test/unit.mjs`, `node test/smoke.mjs`, browser check at desktop + 390px | done |
| 9 | Deploy to Cloudflare: D1 create, Pages project, Access policy, 3 secrets | **needs the Cloudflare account** (TRD "Deploy" + "Wiring sign-in") |
| 10 | Jen writes the 24 letters (update `letters.body`) | waiting on Jen |

Run it yourself: `cd ourbook && npm install && npm run dev`, open http://localhost:8788/?as=jen@example.test&now=2026-12-01
Tests need a fresh database: `rm -rf .wrangler/state && npm run dev`, then in another terminal `npm test`.
