// Loads Playwright (the robot browser the checks use). If it is not installed yet, says how
// to install it in plain words instead of a long error.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright');
} catch (e) {
  console.error('\nThis check needs Playwright, a robot browser. In the repo folder, run once:\n\n  npm install\n\nThen try again.\n');
  process.exit(1);
}
export const { chromium } = pw;
