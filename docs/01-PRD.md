# 01 · PRD — Product Requirements

**What:** one private website for two people that holds 24 advent love letters, letters they write themselves, a shared map, a bucket list and goals.

**Who:** the admin (writes and seals the letters, hands out the daily PIN) and Jen (reads them).

## Must have
1. **Letters tab** in the Framer look: hero, `N / 24 opened` counter, All / Ready chips, 24 cards, "Our little archive".
2. **PIN-only opening.** A letter opens only when today's 4-digit rotating PIN is typed. It changes every 24 hours.
3. **Date lock kept.** Letter N also waits for December N.
4. **Admin PIN.** The admin sets a personal PIN on a first-run screen. Logged in, the admin sees today's PIN, can read any letter, and can seal letters.
5. **Letters we wrote.** Either of them can write a letter with photos. It is locked behind the same PIN and may also wait for a date, a place or a goal.
6. **Map** (dot map pins, 195-country checklist), **Bucket** (filters, date roulette), **Us** (goals, achievements, save/open a book file, optional snow).
7. Works on a phone (one column, bottom tab bar) and offline once loaded.

## Not doing
No server, no accounts, no database, no analytics, no live map tiles.

## Success
Wrong PIN never opens a letter. Right PIN does. Nothing readable is in the page or the public files. Verified by `tools/e2e.mjs`.
