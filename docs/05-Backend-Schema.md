# 05 · Data Schema (there is no backend)

All data is files or browser storage.

## `site/data/vault.json` (public file, safe because it is locked)
`{ v, iter, salt, iv, ct }` — AES-GCM of `{ S, K }` under the admin PIN.

## `site/data/letters.sealed.json` (public file)
```
{ v, iter, tz, startDay, count, hello, signoff,
  letters: [ { day, title, iv, ct } ],      // ct = {quote, body[], poem[]} locked with K
  wraps:   [ { s, iv, ct } ] }              // wraps[i] = K locked with the PIN of day startDay+i
```
`day` is also bound into each lock, so a letter cannot be moved to another day.

## Browser storage (`love-letter-book` / `kv` / `book`)
`{ letters[], pins[], countries{}, bucket[], goals[] }`
- letter: `{ id, created, u, title, rule{type,at|lat,lng,radius,placeName|goal}, hideRule, nPhotos, box{iv,ct}, unlockedAt?, openedAt? }` (`box` = `{body, photos[]}` locked with K)
- pin: `{ id, u, title, note, date, lat, lng, cat?, photo? }` (`cat` = date|trip|first|home|someday, the pin color; missing = date)
- bucket: `{ id, created, u, text, cat: date|trip|country|other, done }`
- goal: `{ id, u, name, done }`

`localStorage`: `jen-advent-read` (opened advent days), `ob-pin-tries` / `ob-admin-tries` (wrong-PIN counters), `ob-snow`.
`sessionStorage`: `ob-admin-k` (admin hand-off, this tab only).

## Backup file (`our-book.json`)
`{ app: "love-letter-book", v: 2, state }`. Opening merges: newer edit wins, earliest open time wins, deletes do not travel.
