// API and media for videos.jbayram.com. Static files are served from ./public by Workers Static Assets;
// only /api/* and /media/* requests reach this script (see run_worker_first in wrangler.jsonc).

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

// Stream a file from the private R2 bucket. Supports range requests so the player can seek,
// and conditional requests so browsers can reuse what they already downloaded.
async function serveMedia(request, env, key) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405 });
  }
  if (!key || key.includes('..')) return new Response('Not found', { status: 404 });

  const object = await env.MEDIA.get(key, { range: request.headers, onlyIf: request.headers });
  if (object === null) return new Response('Not found', { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('ETag', object.httpEtag);
  headers.set('Accept-Ranges', 'bytes');
  // Private: these files may sit behind a login, so shared caches must not store them.
  headers.set('Cache-Control', 'private, max-age=3600');
  headers.set('X-Robots-Tag', 'noindex');
  if (!headers.has('Content-Type')) headers.set('Content-Type', guessType(key));

  // onlyIf matched the browser's cached copy: nothing to send.
  if (!('body' in object)) return new Response(null, { status: 304, headers });

  let status = 200;
  let length = object.size;
  if (object.range && request.headers.has('Range')) {
    const { offset: start, length: size, suffix } = object.range;
    const offset = suffix != null ? object.size - suffix : start ?? 0;
    length = suffix != null ? suffix : size ?? object.size - offset;
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${object.size}`);
    status = 206;
  }
  headers.set('Content-Length', String(length));

  return new Response(request.method === 'HEAD' ? null : object.body, { status, headers });
}

const TYPES = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', vtt: 'text/vtt', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const guessType = (key) => TYPES[key.split('.').pop().toLowerCase()] || 'application/octet-stream';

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

    if (url.pathname.startsWith('/media/')) {
      try {
        return await serveMedia(request, env, decodeURIComponent(url.pathname.slice('/media/'.length)));
      } catch (err) {
        console.error('media failed', err);
        return new Response('Something went wrong', { status: 500 });
      }
    }
    return env.ASSETS.fetch(request);
  },
};
