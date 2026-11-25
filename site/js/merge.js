// How two copies of the book become one. Pure functions, no page code, so the Node
// tests can check them. Every synced thing is an item with an `id` and `u` (last edit time).
//
// The rules, in plain words:
//   - the newer edit wins;
//   - "opened at" and "unlocked at" keep the EARLIEST time, so a letter never looks unread again;
//   - a delete leaves a small marker (a tombstone) so the other device deletes it too;
//   - adding the same thing again after a delete (newer time) brings it back.

// kind -> the list in the book that holds it
export const KINDS = { letter: 'letters', pin: 'pins', bucket: 'bucket', read: 'reads', country: 'countries', edit: 'edits' };

const tkey = (kind, id) => kind + ':' + id;

// x = this device's copy, y = the other device's copy of the same item.
export function mergeItem(x, y) {
  const merged = Object.assign({}, (y.u || 0) > (x.u || 0) ? y : x);
  merged.u = Math.max(x.u || 0, y.u || 0);
  ['unlockedAt', 'openedAt'].forEach((k) => {
    if (x[k] || y[k]) merged[k] = Math.min(x[k] || Infinity, y[k] || Infinity);
  });
  return merged;
}

export function mergeLists(a, b) {
  const m = new Map(a.map((x) => [x.id, x]));
  b.forEach((y) => { const x = m.get(y.id); m.set(y.id, x ? mergeItem(x, y) : y); });
  return Array.from(m.values());
}

// Delete on this device: drop the item and remember when, so the delete can travel.
export function removeItem(state, kind, id, now = Date.now()) {
  const list = state[KINDS[kind]];
  const i = list.findIndex((x) => x.id === id);
  if (i >= 0) list.splice(i, 1);
  state.gone[tkey(kind, id)] = Math.max(now, state.gone[tkey(kind, id)] || 0);
}

// One item from the other device (an item, or {deleted: true, u}). Changes `state` in place
// and returns what this device now holds for it, so the caller can tell whether this device
// knows something newer that must be sent back.
export function applyIncoming(state, kind, id, payload) {
  const list = state[KINDS[kind]];
  if (!list || !payload || typeof payload !== 'object') return null;
  const gk = tkey(kind, id);
  const tomb = state.gone[gk] || 0;
  const i = list.findIndex((x) => x.id === id);
  const local = i >= 0 ? list[i] : null;

  if (payload.deleted) {
    const t = Math.max(tomb, payload.u || 0);
    if (local && (local.u || 0) > t) return local;          // added again here after that delete
    if (local) list.splice(i, 1);
    state.gone[gk] = t;
    return { deleted: true, u: t };
  }
  if (payload.id !== id) return null;
  if (!local && tomb >= (payload.u || 0)) return { deleted: true, u: tomb };   // deleted here, later
  const merged = local ? mergeItem(local, payload) : payload;
  if (local) list[i] = merged; else list.push(merged);
  delete state.gone[gk];
  return merged;
}

// Everything this device would send: every item, and every tombstone.
export function localPayloads(state) {
  const out = [];
  Object.entries(KINDS).forEach(([kind, name]) => {
    (state[name] || []).forEach((x) => out.push({ kind, id: x.id, payload: x }));
  });
  Object.entries(state.gone || {}).forEach(([gk, u]) => {
    const at = gk.indexOf(':');
    const kind = gk.slice(0, at);
    if (KINDS[kind]) out.push({ kind, id: gk.slice(at + 1), payload: { deleted: true, u } });
  });
  return out;
}
