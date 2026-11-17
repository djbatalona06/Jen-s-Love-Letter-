// One clock for the whole site, so the date lock and the rotating PIN agree.
// Test hooks (only on localhost or a file:// page):
//   ?date=2026-12-05   pretend today is that date
//   ?preview=1         open every date lock
const params = new URLSearchParams(location.search);
const local = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

let fake = null;
if (local && /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '')) {
  const [y, m, d] = params.get('date').split('-').map(Number);
  fake = new Date(Date.UTC(y, m - 1, d, 17, 0, 0));   // midday in New York
}

export const previewAll = local && params.get('preview') === '1';
export const now = () => (fake ? new Date(fake.getTime()) : new Date());
