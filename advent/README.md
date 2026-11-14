# Jen's Advent of Love

A holiday advent calendar made of 24 little doors. Each door hides a love letter with a cute quote, a short poem and a sweet message.

- **Door N unlocks on December N** and then stays open for good.
- Locked doors show no letter words at all. Tapping one just gives a gentle "come back on December N" note.
- Any letter can have a photo behind its words. See `images/README.md`.

## Live site

https://djbatalona06.github.io/Jen-s-Love-Letter-/advent/

This is served by GitHub Pages from the `main` branch. Pages must be turned on once:
repo **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `/ (root)`**.
Until then the link shows a GitHub "site not found" page.

## Try it

No install needed. Either open `index.html` in a browser, or run a tiny server:

```
python3 -m http.server 8000
```

then visit http://localhost:8000. Run it from inside the `advent` folder so the calendar's `index.html` is the page that loads.

## Test the lock (only works on your own computer)

| Add this to the address | What happens |
|---|---|
| `?preview=1` | Every door opens |
| `?date=2026-12-05` | Pretends today is Dec 5, so doors 1 to 5 are open |

These do nothing when the site is on the internet, so no one can peek early with them.

## Files

| File | What is inside |
|---|---|
| `index.html` | The page structure only |
| `styles.css` | Colors, layout, snow and animations |
| `letters.js` | The 24 letters (edit the words here) |
| `app.js` | The lock, the doors and the letter popup. Settings are at the top (`CONFIG`) |
| `images/` | Optional background photos, one per day |

## Change the basics

Open `app.js` and edit `CONFIG` at the top: the name, the sign-off, and the year the doors open in.

One honest limit: this is a plain website, so the letter text is inside `letters.js`. Someone who knows how to open developer tools could read it early. The lock keeps it hidden from normal use, but it is not a vault.
