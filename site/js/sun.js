// Where the sun is straight overhead right now (the "subsolar point"), so the globe can draw
// day and night on the right side of the Earth. Pure maths, no page code, so the tests check it.
// Accurate to well under a degree, plenty for a picture (NOAA's low-precision formulas).
const RAD = Math.PI / 180;
const wrap180 = (x) => ((x + 540) % 360 + 360) % 360 - 180;

export function sunPosition(date = new Date()) {
  const n = date.getTime() / 86400000 + 2440587.5 - 2451545.0;     // days since noon, 1 Jan 2000
  const L = (280.460 + 0.9856474 * n) % 360;                        // mean longitude
  const g = ((357.528 + 0.9856003 * n) % 360) * RAD;                // mean anomaly
  const lambda = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD;   // ecliptic longitude
  const eps = (23.439 - 0.0000004 * n) * RAD;                       // tilt of the Earth
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));          // declination = subsolar latitude
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) / RAD;
  const gmst = (280.46061837 + 360.98564736629 * n) % 360;          // Earth's turn, in degrees
  return { lat: dec / RAD, lng: wrap180(ra - gmst) };
}
