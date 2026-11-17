// Letter lock rules. Pure functions so they can be tested without a server.
export const YEAR = 2026;
const pad = (n) => String(n).padStart(2, '0');

export function safeTz(tz) {
  try { new Intl.DateTimeFormat('en-CA', { timeZone: tz }); return tz; } catch { return 'UTC'; }
}
// "YYYY-MM-DD" for the viewer's calendar day.
export function localYmd(now, tz) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: safeTz(tz) }).format(now);
}
export function isUnlocked(day, now, tz, year = YEAR) {
  return localYmd(now, tz) >= `${year}-12-${pad(day)}`; // ISO strings sort like dates
}
export function daysUntil(day, now, tz, year = YEAR) {
  const [y, m, d] = localYmd(now, tz).split('-').map(Number);
  return Math.max(0, Math.round((Date.UTC(year, 11, day) - Date.UTC(y, m - 1, d)) / 864e5));
}
