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

// ── Videos (listed in videos.json) ──
const grid = document.getElementById('video-grid');
const empty = document.getElementById('empty-state');

const el = (tag, attrs = {}, text) => {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([key, value]) => value != null && node.setAttribute(key, value));
  if (text) node.textContent = text;
  return node;
};

// Raise subtitles off the bottom edge so they don't sit on top of the player controls.
const liftCues = (track) => {
  track.addEventListener('load', () => {
    Array.from(track.track.cues || []).forEach((cue) => {
      cue.snapToLines = false;
      cue.line = 90;
    });
  });
};

fetch('videos.json', { cache: 'no-cache' })
  .then((response) => (response.ok ? response.json() : []))
  .catch(() => [])
  .then((videos) => {
    if (!Array.isArray(videos) || videos.length === 0) {
      empty.hidden = false;
      return;
    }
    videos.forEach((video) => {
      const card = el('article', { class: 'video-card' });
      const player = el('video', { src: video.src, poster: video.poster, controls: '', preload: 'metadata', playsinline: '' });
      if (video.captions) {
        const track = el('track', { src: video.captions, kind: 'subtitles', srclang: 'en', label: 'English' });
        player.append(track);
        liftCues(track);
      }
      const body = el('div', { class: 'video-body' });
      if (video.date) body.append(el('p', { class: 'video-date' }, video.date));
      body.append(el('h3', {}, video.title || 'Untitled'));
      if (video.description) body.append(el('p', {}, video.description));
      card.append(player, body);
      grid.append(card);
    });
  });
