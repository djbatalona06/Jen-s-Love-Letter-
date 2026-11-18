# Our Book

One small website for two people: 24 advent love letters, letters you write yourselves, a map, a bucket list and goals. Letters open only with a 4-digit PIN that changes every day.

Plain files, no build step, no server. Open `site/index.html` through any static server.

## How the locks work (in plain words)

- **Rotating PIN.** A new 4-digit PIN every day (midnight, New York time). Only the admin can see it.
- **Admin PIN.** Your own personal PIN (4 to 8 digits, 6+ is safer). You choose it the first time you open `site/admin.html`. It is never written in the repo.
- **Date lock.** Letter N also waits for December N.
- **Sealed letters.** The words are encrypted. The public files hold only scrambled text, so reading the page source shows nothing.

## Set it up (once)

1. Make this GitHub repository **private**.
2. On your computer, in the repo folder: `node tools/export-plain.mjs` (this makes `private/letters-plain.json`, which Git ignores).
3. Serve the site (`npx serve site`), open `/admin.html`, choose your admin PIN, pick `private/letters-plain.json`, press **Seal letters**.
4. Download the two files it offers and put them in `site/data/` (`letters.sealed.json` and `vault.json`). Commit and push.
5. In Cloudflare (Workers & Pages), connect the repo. Build command: none. Deploy command: `npx wrangler deploy`. `wrangler.toml` already points at the `site` folder, so nothing else is needed. The project name in Cloudflare must be `jen-s-love-letter`.

Each day: open `/admin.html`, log in, read today's PIN, send it to her.

## Keep going

The sealed file covers 730 days of PINs. The admin page warns you 60 days before they run out; then seal again (step 3 and 4).

## Honest limits

A 4-digit PIN has only 10,000 possibilities. Someone who gets a copy of the sealed files could guess them offline. The private repo is the real protection. For more, put free Cloudflare Access in front of the site. Old plaintext copies of the letters stay in Git history, which is another reason to keep the repo private.

## For the curious

```
node --test tools/test-crypto.mjs   # the lock maths
node tools/e2e.mjs                  # a real browser walks through the whole site (uses test PINs only)
```

Docs live in `docs/`.
