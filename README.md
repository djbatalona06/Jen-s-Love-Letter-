# Our Book

> Also in this repo: **[Advent of Love](advent/README.md)**, a 24-door holiday calendar of love letters. Open `advent/index.html`.

## Live site

| Site | Address |
|---|---|
| Our Book | https://djbatalona06.github.io/Jen-s-Love-Letter-/ |
| Advent of Love | https://djbatalona06.github.io/Jen-s-Love-Letter-/advent/ |

These run on GitHub Pages from the `main` branch. Pages must be turned on once:
repo **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `/ (root)`**.
Until that is switched on, both links show a "There isn't a GitHub Pages site here" page.

One file, `index.html`. Letters that stay sealed until a date, a place or a goal;
a dot map of the places we've been and a countries checklist; a bucket list with a
date roulette; achievements and goals.

It works offline. There is no build step and no server.

## Open it

- On a phone or laptop, open `index.html` in Safari or Chrome.
- Passphrase-locked letters need the page opened over **https** or **localhost**,
  because they use the browser's encryption API. The rest works from a plain file.

## What's in it

| Tab | What it does |
|---|---|
| Letters | Write a letter with text and up to 8 photos. Choose when it opens: a date, a place (she taps "I'm here" within a radius), a goal being ticked, or any time. Optionally lock it with a passphrase. Ready letters open with an envelope. Opened letters move to the archive. |
| Map | Tap the map to pin a place, or "Pin where I am." Pins can have a note and a photo. A countries tab ticks off the 195 countries. |
| Bucket | Date ideas, trips, countries and other ideas. "Spin the date roulette" picks one at random. |
| Us | Goals, achievements (derived from the book, never stored), Save / Open a book, and unlock alerts. |

## Honest limits

- **Date and place rules are courtesy, not locks.** The page code holds the letter,
  so anyone who reads the source can see it. For a letter that must stay sealed,
  lock it with a passphrase. The text and photos are then encrypted (PBKDF2 +
  AES-GCM) and the passphrase is the real gate. Give her the passphrase on the day.
- **Sharing is by file.** "Save our book" downloads `our-book.json`. Send it to the
  other phone and use "Open a book." Imports merge by id, and the newer edit wins.
- **Deletes do not travel.** Deleting a letter, pin or idea on one phone is not
  removed on the other until that phone's file is merged again.
- **No background push.** Unlock alerts only fire while the app is open. True push
  needs a server; HeartBeat's Worker already does VAPID push and could serve this.
- **The map is a dot map.** It has no coastlines and no tiles, so it works offline.
  It does not need the internet.
- Storage is IndexedDB on the device, with localStorage as a fallback. Clearing the
  browser's site data erases the book, so save the file regularly.

## Tests

No test runner is committed. The behaviour was checked in headless Chromium at a
390 px phone width: letter unlocking (date, goal, place, hidden rule), passphrase
wrong and right, encryption at rest, pins, countries, bucket and wheel,
achievements, export and import into a second profile, merge idempotence, and no
console errors.
