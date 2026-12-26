const year = document.querySelector('[data-year]');
if (year) year.textContent = new Date().getFullYear();

// ── Request form ──
const form = document.getElementById('request-form');
const input = document.getElementById('idea');
const status = document.getElementById('request-status');
const button = form.querySelector('button[type="submit"]');

const setStatus = (message, kind) => {
  status.className = `request-status ${kind || ''}`.trim();
  status.innerHTML = '';
  if (kind === 'success') {
    status.insertAdjacentHTML('afterbegin',
      '<svg class="check" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/><path d="M7 12.5l3.2 3.2L17 9"/></svg>');
  }
  status.append(document.createTextNode(message));
};

input.addEventListener('input', () => {
  if (status.classList.contains('error')) setStatus('');
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const idea = input.value.trim();
  if (idea.length < 3) {
    setStatus('Please describe your idea in a few words.', 'error');
    input.focus();
    return;
  }

  button.disabled = true;
  form.classList.add('is-sending');
  setStatus('');

  try {
    const response = await fetch('/api/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idea, website: form.website.value }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    form.reset();
    setStatus('Success! Your request was sent.', 'success');
  } catch (error) {
    setStatus(error.message || 'Could not send. Check your connection and try again.', 'error');
  } finally {
    button.disabled = false;
    form.classList.remove('is-sending');
  }
});

// ── Video library (listed in videos.json, newest first) ──
const list = document.getElementById('episodes');
const index = document.getElementById('episode-index');
const count = document.getElementById('library-count');
const empty = document.getElementById('empty-state');

const el = (tag, attrs = {}, text) => {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([key, value]) => value != null && value !== false && node.setAttribute(key, value));
  if (text) node.textContent = text;
  return node;
};

const slugify = (text) => String(text).toLowerCase().normalize('NFKD')
  .replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60);

// Raise subtitles off the bottom edge so they don't sit on top of the player controls.
const liftCues = (track) => {
  track.addEventListener('load', () => {
    Array.from(track.track.cues || []).forEach((cue) => {
      cue.snapToLines = false;
      cue.line = 90;
    });
  });
};

const buildPlayer = (video) => {
  const frame = el('div', { class: 'player' });
  if (!video.src) {
    frame.classList.add('is-soon');
    if (video.poster) frame.style.backgroundImage = `url("${encodeURI(video.poster)}")`;
    const badge = el('div', { class: 'soon-badge' });
    badge.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>');
    badge.append(el('span', {}, 'Coming soon'));
    frame.append(badge);
    return frame;
  }
  const player = el('video', {
    src: video.src, poster: video.poster, controls: '', preload: 'metadata', playsinline: '',
    controlslist: 'nodownload', 'aria-label': video.title || 'Video',
  });
  if (video.captions) {
    const track = el('track', { src: video.captions, kind: 'subtitles', srclang: 'en', label: 'English' });
    player.append(track);
    liftCues(track);
  }
  frame.append(player);
  return frame;
};

const buildEpisode = (video, number, id) => {
  const section = el('article', { class: 'episode reveal', id, 'aria-labelledby': `${id}-title` });

  const head = el('header', { class: 'episode-head' });
  const meta = el('p', { class: 'episode-meta' });
  meta.append(el('span', { class: 'episode-num' }, `No. ${String(number).padStart(2, '0')}`));
  [video.date, video.duration].filter(Boolean).forEach((item) => meta.append(el('span', {}, item)));
  head.append(meta, el('h3', { class: 'episode-title', id: `${id}-title` }, video.title || 'Untitled'));
  if (video.subtitle) head.append(el('p', { class: 'episode-subtitle' }, video.subtitle));
  if (Array.isArray(video.tags) && video.tags.length) {
    const tags = el('ul', { class: 'episode-tags' });
    video.tags.forEach((tag) => tags.append(el('li', {}, tag)));
    head.append(tags);
  }

  section.append(head, buildPlayer(video));

  const notes = Array.isArray(video.notes) ? video.notes : video.notes ? [video.notes] : [];
  if (notes.length) {
    const body = el('div', { class: 'episode-notes' });
    notes.forEach((paragraph) => body.append(el('p', {}, paragraph)));
    section.append(body);
  }

  // Shareable link straight to this section
  const share = el('a', { class: 'episode-link', href: `#${id}` }, 'Link to this video');
  share.addEventListener('click', async (event) => {
    const url = `${location.origin}${location.pathname}#${id}`;
    if (!navigator.clipboard) return;
    event.preventDefault();
    history.replaceState(null, '', `#${id}`);
    try {
      await navigator.clipboard.writeText(url);
      share.textContent = 'Link copied';
      setTimeout(() => { share.textContent = 'Link to this video'; }, 1800);
    } catch {
      location.hash = id;
    }
  });
  section.append(share);
  return section;
};

const reveal = () => {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) return items.forEach((item) => item.classList.add('visible'));
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px 15% 0px' });
  items.forEach((item) => observer.observe(item));
};

fetch('videos.json', { cache: 'no-cache' })
  .then((response) => {
    if (!response.ok) throw new Error(`videos.json returned ${response.status}`);
    return response.json();
  })
  .then((videos) => {
    if (!Array.isArray(videos)) throw new Error('videos.json must be a list: [ {...}, {...} ]');
    const items = videos.filter((video) => video && !video.hidden);
    if (items.length === 0) {
      empty.hidden = false;
      return;
    }

    count.textContent = `${items.length} ${items.length === 1 ? 'video' : 'videos'}`;
    const used = new Set();

    items.forEach((video, i) => {
      // Newest first in the file; numbers count up from the oldest.
      const number = items.length - i;
      let id = slugify(video.id || video.title || `video-${number}`) || `video-${number}`;
      while (used.has(id)) id += '-2';
      used.add(id);

      if (i > 0) list.append(el('hr', { class: 'episode-divider', 'aria-hidden': 'true' }));
      list.append(buildEpisode(video, number, id));

      const jump = el('a', { href: `#${id}` });
      jump.append(el('span', { class: 'index-num' }, String(number).padStart(2, '0')), el('span', {}, video.title || 'Untitled'));
      index.append(jump);
    });

    index.hidden = items.length < 2;
    reveal();
    // Re-apply a #link once the sections exist
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  })
  .catch((error) => {
    console.error(error);
    empty.textContent = 'The video list could not be loaded. If you just edited videos.json, check it for a missing comma or quote.';
    empty.hidden = false;
  });
