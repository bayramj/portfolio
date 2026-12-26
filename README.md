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
| `videos/public/videos.json` | The video list: one entry per section on the page |
| `videos/src/worker.js` | `POST /api/requests` (stores requests in D1) and `/media/*` (streams files from R2) |
| `videos/wrangler.jsonc` | Worker config: static assets, D1 binding `DB`, R2 binding `MEDIA` |

### Adding a video

1. **Upload the file** to the Worker's private R2 bucket. Find its name under Workers & Pages → `videos` → Settings → Bindings → `MEDIA`, then open it under R2 Object Storage → Upload. Use simple file names without spaces, e.g. `doomsday-review.mp4`. If the dashboard refuses a very large file, upload with [rclone](https://developers.cloudflare.com/r2/examples/rclone/) instead. Keep the bucket private (no public access or custom domain): the Worker serves the files, so a login in front of the site also covers the videos.
2. **Add an entry** at the top of `videos/public/videos.json` (newest first). File names in the bucket are referenced as `/media/<file name>`:

```json
[
  {
    "title": "Avengers: Doomsday review",
    "subtitle": "Spoiler-free first impressions, plus what it sets up next.",
    "date": "Jan 2027",
    "duration": "18 min",
    "tags": ["Review", "Marvel"],
    "src": "/media/doomsday-review.mp4",
    "poster": "/media/doomsday-review.jpg",
    "captions": "/media/doomsday-review.vtt",
    "notes": [
      "First paragraph shown under the video.",
      "Second paragraph."
    ]
  },
  {
    "title": "The previous video",
    "src": "/media/previous.mp4"
  }
]
```

3. **Merge to `master`.** The `videos` Worker redeploys in a minute or two.

| Field | Required | What it does |
| --- | --- | --- |
| `title` | yes | Section heading; also used for the section's link (`#avengers-doomsday-review`) |
| `subtitle` | no | Subheading under the title |
| `src` | no | The video. Leave it out to show a "Coming soon" card |
| `poster` | no | Image shown before the video plays (and behind "Coming soon") |
| `date`, `duration` | no | Shown above the title, e.g. `"Jan 2027"`, `"18 min"` |
| `tags` | no | Small labels under the subheading |
| `notes` | no | Paragraph(s) under the video: a string or a list of strings |
| `captions` | no | A `.vtt` subtitle file |
| `id` | no | Custom link name for the section, instead of one made from the title |
| `hidden` | no | `true` keeps the entry in the file but off the page |

Sections are numbered automatically, counting up from the oldest (bottom) entry. A divider separates each section, and a row of jump links appears once there are two or more videos. If the page says the list could not be loaded, `videos.json` has a syntax error, usually a missing comma between entries or a trailing comma after the last one.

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

**Subscriber-only access (optional).** The site is public to anyone with the link. To limit it to specific people, use Cloudflare Access (Zero Trust): add a self-hosted application for `videos.jbayram.com` with a policy that allows a list of email addresses. Visitors then sign in with a one-time code sent to their email. Because videos are streamed through the Worker from a private bucket, the login covers the video files too.
