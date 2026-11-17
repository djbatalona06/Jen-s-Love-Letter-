// Sign-in = Cloudflare Access (email one-time PIN). Access puts a signed JWT on every request;
// we check the signature, audience and expiry, then check the email is on our two-person list.
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const json = (part) => JSON.parse(new TextDecoder().decode(b64(part)));

// Pure + testable: returns the verified payload or throws.
export async function verifyJwt(token, { jwks, aud, iss, now = Date.now() }) {
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) throw new Error('malformed');
  const header = json(h);
  const jwk = jwks.keys.find((k) => k.kid === header.kid);
  if (header.alg !== 'RS256' || !jwk) throw new Error('unknown key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new Error('bad signature');
  const claims = json(p);
  const audOk = [].concat(claims.aud).includes(aud);
  if (!audOk || claims.iss !== iss || claims.exp * 1000 < now) throw new Error('bad claims');
  return claims;
}

let jwksCache; // ponytail: per-isolate cache, no expiry handling; Cloudflare rotates keys rarely, a redeploy refreshes it.
async function getJwks(team) {
  jwksCache ??= await (await fetch(`https://${team}/cdn-cgi/access/certs`)).json();
  return jwksCache;
}

const allowed = (env) => (env.ALLOWED_EMAILS || '').toLowerCase().split(',').map((e) => e.trim()).filter(Boolean);

// Returns the signed-in person's email, or null. Never trusts anything the page can forge.
export async function getUser(request, env) {
  let email = null;
  if (env.DEV_AUTH === '1') email = request.headers.get('x-dev-user'); // local only: .dev.vars is never deployed
  if (!email) {
    const token = request.headers.get('cf-access-jwt-assertion');
    if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return null;
    try {
      const c = await verifyJwt(token, { jwks: await getJwks(env.ACCESS_TEAM_DOMAIN), aud: env.ACCESS_AUD, iss: `https://${env.ACCESS_TEAM_DOMAIN}` });
      email = c.email;
    } catch { return null; }
  }
  email = (email || '').toLowerCase();
  return allowed(env).includes(email) ? email : null;
}
