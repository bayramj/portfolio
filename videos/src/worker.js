// API for videos.jbayram.com. Static files are served from ./public by Workers Static Assets;
// only /api/* requests reach this script (see run_worker_first in wrangler.jsonc).

const MAX_IDEA = 500;
const MAX_NAME = 60;
const MAX_PER_HOUR = 5; // per visitor, by hashed IP

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });

let schemaReady = false;
async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      idea TEXT NOT NULL,
      name TEXT,
      ip_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS requests_ip_time ON requests (ip_hash, created_at)'),
  ]);
  schemaReady = true;
}

// Store a one-way hash instead of the raw IP; it is only used for rate limiting.
async function hashIp(ip) {
  const data = new TextEncoder().encode(`videos-requests:${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const clean = (value, max) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

async function createRequest(request, env) {
  // Same-origin only: reject cross-site form posts.
  const origin = request.headers.get('Origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return json({ ok: false, error: 'Cross-origin requests are not allowed.' }, 403);
  }
  if (!(request.headers.get('Content-Type') || '').includes('application/json')) {
    return json({ ok: false, error: 'Expected JSON.' }, 415);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'Invalid JSON.' }, 400);
  }

  // Honeypot: real visitors never see or fill this field.
  if (body.website) return json({ ok: true }, 201);

  const idea = clean(body.idea, MAX_IDEA);
  const name = clean(body.name, MAX_NAME);
  if (idea.length < 3) return json({ ok: false, error: 'Please describe your idea in a few words.' }, 400);

  await ensureSchema(env.DB);
  const ipHash = await hashIp(request.headers.get('CF-Connecting-IP') || 'unknown');

  const { recent } = await env.DB
    .prepare("SELECT COUNT(*) AS recent FROM requests WHERE ip_hash = ? AND created_at > datetime('now', '-1 hour')")
    .bind(ipHash)
    .first();
  if (recent >= MAX_PER_HOUR) {
    return json({ ok: false, error: 'You have sent several ideas recently. Please try again in a little while.' }, 429);
  }

  await env.DB.prepare('INSERT INTO requests (idea, name, ip_hash) VALUES (?, ?, ?)')
    .bind(idea, name || null, ipHash)
    .run();

  return json({ ok: true }, 201);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/requests') {
      if (request.method === 'POST') {
        try {
          return await createRequest(request, env);
        } catch (err) {
          console.error('request failed', err);
          return json({ ok: false, error: 'Something went wrong. Please try again.' }, 500);
        }
      }
      return json({ ok: false, error: 'Method not allowed.' }, 405);
    }

    if (url.pathname.startsWith('/api/')) return json({ ok: false, error: 'Not found.' }, 404);
    return env.ASSETS.fetch(request);
  },
};
