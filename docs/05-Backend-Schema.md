# 05 · Data Schema

Files, browser storage, and one small sync database that only ever holds encrypted data.

## `site/data/vault.json` (public file, safe because it is locked)
`{ v, iter, salt, iv, ct }` — AES-GCM of `{ S, K }` under the admin PIN.

## `site/data/letters.sealed.json` (public file)
```
{ v, iter, tz, startDay, count, hello, signoff,
  letters: [ { day, title, iv, ct } ],      // ct = {quote, body[], poem[]} locked with K
  wraps:   [ { s, iv, ct } ] }              // wraps[i] = K locked with the PIN of day startDay+i
```
`day` is also bound into each lock, so a letter cannot be moved to another day. Titles are not secret.
The admin's letter editor replaces one `letters[i]`; `wraps` never change because K does not.

## `site/data/decor.json` (public file, card looks)
`{ "7": { "topper": "santa-hat", "shape": "gingerbread-house", "color": "cocoa", "extras": ["snow"] } }`
Every field is optional. Unknown topper -> `star`, unknown shape -> `card`, unknown color or extra -> ignored.

## Browser storage (`love-letter-book` / `kv` / `book`)
`{ letters[], pins[], countries[], bucket[], reads[], edits[], gone{} }`
- letter: `{ id, created, u, title, rule{type: none|date|place, at | lat,lng,radius,placeName}, hideRule, nPhotos, box{iv,ct}, unlockedAt?, openedAt? }` (`box` = `{body, photos[]}` locked with K). Old `goal` rules become `none`.
- pin: `{ id, u, title, note, date, lat, lng, cat?, photo? }` (`cat` = date|trip|first|home|someday, the pin color)
- bucket: `{ id, created, u, text, cat: date|trip|country|other, done }`
- country: `{ id: name, u }` (was `{name: true}`)
- read: `{ id: "day-N", day, openedAt, u }` (an opened advent letter; was localStorage `jen-advent-read`)
- edit: `{ id: "day-N", day, entry: {day, title, iv, ct}, look?: {topper, shape, color, extras[]}, u }` (a letter the admin published; `entry` has the same shape as a `letters.sealed.json` letter) or `{ id: "words", hello?, signoff?, u }`
- gone: `{ "pin:<id>": u, ... }` tombstones, so a delete reaches the other phone

Same IndexedDB store, key `sync-keys`: `{ enc, mac }`, the phone's sync-only CryptoKeys (cannot be read out).

`localStorage`: `ob-pin-tries` / `ob-admin-tries` (wrong-PIN counters), `ob-admin-box` (K locked with the admin PIN), `ob-sync-code`, `ob-sync-state` (`{rev, sent{}, at}`).
`sessionStorage`: `ob-admin-k` (K for an admin tab, this tab only).

## Sync database (Cloudflare D1 `jen-s-love-letter`, `migrations/0001_items.sql`)
`items(book, key, u, rev, blob)`, primary key `(book, key)`.
- `book` = hash of the link token; `key` = HMAC of kind and id; `blob` = AES-GCM ciphertext of `{k, id, p}`.
- `rev` numbers every write per book, so a phone asks "what changed since N?". A smaller `u` never overwrites a bigger one.

## API: `POST /api/sync` (header `Authorization: Bearer <token>`)
Request `{ since, pull, push: [{ key, u, blob }] }` -> `{ items: [{ key, u, rev, blob }], more, last }`.
No token -> 401. Max 400 items and 20 MB per request, 2 MB per item.
