# 01 · PRD — Product Requirements

**What:** one private website for two people that holds 24 advent love letters, letters they write themselves, a shared map and a bucket list, kept in sync on both phones.

**Who:** the admin (writes and seals the letters, hands out the daily PIN) and Jen (reads them).

## Must have
1. **Letters tab** in the Framer look: hero, `N / 24 opened` counter, All / Ready chips, 24 cards, "Our little archive".
2. **PIN-only opening.** A letter opens only when today's 4-digit rotating PIN is typed. It changes every 24 hours.
3. **Date lock kept.** Letter N also waits for December N.
4. **Admin PIN.** The admin sets a personal PIN on a first-run screen. Logged in, the admin sees today's PIN, can read any letter on any date (in any tab of that browser, by typing the admin PIN), can change any letter's words and card look in the **Letter studio** with a live preview (card, envelope, opened letter) and **publish** it straight to Jen's phone through sync, no redeploy. Also seals letters.
5. **Letters we wrote.** Either of them can write a letter with photos. It is locked behind the same PIN and may also wait for a date or a place.
6. **Map** (a realistic 3D Earth first: real day and night, city lights, ocean glint, stars; zoom in close and it hands over to the flat Leaflet map at the same spot; flat map looks: street, satellite and three NASA looks; colored pins with date and note; 195-country checklist), **Bucket** (today's date idea, filters, date roulette).
7. **Sync.** Pins, notes, bucket, countries, letters they wrote and which advent letters were opened stay the same on both phones (link code once). After the first unlock a phone syncs the moment it opens, before the PIN. The server only stores encrypted data.
8. **An app on the phone (PWA):** installs to the home screen (icon, full screen, shortcuts), opens with no internet, and offers "Refresh" when a new version is out.

## Not doing
No accounts, no analytics, no readable data on any server. (The Us page with goals, achievements, unlock alerts and snow was removed in November 2026.)

## Success
Wrong PIN never opens a letter. Right PIN does. Nothing readable is in the page or the public files. Verified by `tools/e2e.mjs`.
