// The site's Worker. Every file in ./site is served straight by Cloudflare (static assets)
// before this code runs. This code only answers /api/sync, the two-phone sync.
import { handleSync, d1Store } from './sync-core.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/sync') return handleSync(request, d1Store(env.DB));
    return env.ASSETS.fetch(request);
  }
};
