// Runs after `npm install`. On your computer: downloads the robot browser the checks use.
// On build servers (Cloudflare, GitHub) it does nothing: they set CI, and the site itself
// needs no browser to deploy. A failed download never fails the install.
import { execSync } from 'node:child_process';

if (process.env.CI) {
  console.log('Build server (CI): not downloading the robot browser.');
} else {
  try { execSync('npx playwright install chromium', { stdio: 'inherit' }); }
  catch (e) { console.warn('\nCould not download the robot browser now. Later, run:  npx playwright install chromium\n'); }
}
