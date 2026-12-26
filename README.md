# Portfolio

Single-page personal site for marketing operations and automation work. Plain HTML, CSS, and JavaScript with no build step, no frameworks, no third-party requests, no trackers.

## Structure

| Path | Purpose |
| --- | --- |
| `index.html` | Page markup, SEO/Open Graph meta, JSON-LD |
| `styles.css` | All styles (design tokens at the top under `:root`) |
| `script.js` | Mobile nav, scroll reveal, active-section nav, card spotlight |
| `fonts/` | Self-hosted Inter and JetBrains Mono (variable, latin subset, OFL) |
| `favicon.svg`, `*.png`, `favicon.ico` | Icons, generated from `favicon.svg` |
| `og-image.png` | 1200x630 social preview image |
| `robots.txt` | Allows crawling so search engines can read the noindex instruction |
| `wrangler.jsonc`, `.assetsignore` | Cloudflare Workers deploy config and files excluded from publishing |

## Local preview

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

Any static file server works. Opening `index.html` directly from disk also works.

## Configuration notes

- **Deployment**: Cloudflare Workers Builds deploys the repo root as static assets using `wrangler.jsonc`. Pushes to the production branch go live; other branches upload a preview version. Anything listed in `.assetsignore` is not published.
- **Search visibility**: the site is deliberately excluded from search results via `<meta name="robots" content="noindex">` in `index.html` and `X-Robots-Tag: noindex` in `_headers`. Do not block crawling in `robots.txt`, or search engines cannot see the noindex. To make the site searchable again, remove both.
- **Domain**: Open Graph and JSON-LD URLs in `index.html` use `https://jbayram.com/`. Update them if the domain changes.
- **Contact links**: the contact section links only to GitHub. To add an email, use a forwarding alias rather than a personal inbox, and add another `.button` link inside `.contact-actions`.
- **Colors and type**: change the custom properties in `:root` at the top of `styles.css`.

## videos.jbayram.com

The `videos/` folder is a separate site, deployed by its own Cloudflare Worker (`videos`) connected to this same repository with root directory `/videos`. The main site does not publish this folder (see `.assetsignore`).

| Path | Purpose |
| --- | --- |
| `videos/public/` | Static page: `index.html`, `styles.css`, `app.js`, fonts, icons |
| `videos/public/videos.json` | The list of videos shown on the page |
| `videos/src/worker.js` | `POST /api/requests`: validates and stores video requests in D1 |
| `videos/wrangler.jsonc` | Worker config: static assets, D1 binding `DB` |

**Adding a video.** Video files are too large for Git (GitHub rejects files over 100 MB, and Workers static assets cap files at 25 MiB). Upload them to a Cloudflare R2 bucket with public access on a subdomain (e.g. `media.jbayram.com`), then add an entry to `videos/public/videos.json`:

```json
[
  {
    "title": "Avengers: Doomsday review",
    "description": "Spoiler-free first impressions.",
    "date": "Jan 2027",
    "src": "https://media.jbayram.com/doomsday-review.mp4",
    "poster": "https://media.jbayram.com/doomsday-review.jpg",
    "captions": "https://media.jbayram.com/doomsday-review.vtt"
  }
]
```

Only `title` and `src` are required. Newest first is up to you; entries show in file order.

**Reading requests.** Cloudflare dashboard → Storage & databases → D1 → the `videos` database → Console:

```sql
SELECT id, created_at, idea FROM requests ORDER BY id DESC;
```

**Spam protection.** Requests are limited to 3–500 characters, a hidden honeypot field drops simple bots, cross-site posts are rejected, and each visitor is limited to 5 requests per hour. Visitor IPs are never stored, only a one-way hash used for the rate limit.

**Local preview.**

```sh
cd videos
npx wrangler dev        # http://localhost:8787, with a local D1 database
```
