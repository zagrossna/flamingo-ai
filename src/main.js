import './style.css';
import { initScene } from './scene.js';

import { createSound } from './sound.js';

const scene = initScene(document.getElementById('bg'));
const sound = createSound();

// ---------- intro loader ----------
document.body.classList.add('locked');
history.scrollRestoration = 'manual';
scrollTo(0, 0);
(() => {
  const pct = document.getElementById('loader-pct');
  const bar = document.getElementById('loader-bar');
  const actions = document.querySelector('.loader-actions');
  const buttons = actions.querySelectorAll('button');
  let p = 0;
  let assetsReady = false;
  Promise.all([document.fonts?.ready, new Promise((r) => setTimeout(r, 600))]).then(() => (assetsReady = true));
  const t = setInterval(() => {
    const cap = assetsReady ? 100 : 86;
    p = Math.min(cap, p + Math.max(1, (cap - p) * 0.08));
    pct.textContent = String(Math.floor(p)).padStart(3, '0');
    bar.style.width = p + '%';
    if (p >= 100) {
      clearInterval(t);
      actions.classList.add('ready');
      buttons.forEach((b) => (b.disabled = false));
    }
  }, 40);
  const enter = (withSound) => {
    if (withSound) sound.enable();
    setSoundUi();
    document.getElementById('loader').classList.add('gone');
    document.body.classList.remove('locked');
    scene.intro();
    sound.click();
  };
  document.getElementById('enter-sound').onclick = () => enter(true);
  document.getElementById('enter-mute').onclick = () => enter(false);
})();

const soundBtn = document.getElementById('sound-toggle');
function setSoundUi() {
  soundBtn.classList.toggle('on', sound.on);
  soundBtn.querySelector('span').textContent = sound.on ? 'SOUND ON' : 'SOUND OFF';
}
soundBtn.onclick = () => {
  sound.on ? sound.disable() : sound.enable();
  setSoundUi();
};
document.addEventListener('mouseover', (e) => {
  if (e.target.closest?.('a, button, .card')) sound.hover();
});
document.addEventListener('click', (e) => {
  if (e.target.closest?.('a, .chip, .card')) sound.click();
});

const STYLES = [
  { id: 'none', label: 'raw', suffix: '' },
  { id: 'photo', label: 'photo', suffix: ', ultra realistic photograph, 35mm, cinematic lighting' },
  { id: 'anime', label: 'anime', suffix: ', anime style, vibrant colors, detailed background' },
  { id: '3d', label: '3d', suffix: ', 3d render, octane, soft studio light, highly detailed' },
  { id: 'ice', label: 'frozen', suffix: ', made of translucent ice and glass, frosty, cold blue light' },
  { id: 'neon', label: 'neon', suffix: ', synthwave, neon pink glow, retro futuristic' },
  { id: 'oil', label: 'oil', suffix: ', oil painting, thick brush strokes' },
];
const RATIOS = [
  { id: '1:1', w: 1024, h: 1024 },
  { id: '16:9', w: 1344, h: 768 },
  { id: '9:16', w: 768, h: 1344 },
  { id: '4:3', w: 1152, h: 864 },
];
const MODELS = [{ id: 'fast' }, { id: 'flux' }];

const RANDOM_PROMPTS = [
  'a pink flamingo frozen inside a block of glacier ice, cinematic light',
  'a crystal flamingo standing on a frozen lake under the northern lights',
  'ancient persian garden with flamingos, golden hour, miniature painting',
  'cyberpunk tehran street in the rain, neon signs, cinematic',
  'a tiny astronaut flamingo floating among pastel planets',
  'underwater city with bioluminescent coral towers',
  'a cat wearing samurai armor, dramatic portrait',
  'a minimal white research station on an ice field, foggy, wireframe overlay',
];

const GALLERY = [
  { p: 'a pink flamingo standing in a misty frozen lake at sunrise, cinematic', seed: 11 },
  { p: 'crystal flamingo sculpture made of ice, studio lighting, 3d render', seed: 22 },
  { p: 'neon flamingo sign glowing over a snowy city street at night', seed: 33 },
  { p: 'flock of flamingos flying over white salt flats, aerial photography', seed: 44 },
  { p: 'origami flamingo made of pink paper on a white table', seed: 55 },
  { p: 'flamingo astronaut on the moon, retro poster', seed: 66 },
  { p: 'watercolor flamingo with tropical leaves', seed: 77 },
  { p: 'low poly flamingo on an iceberg, isometric, pastel colors', seed: 88 },
];

const state = { style: 'none', ratio: '1:1', model: 'fast', keyed: false, history: loadHistory() };

// All generation goes through our own /api/image (Vercel function) so the API key stays server-side.
function buildUrl({ prompt, w, h, seed, model }) {
  return '/api/image?' + new URLSearchParams({ prompt, w, h, seed, model });
}
fetch('/api/image?status=1')
  .then((r) => r.json())
  .then((s) => { state.keyed = !!s.keyed; })
  .catch(() => {});

// ---------- text scramble ----------
const GLYPHS = '!<>-_\\/[]{}—=+*^?#01';
function scramble(el, final = el.dataset.text || el.textContent) {
  el.dataset.text = final;
  let frame = 0;
  const total = 18;
  cancelAnimationFrame(el._raf);
  const step = () => {
    let out = '';
    for (let i = 0; i < final.length; i++) {
      const reveal = (i / final.length) * total;
      out += frame >= reveal || final[i] === ' ' ? final[i] : GLYPHS[(Math.random() * GLYPHS.length) | 0];
    }
    el.textContent = out;
    if (frame++ < total + 2) el._raf = requestAnimationFrame(step);
    else el.textContent = final;
  };
  step();
}
document.querySelectorAll('[data-scramble]').forEach((el) => {
  scramble(el);
  el.addEventListener('mouseenter', () => scramble(el));
});

// ---------- chips ----------
function renderChips(el, items, key, labelFn = (i) => i.id) {
  el.innerHTML = '';
  for (const it of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (state[key] === it.id ? ' on' : '');
    b.textContent = labelFn(it);
    b.onclick = () => { state[key] = it.id; renderChips(el, items, key, labelFn); };
    el.appendChild(b);
  }
}
renderChips(document.getElementById('styles'), STYLES, 'style', (s) => s.label);
renderChips(document.getElementById('ratios'), RATIOS, 'ratio');
renderChips(document.getElementById('models'), MODELS, 'model');

// ---------- generate ----------
const $ = (id) => document.getElementById(id);
const promptEl = $('prompt');
const goBtn = $('go');
const statusEl = $('status');
const result = $('result');
const frame = result.querySelector('.frame');
const img = $('result-img');
const meta = $('result-meta');
const dl = $('download');

function setStatus(text, busy) {
  statusEl.classList.toggle('busy', busy);
  scramble(statusEl, text);
}

function generate(seed = Math.floor(Math.random() * 1e9)) {
  const raw = promptEl.value.trim();
  if (!raw) return promptEl.focus();
  if (Date.now() < cooldownUntil || goBtn.classList.contains('loading')) return;
  const style = STYLES.find((s) => s.id === state.style);
  const ratio = RATIOS.find((r) => r.id === state.ratio);
  const url = buildUrl({ prompt: raw + style.suffix, w: ratio.w, h: ratio.h, seed, model: state.model });

  goBtn.disabled = true;
  goBtn.classList.add('loading');
  scene.setBusy(true);
  setStatus('● RENDERING', true);
  sound.busy();
  result.classList.remove('hidden');
  frame.classList.remove('done');
  frame.style.aspectRatio = `${ratio.w} / ${ratio.h}`;
  img.classList.remove('ready');
  meta.textContent = `SEED ${seed} · ${ratio.id} · ${state.model.toUpperCase()}`;
  result.scrollIntoView({ behavior: 'smooth', block: 'center' });

  const loader = new Image();
  loader.onload = () => {
    img.src = url;
    img.alt = raw;
    img.classList.add('ready');
    frame.classList.add('done');
    dl.href = url;
    setStatus('● DONE', false);
    sound.chime();
    finish();
    addHistory({ prompt: raw, url, seed });
  };
  loader.onerror = () => {
    frame.classList.add('done');
    setStatus('● ERROR', false);
    meta.textContent = 'سرویس تصویر الان شلوغه یا جواب نداد — کمی بعد دوباره امتحان کن.';
    finish();
  };
  loader.src = url;
}
function finish() {
  goBtn.classList.remove('loading');
  scene.setBusy(false);
  startCooldown();
}

$('form').addEventListener('submit', (e) => { e.preventDefault(); generate(); });
promptEl.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) generate(); });
$('again').onclick = () => generate();
$('surprise').onclick = () => {
  promptEl.value = RANDOM_PROMPTS[(Math.random() * RANDOM_PROMPTS.length) | 0];
  promptEl.focus();
};

// ---------- history ----------
function loadHistory() {
  try { return JSON.parse(localStorage.getItem('flamingo-history') || '[]'); } catch { return []; }
}
function addHistory(item) {
  state.history = [item, ...state.history.filter((h) => h.url !== item.url)].slice(0, 24);
  try { localStorage.setItem('flamingo-history', JSON.stringify(state.history)); } catch {}
  renderHistory();
}
function card({ prompt, url }, i, onClick) {
  const c = document.createElement('div');
  c.className = 'card';
  c.innerHTML = '<div class="img"><img loading="lazy" alt="" /></div><span class="idx"></span><p></p>';
  c.querySelector('img').src = url;
  c.querySelector('img').alt = prompt;
  c.querySelector('.idx').textContent = String(i + 1).padStart(3, '0');
  c.querySelector('p').textContent = prompt;
  c.onclick = onClick || (() => openLightbox(url, prompt));
  return c;
}
function renderHistory() {
  const grid = $('history-grid');
  grid.innerHTML = '';
  state.history.forEach((h, i) => grid.appendChild(card(h, i)));
  $('history-empty').classList.toggle('hidden', state.history.length > 0);
}
renderHistory();

// ---------- samples ----------
// Text-only cards: the free image API allows ~1 image / 45s per visitor,
// so samples must not spend that quota.
GALLERY.forEach(({ p }, i) => {
  const c = document.createElement('button');
  c.type = 'button';
  c.className = 'card sample';
  c.innerHTML = '<span class="idx"></span><p></p><span class="use">USE PROMPT →</span>';
  c.querySelector('.idx').textContent = String(i + 1).padStart(3, '0');
  c.querySelector('p').textContent = p;
  c.onclick = () => {
    promptEl.value = p;
    $('create').scrollIntoView({ behavior: 'smooth' });
    promptEl.focus({ preventScroll: true });
  };
  $('gallery-grid').appendChild(c);
});

// ---------- cooldown (free tier: 1 image / 45s) ----------
const COOLDOWN = 45;
let cooldownUntil = 0;
function startCooldown() {
  if (state.keyed) { goBtn.disabled = false; return; }
  cooldownUntil = Date.now() + COOLDOWN * 1000;
  const label = goBtn.querySelector('.label');
  const t = setInterval(() => {
    const left = Math.ceil((cooldownUntil - Date.now()) / 1000);
    if (left <= 0) {
      clearInterval(t);
      label.textContent = 'بساز ←';
      goBtn.disabled = false;
      return;
    }
    goBtn.disabled = true;
    label.textContent = `${left} ثانیه`;
  }, 250);
}

// ---------- lightbox ----------
const lb = $('lightbox');
function openLightbox(url, prompt) {
  lb.querySelector('img').src = url;
  lb.querySelector('p').textContent = prompt;
  lb.classList.remove('hidden');
}
lb.onclick = () => lb.classList.add('hidden');
document.addEventListener('keydown', (e) => e.key === 'Escape' && lb.classList.add('hidden'));

// ---------- HUD: progress, coords, active section ----------
const bar = $('progress-bar');
const coords = $('coords');
const label = $('section-label');
const SECTIONS = [
  ['intro', '00 — INTRO'],
  ['create', '01 — CREATE'],
  ['history', '02 — ARCHIVE'],
  ['gallery', '03 — SAMPLES'],
];
window.addEventListener('scroll', () => {
  const max = document.documentElement.scrollHeight - innerHeight;
  bar.style.width = `${max > 0 ? (scrollY / max) * 100 : 0}%`;
}, { passive: true });
window.addEventListener('pointermove', (e) => {
  coords.textContent = `X ${(e.clientX / innerWidth).toFixed(3)} / Y ${(e.clientY / innerHeight).toFixed(3)}`;
});
const navLinks = [...document.querySelectorAll('.hud nav a')];
const io = new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (!en.isIntersecting) return;
    const found = SECTIONS.find(([id]) => id === en.target.id);
    if (found && label.dataset.text !== found[1]) scramble(label, found[1]);
    navLinks.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + en.target.id));
  });
}, { threshold: 0.35 });
SECTIONS.forEach(([id]) => io.observe($(id)));
