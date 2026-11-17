// A small speed bump for wrong PINs: N misses, then a short wait. It lives in this
// browser only, so it stops fumbling and guessing at the screen, not a determined attacker.
import { CONFIG } from './config.js';

const read = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; }
};
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* storage blocked */ } };

export function waitLeft(key) {
  const s = read(key);
  return Math.max(0, Math.ceil((s.until - Date.now()) / 1000));
}

export function miss(key) {
  const s = read(key);
  s.n += 1;
  if (s.n >= CONFIG.lockoutTries) {
    write(key, { n: 0, until: Date.now() + CONFIG.lockoutMinutes * 60000 });
    return 0;                                   // no tries left: the wait has started
  }
  write(key, s);
  return CONFIG.lockoutTries - s.n;
}

export function clear(key) { write(key, { n: 0, until: 0 }); }

export function waitText(sec) {
  return sec >= 60 ? Math.ceil(sec / 60) + ' minutes' : sec + ' seconds';
}
