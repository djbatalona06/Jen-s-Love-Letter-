// The sync server's rules. No Cloudflare-only code here, so the tests can run it with a
// pretend database (memoryStore) and the Worker runs it with the real one (d1Store).
//
// The server never sees anything readable. It gets:
//   - a token (a hash of the link code); it stores only a hash of THAT, as the book's name;
//   - items: { key, u, blob } where key is a keyed hash and blob is AES-GCM ciphertext.
// It keeps the newest copy of each item (bigger `u` wins) and numbers every write (rev),
// so a phone can ask "what changed since number N?".

export const MAX_BLOB = 2000000;          // D1 keeps up to 2 MB per value
const MAX_PUSH = 400;                     // items per request
const MAX_BODY = 20 * 1024 * 1024;        // bytes per request
const PULL_BYTES = 6 * 1024 * 1024;       // send back at most ~6 MB per answer
const PULL_ROWS = 200;

const HEX64 = /^[0-9a-f]{64}$/;

async function sha256hex(text) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
});

export async function handleSync(request, store) {
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const m = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('authorization') || '');
  if (!m) return json({ error: 'Missing link token.' }, 401);
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return json({ error: 'Too big.' }, 413);

  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Not JSON.' }, 400); }
  if (!body || typeof body !== 'object') return json({ error: 'Not JSON.' }, 400);

  const since = Number.isSafeInteger(body.since) && body.since >= 0 ? body.since : 0;
  const push = Array.isArray(body.push) ? body.push : [];
  if (push.length > MAX_PUSH) return json({ error: 'Too many items at once.' }, 400);
  for (const it of push) {
    const ok = it && HEX64.test(it.key) && Number.isFinite(it.u) && it.u >= 0 &&
      typeof it.blob === 'string' && it.blob.length > 0 && it.blob.length <= MAX_BLOB;
    if (!ok) return json({ error: 'A bad item.' }, 400);
  }

  const book = await sha256hex('book|' + m[1]);
  if (push.length) await store.put(book, push.map((it) => ({ key: it.key, u: Math.floor(it.u), blob: it.blob })));
  if (body.pull === false) return json({ ok: true, items: [], more: false, last: since });

  const rows = await store.since(book, since, PULL_ROWS);
  const items = [];
  let bytes = 0;
  for (const r of rows) {
    if (items.length && bytes + r.blob.length > PULL_BYTES) break;
    bytes += r.blob.length;
    items.push({ key: r.key, u: r.u, blob: r.blob, rev: r.rev });
  }
  const last = items.length ? items[items.length - 1].rev : since;
  return json({ items, more: items.length < rows.length || rows.length === PULL_ROWS, last });
}

/* ---------- storage: the real database ---------- */

export const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS items (book TEXT NOT NULL, key TEXT NOT NULL, u INTEGER NOT NULL, rev INTEGER NOT NULL, blob TEXT NOT NULL, PRIMARY KEY (book, key))',
  'CREATE INDEX IF NOT EXISTS items_rev ON items (book, rev)'
];

export function d1Store(db) {
  let ready = null;
  const init = () => (ready = ready || db.batch(SCHEMA.map((q) => db.prepare(q))));
  return {
    async put(book, items) {
      await init();
      // One batch = one transaction, so the numbers (rev) never repeat or go backwards.
      // An older copy (smaller u) never overwrites a newer one.
      await db.batch(items.map((it) => db.prepare(
        'INSERT INTO items (book, key, u, rev, blob) VALUES (?1, ?2, ?3, (SELECT COALESCE(MAX(rev), 0) + 1 FROM items WHERE book = ?1), ?4) ' +
        'ON CONFLICT (book, key) DO UPDATE SET u = excluded.u, rev = excluded.rev, blob = excluded.blob WHERE excluded.u >= items.u'
      ).bind(book, it.key, it.u, it.blob)));
    },
    async since(book, rev, limit) {
      await init();
      const r = await db.prepare('SELECT key, u, rev, blob FROM items WHERE book = ?1 AND rev > ?2 ORDER BY rev LIMIT ?3').bind(book, rev, limit).all();
      return r.results || [];
    }
  };
}

/* ---------- storage: a pretend database for tests ---------- */

export function memoryStore() {
  const books = new Map();
  return {
    async put(book, items) {
      const b = books.get(book) || { rev: 0, rows: new Map() };
      books.set(book, b);
      items.forEach((it) => {
        const old = b.rows.get(it.key);
        if (old && it.u < old.u) return;
        b.rev += 1;
        b.rows.set(it.key, { key: it.key, u: it.u, blob: it.blob, rev: b.rev });
      });
    },
    async since(book, rev, limit) {
      const b = books.get(book);
      if (!b) return [];
      return [...b.rows.values()].filter((r) => r.rev > rev).sort((x, y) => x.rev - y.rev).slice(0, limit);
    },
    dump() { return [...books.values()].flatMap((b) => [...b.rows.values()]); }
  };
}
