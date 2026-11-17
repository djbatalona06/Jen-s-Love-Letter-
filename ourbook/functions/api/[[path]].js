// One small router for the whole API. Every route needs a signed-in, allow-listed email.
import { getUser } from '../../src/auth.js';
import { isUnlocked, daysUntil, safeTz } from '../../src/time.js';

const CATS = ['ideas', 'places', 'dates', 'goals'];
const out = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const fail = (status, error, extra = {}) => out({ error, ...extra }, status);
const nameOf = (e) => { const n = e.split('@')[0]; return n[0].toUpperCase() + n.slice(1); };
const str = (v, max) => (typeof v === 'string' && v.trim().length <= max ? v.trim() : null);

const bucketRow = (r) => ({ id: r.id, title: r.title, note: r.note, category: r.category, done: !!r.done, author: nameOf(r.author), authorEmail: r.author });
const shapeRow = (r) => ({ id: r.id, label: r.label, color: r.color, points: JSON.parse(r.points), author: nameOf(r.author), authorEmail: r.author });

export async function onRequest({ request, env }) {
  const me = await getUser(request, env);
  if (!me) return fail(401, 'Please sign in.');

  const url = new URL(request.url);
  const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const method = request.method;
  if (method !== 'GET' && request.headers.get('x-ob') !== '1') return fail(400, 'Bad request.'); // blocks cross-site form posts
  const body = method === 'GET' || method === 'DELETE' ? {} : await request.json().catch(() => ({}));
  const db = env.DB;
  const dev = env.DEV_AUTH === '1';
  const now = dev && request.headers.get('x-now') ? new Date(request.headers.get('x-now')) : new Date();
  const tz = safeTz(request.headers.get('x-tz') || 'UTC');
  const [a, b, c] = parts;

  // ---- who am I / save ----
  if (a === 'me' && method === 'GET') {
    const s = await db.prepare("SELECT v FROM meta WHERE k='saved_at'").first();
    return out({ email: me, name: nameOf(me), savedAt: s?.v ?? null });
  }
  if (a === 'save' && method === 'POST') {
    // Everything already writes to the cloud as you go; this stamps the moment you pressed "Save our book".
    const at = new Date().toISOString();
    await db.prepare("INSERT INTO meta (k,v) VALUES ('saved_at',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(at).run();
    return out({ savedAt: at });
  }

  // ---- letters: the lock lives HERE, so editing the page can't open an envelope early ----
  if (a === 'letters') {
    if (!b && method === 'GET') {
      const { results } = await db.prepare('SELECT * FROM letters ORDER BY day').all();
      return out(results.map((r) => {
        const unlocked = isUnlocked(r.day, now, tz);
        const state = r.opened ? 'opened' : unlocked ? 'ready' : 'locked';
        return { day: r.day, title: r.title, state, opensInDays: unlocked ? 0 : daysUntil(r.day, now, tz), body: r.opened ? r.body : null, openedAt: r.opened_at };
      }));
    }
    if (c === 'open' && method === 'POST') {
      const day = Number(b);
      if (!Number.isInteger(day) || day < 1 || day > 24) return fail(404, 'No such letter.');
      if (!isUnlocked(day, now, tz)) return fail(403, 'Still sealed.', { opensInDays: daysUntil(day, now, tz) });
      await db.prepare('UPDATE letters SET opened=1, opened_at=COALESCE(opened_at,?), opened_by=COALESCE(opened_by,?) WHERE day=?').bind(new Date().toISOString(), me, day).run();
      const r = await db.prepare('SELECT * FROM letters WHERE day=?').bind(day).first();
      return out({ day, title: r.title, body: r.body, openedAt: r.opened_at });
    }
  }

  // ---- bucket list: everything is stamped with who added it ----
  if (a === 'bucket') {
    if (!b && method === 'GET') {
      const { results } = await db.prepare('SELECT * FROM bucket ORDER BY done, id DESC').all();
      return out(results.map(bucketRow));
    }
    if (!b && method === 'POST') {
      const title = str(body.title, 120), note = str(body.note ?? '', 500);
      if (!title || note === null || !CATS.includes(body.category)) return fail(400, 'Give it a title and a category.');
      const r = await db.prepare('INSERT INTO bucket (title,note,category,author) VALUES (?,?,?,?) RETURNING *').bind(title, note, body.category, me).first();
      return out(bucketRow(r), 201);
    }
    const id = Number(b);
    const row = Number.isInteger(id) ? await db.prepare('SELECT * FROM bucket WHERE id=?').bind(id).first() : null;
    if (!row) return fail(404, 'Not found.');
    if (method === 'PATCH') {
      const edits = ['title', 'note', 'category'].some((k) => k in body);
      if (edits && row.author !== me) return fail(403, `Only ${nameOf(row.author)} can edit this one.`); // anyone can tick "done"
      const title = 'title' in body ? str(body.title, 120) : row.title;
      const note = 'note' in body ? str(body.note, 500) : row.note;
      const category = 'category' in body ? body.category : row.category;
      const done = 'done' in body ? (body.done ? 1 : 0) : row.done;
      if (!title || note === null || !CATS.includes(category)) return fail(400, 'Check the title and category.');
      const r = await db.prepare('UPDATE bucket SET title=?,note=?,category=?,done=? WHERE id=? RETURNING *').bind(title, note, category, done, id).first();
      return out(bucketRow(r));
    }
    if (method === 'DELETE') {
      if (row.author !== me) return fail(403, `Only ${nameOf(row.author)} can delete this one.`);
      await db.prepare('DELETE FROM bucket WHERE id=?').bind(id).run();
      return out({ ok: true });
    }
  }

  // ---- map: shared through a 4-digit pin that is made when someone presses the button ----
  if (a === 'map') {
    const isMember = !!(await db.prepare('SELECT 1 FROM map_members WHERE email=?').bind(me).first());
    if (!b && method === 'GET') {
      const any = await db.prepare('SELECT COUNT(*) n FROM map_members').first();
      if (!isMember) return out({ member: false, canCreate: any.n === 0, hasMap: any.n > 0 });
      const pin = await db.prepare('SELECT pin FROM map_pin WHERE id=1').first();
      const { results } = await db.prepare('SELECT * FROM map_shapes ORDER BY id').all();
      return out({ member: true, pin: pin?.pin ?? null, shapes: results.map(shapeRow) });
    }
    if (b === 'pin' && method === 'POST') {
      const any = await db.prepare('SELECT COUNT(*) n FROM map_members').first();
      if (any.n > 0 && !isMember) return fail(403, 'This map already has a pin. Enter it to join.');
      const pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
      await db.batch([
        db.prepare('INSERT INTO map_pin (id,pin,created_by) VALUES (1,?,?) ON CONFLICT(id) DO UPDATE SET pin=excluded.pin, created_by=excluded.created_by, created_at=datetime(\'now\')').bind(pin, me),
        db.prepare('INSERT OR IGNORE INTO map_members (email) VALUES (?)').bind(me),
      ]);
      return out({ pin });
    }
    if (b === 'join' && method === 'POST') {
      const since = Date.now() - 3600e3;
      const tries = await db.prepare('SELECT COUNT(*) n FROM pin_attempts WHERE email=? AND at>?').bind(me, since).first();
      if (tries.n >= 5) return fail(429, 'Too many tries. Please wait an hour.'); // 4 digits is guessable, so slow guessing down
      const row = await db.prepare('SELECT pin FROM map_pin WHERE id=1').first();
      if (!row || String(body.pin) !== row.pin) {
        await db.prepare('INSERT INTO pin_attempts (email,at) VALUES (?,?)').bind(me, Date.now()).run();
        return fail(403, 'That pin does not match.');
      }
      await db.prepare('INSERT OR IGNORE INTO map_members (email) VALUES (?)').bind(me).run();
      return out({ ok: true });
    }
    if (b === 'shapes') {
      if (!isMember) return fail(403, 'Join the map first.');
      if (!c && method === 'POST') {
        const pts = body.points;
        const good = Array.isArray(pts) && pts.length >= 3 && pts.length <= 500 &&
          pts.every((p) => Array.isArray(p) && p.length === 2 && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180);
        const label = str(body.label ?? '', 60);
        if (!good || label === null || !/^#[0-9a-f]{6}$/i.test(body.color || '')) return fail(400, 'That outline does not look right.');
        const r = await db.prepare('INSERT INTO map_shapes (label,color,points,author) VALUES (?,?,?,?) RETURNING *').bind(label, body.color, JSON.stringify(pts), me).first();
        return out(shapeRow(r), 201);
      }
      if (c && method === 'DELETE') {
        const s = await db.prepare('SELECT author FROM map_shapes WHERE id=?').bind(Number(c)).first();
        if (!s) return fail(404, 'Not found.');
        if (s.author !== me) return fail(403, `Only ${nameOf(s.author)} can remove this outline.`);
        await db.prepare('DELETE FROM map_shapes WHERE id=?').bind(Number(c)).run();
        return out({ ok: true });
      }
    }
  }
  return fail(404, 'Not found.');
}
