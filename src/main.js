import './style.css';
import { initScene } from './scene.js';

import { createSound } from './sound.js';

// ---------- language (FA / EN) ----------
const I18N = {
  en: {
    title: 'Flamingo AI — text to image',
    scroll: 'Scroll down to discover.',
    soundOn: 'Sound: On', soundOff: 'Sound: Off',
    enterSound: 'ENTER WITH SOUND', enterMute: 'ENTER MUTED', headphones: 'BEST EXPERIENCED WITH HEADPHONES',
    hintCreate: '▸ Click the crystal to create',
    hintArchive: '▸ Click the crystal to open your archive',
    genHead: 'PORTFOLIO_01 / GENERATOR',
    placeholder: 'a lone research station on a glacier, fog, cinematic light...',
    optStyle: 'STYLE', optModel: 'MODEL',
    go: 'Create', again: '↻ AGAIN', open: '↓ OPEN',
    idle: '● IDLE', rendering: '● RENDERING', done: '● DONE', error: '● ERROR',
    errorMsg: 'The image service is busy or did not answer — try again in a moment.',
    archiveHead: 'ARCHIVE_02 / YOUR IMAGES',
    empty: 'No images yet. Scroll back up, click the create crystal and write your first prompt.',
    connect: 'Connect',
    connectSub: 'Follow the project and the person behind it.<br />Pick a channel below — use ← → and click the icon to visit.',
    lblGen: 'GENERATOR_01<br>PROMPT → IMAGE', lblCreate: '▸ CLICK TO CREATE',
    lblArchive: 'ARCHIVE_02<br>YOUR IMAGES', lblOpen: '▸ CLICK TO OPEN',
    s_natural: 'natural', s_ice: 'frozen', s_neon: 'neon', s_anime: 'anime',
    m_fast: '720', m_hq: '1080', ctrlEnter: 'Ctrl + Enter',
    chatBtn: 'Ask Flamingo', chatSub: 'assistant · prompt ideas & help', chatPh: 'Ask anything, or describe an image idea...',
    chatHello: 'Hi! I can explain how the site works or help you write a better image prompt. What would you like to make?',
    chatErr: 'The assistant is not available right now. Please try again in a moment.', chatBusy: 'Too many messages. Wait a few minutes and try again.', chatOff: 'The chat assistant is not set up yet.', chatUse: 'Use this prompt',
    instagram: 'Instagram', facebook: 'Facebook', x: 'X / Twitter', youtube: 'YouTube',
  },
  fa: {
    title: 'Flamingo AI — تولید تصویر با هوش مصنوعی',
    scroll: 'برای کشف کردن اسکرول کن.',
    soundOn: 'صدا: روشن', soundOff: 'صدا: خاموش',
    enterSound: 'ورود با صدا', enterMute: 'ورود بی‌صدا', headphones: 'با هدفون تجربه‌ی بهتری داری',
    hintCreate: '▸ روی کریستال کلیک کن تا عکس بسازی',
    hintArchive: '▸ روی کریستال کلیک کن تا آرشیوت باز بشه',
    genHead: 'ساخت تصویر',
    placeholder: 'یه ایستگاه تحقیقاتی تنها روی یخچال، مه، نور سینمایی...',
    optStyle: 'سبک', optModel: 'مدل',
    go: 'بساز', again: '↻ دوباره', open: '↓ باز کردن',
    idle: '● آماده', rendering: '● در حال ساخت', done: '● ساخته شد', error: '● خطا',
    errorMsg: 'سرویس تصویر الان شلوغه یا جواب نداد — کمی بعد دوباره امتحان کن.',
    archiveHead: 'آرشیو / عکس‌های تو',
    empty: 'هنوز عکسی نساختی. یه مرحله برگرد بالا، روی کریستال ساخت کلیک کن و اولین پرامپتت رو بنویس.',
    connect: 'ارتباط',
    connectSub: 'پروژه و سازنده‌اش رو دنبال کن.<br />یه شبکه رو از پایین انتخاب کن و روی آیکون کلیک کن.',
    lblGen: 'سازنده<br>متن ← تصویر', lblCreate: '▸ برای ساخت کلیک کن',
    lblArchive: 'آرشیو<br>عکس‌های تو', lblOpen: '▸ برای باز کردن کلیک کن',
    s_natural: 'طبیعی', s_ice: 'یخی', s_neon: 'نئون', s_anime: 'انیمه',
    m_fast: '720', m_hq: '1080', ctrlEnter: 'Ctrl + Enter',
    chatBtn: 'از فلامینگو بپرس', chatSub: 'دستیار · ایده‌ی پرامپت و راهنما', chatPh: 'هر سؤالی داری بپرس، یا ایده‌ی تصویرت را بنویس...',
    chatHello: 'سلام! می‌توانم بگویم سایت چطور کار می‌کند یا کمکت کنم پرامپت بهتری برای تصویرت بنویسی. چه چیزی می‌خواهی بسازی؟',
    chatErr: 'دستیار الان در دسترس نیست. کمی بعد دوباره امتحان کن.', chatBusy: 'پیام‌ها زیاد شد. چند دقیقه صبر کن و دوباره بفرست.', chatOff: 'دستیار گفتگو هنوز راه‌اندازی نشده.', chatUse: 'استفاده از این پرامپت',
    instagram: 'اینستاگرام', facebook: 'فیسبوک', x: 'ایکس / توییتر', youtube: 'یوتیوب',
  },
};
// every visit starts in English; the globe switches to Persian for that visit
let lang = 'en';
const T = (k) => I18N[lang][k] ?? I18N.en[k] ?? k;
const langHooks = [];
function applyLang() {
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'fa' ? 'rtl' : 'ltr';
  document.title = T('title');
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.dataset.text = T(el.dataset.i18n);
    if (el.hasAttribute('data-scramble')) scramble(el);
    else el.textContent = el.dataset.text;
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => (el.innerHTML = T(el.dataset.i18nHtml)));
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => (el.placeholder = T(el.dataset.i18nPh)));
  document.querySelectorAll('#lang-toggle [data-l]').forEach((el) => el.classList.toggle('on', el.dataset.l === lang));
  langHooks.forEach((f) => f());
}
document.getElementById('lang-toggle').onclick = () => {
  lang = lang === 'fa' ? 'en' : 'fa';
  applyLang();
};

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
  const loaderEl = document.getElementById('loader');
  const brand = loaderEl.querySelector('.loader-brand');
  brand.innerHTML = [...brand.textContent].map((c, i) => `<i style="--i:${i}">${c}</i>`).join('');
  const buttons = actions.querySelectorAll('button');
  let p = 0;
  let assetsReady = false;
  Promise.all([document.fonts?.ready, new Promise((r) => setTimeout(r, 600))]).then(() => (assetsReady = true));
  const t = setInterval(() => {
    const cap = assetsReady ? 100 : 86;
    p = Math.min(cap, p + Math.max(1, (cap - p) * 0.08));
    pct.textContent = String(Math.floor(p)).padStart(3, '0');
    bar.style.width = p + '%';
    // the mist thins as it loads, and the igloo shows through
    loaderEl.style.setProperty('--m', (1 - (p / 100) * 0.6).toFixed(3));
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
  soundBtn.querySelector('span').textContent = T(sound.on ? 'soundOn' : 'soundOff');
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
  { id: 'natural', suffix: ', natural light, realistic, true-to-life colors, fine detail, photographic' },
  { id: 'ice', suffix: ', made of translucent ice and glass, frosty, cold blue light' },
  { id: 'neon', suffix: ', synthwave, neon pink glow, retro futuristic' },
  { id: 'anime', suffix: ', anime style, vibrant colors, detailed background' },
];
// Cloudflare FLUX.1 schnell; '720' = 4 quick steps, '1080' = 8 steps (its sharpest)
const MODELS = [{ id: 'fast' }, { id: 'hq' }];



const state = { style: 'natural', model: 'fast', history: loadHistory() };

// All generation goes through our own /api/image (Vercel function → Cloudflare) so the token stays server-side.
function buildUrl({ prompt, seed, model }) {
  return '/api/image?' + new URLSearchParams({ prompt, seed, model });
}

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
    b.dataset.id = it.id;
    b.innerHTML = '<i></i><span></span>';
    b.querySelector('span').textContent = labelFn(it);
    b.onclick = () => { state[key] = it.id; renderChips(el, items, key, labelFn); };
    el.appendChild(b);
  }
}
function renderAllChips() {
  renderChips(document.getElementById('styles'), STYLES, 'style', (s) => T('s_' + s.id));
  renderChips(document.getElementById('models'), MODELS, 'model', (m) => T('m_' + m.id));
}
langHooks.push(renderAllChips, setSoundUi);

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

let statusKey = 'idle';
function setStatus(key, busy) {
  statusKey = key;
  statusEl.classList.toggle('busy', busy);
  scramble(statusEl, T(key));
}
langHooks.push(() => scramble(statusEl, T(statusKey)));

function generate(seed = Math.floor(Math.random() * 1e9)) {
  const raw = promptEl.value.trim();
  if (!raw) return promptEl.focus();
  if (goBtn.classList.contains('loading')) return;
  const style = STYLES.find((s) => s.id === state.style);
  const url = buildUrl({ prompt: raw + style.suffix, seed, model: state.model });

  goBtn.disabled = true;
  goBtn.classList.add('loading');
  scene.setBusy(true);
  setStatus('rendering', true);
  sound.busy();
  result.classList.remove('hidden');
  frame.classList.remove('done');
  frame.style.aspectRatio = '1 / 1';
  img.classList.remove('ready');
  meta.textContent = `SEED ${seed} · ${T('m_' + state.model)} · ${T('s_' + state.style).toUpperCase()}`;
  requestAnimationFrame(() => panel.scrollTo({ top: panel.scrollHeight, behavior: 'smooth' }));

  const loader = new Image();
  loader.onload = () => {
    const done = loader.src; // the URL that actually succeeded (may be the retry)
    img.src = done;
    img.alt = raw;
    img.classList.add('ready');
    frame.classList.add('done');
    dl.href = done;
    setStatus('done', false);
    sound.chime();
    finish();
    addHistory({ prompt: raw, url: done, seed });
  };
  let tries = 0;
  loader.onerror = () => {
    // one quiet retry (the server already retries Cloudflare); a fresh query string skips any cached failure
    if (tries++ < 1) { loader.src = url + '&retry=' + tries; return; }
    frame.classList.add('done');
    setStatus('error', false);
    meta.textContent = T('errorMsg');
    finish();
  };
  loader.src = url;
}
function finish() {
  goBtn.classList.remove('loading');
  scene.setBusy(false);
  goBtn.disabled = false;
}

$('form').addEventListener('submit', (e) => { e.preventDefault(); generate(); });
promptEl.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) generate(); });
$('again').onclick = () => generate();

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
  $('archive-count').textContent = String(state.history.length).padStart(3, '0');
}
renderHistory();

// ---------- lightbox ----------
const lb = $('lightbox');
function openLightbox(url, prompt) {
  lb.querySelector('img').src = url;
  lb.querySelector('p').textContent = prompt;
  lb.classList.remove('hidden');
}
lb.onclick = () => lb.classList.add('hidden');
document.addEventListener('keydown', (e) => e.key === 'Escape' && lb.classList.add('hidden'));

// ---------- crystal panels: top crystal = generator, bottom crystal = archive ----------
const panel = $('create-panel');
const panels = { create: panel, archive: $('archive-panel') };
function openPanel(kind = 'create') {
  const el = panels[kind];
  if (el.classList.contains('open')) return;
  closePanel();
  el.classList.add('open');
  document.body.classList.add('panel-open');
  sound.chime();
  if (kind === 'create') setTimeout(() => promptEl.focus({ preventScroll: true }), 350);
}
function closePanel() {
  Object.values(panels).forEach((p) => p.classList.remove('open'));
  document.body.classList.remove('panel-open');
}
scene.onCrystal(openPanel);
document.querySelectorAll('.gen-close').forEach((b) => (b.onclick = closePanel));
document.addEventListener('keydown', (e) => e.key === 'Escape' && lb.classList.contains('hidden') && closePanel());
// the panels belong to the crystal stage: leaving it closes them
// each panel lives in its crystal's stage: leaving that stage closes it
const PANEL_STAGE = { create: '1', archive: '2' };
new MutationObserver(() => {
  const st = document.body.dataset.stage;
  Object.entries(panels).forEach(([k, el]) => { if (el.classList.contains('open') && PANEL_STAGE[k] !== st) closePanel(); });
})
  .observe(document.body, { attributes: true, attributeFilter: ['data-stage'] });

// ---------- final stage: social links ----------
// Replace the handles/urls below with your own accounts.
const SOCIALS = [ // order matches the 3D icons in scene.js
  { key: 'instagram', url: 'https://instagram.com/your_handle' },
  { key: 'facebook', url: 'https://facebook.com/your.page' },
  { key: 'x', url: 'https://x.com/your_handle' },
  { key: 'youtube', url: 'https://youtube.com/@your_channel' },
]
let car = 0;
function renderCarousel() {
  const n = SOCIALS.length;
  const cur = SOCIALS[car];
  const a = $('car-link');
  a.href = cur.url;
  scramble(a.querySelector('.car-name'), T(cur.key));
  $('car-left').textContent = T(SOCIALS[(car + n - 1) % n].key);
  $('car-right').textContent = T(SOCIALS[(car + 1) % n].key);
  scene.setSocial(car);
}
scene.onSocial(() => window.open(SOCIALS[car].url, '_blank', 'noopener'));
const step = (d) => { car = (car + d + SOCIALS.length) % SOCIALS.length; renderCarousel(); sound.click(); };
$('car-prev').onclick = () => step(-1);
$('car-next').onclick = () => step(1);
document.addEventListener('keydown', (e) => {
  if (document.body.dataset.stage !== '4' || e.target.closest?.('textarea, input')) return;
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
});
renderCarousel();
langHooks.push(renderCarousel);
applyLang();

// ---------- sound follows the scene ----------
{
  let lastHover = null, lastT = 0, crossing = false;
  scene.onFrame((speed, stage, p, hover) => {
    const now = performance.now();
    if (now - lastT > 100) { lastT = now; sound.motion(speed, stage); }
    // one whoosh per pass through a stage boundary
    if (p > 0.15 && p < 0.85 && !crossing) { crossing = true; sound.whoosh(0.1 + Math.min(speed, 2) * 0.05); }
    if (p === 0 || p >= 0.98) crossing = false;
    if (hover !== lastHover) { if (hover) sound.ice(); lastHover = hover; }
  });
}

// ---------- smooth, inertial page scrolling ----------
// The wheel moves a target; the page glides toward it every frame, so a mouse
// wheel feels like a trackpad and the scene never sees a hard step.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const root = document.documentElement;
  root.style.scrollBehavior = 'auto';
  let target = scrollY, cur = scrollY, running = false, last = 0, ease = 7, touching = false, touchIdle = 0;
  const max = () => root.scrollHeight - innerHeight;
  const clampY = (y) => Math.max(0, Math.min(max(), y));
  const skip = (el) => el && el.closest && el.closest('.gen-panel.open, .chat-panel.open, #lightbox:not(.hidden), textarea, input');

  function frame(now) {
    if (touching) { running = false; last = 0; return; } // a finger always wins over the glide
    const dt = Math.min((now - (last || now)) / 1000, 0.05);
    last = now;
    cur += (target - cur) * (1 - Math.exp(-dt * ease));
    if (Math.abs(target - cur) < 0.4) cur = target;
    scrollTo(0, cur);
    if (cur !== target) requestAnimationFrame(frame);
    else { running = false; last = 0; }
  }
  function go(y, k = 7) {
    target = clampY(y); ease = k;
    if (!running) { running = true; cur = scrollY; requestAnimationFrame(frame); }
  }

  // resting points: the middle of each crystal stage. A fast scroll stops there
  // for a moment instead of flying past, and a slow one settles onto it.
  const stops = () => ['create', 'archive'].map((id) => {
    const el = document.getElementById(id);
    return el.offsetTop + (el.offsetHeight - innerHeight) / 2;
  });
  let holdUntil = 0, idle = 0;
  function step(delta) {
    const now = performance.now();
    if (now < holdUntil) return;
    let next = target + delta;
    for (const c of stops()) {
      if ((target < c - 1 && next > c) || (target > c + 1 && next < c)) { next = c; holdUntil = now + 650; break; }
    }
    go(next);
    clearTimeout(idle);
    idle = setTimeout(settle, 260);
  }
  function settle() {
    if (document.querySelector('.gen-panel.open')) return;
    for (const c of stops()) if (Math.abs(target - c) < innerHeight * 0.6 && target !== c) return go(c, 3.5);
  }

  addEventListener('wheel', (e) => {
    if (e.ctrlKey || skip(e.target)) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? innerHeight : 1;
    step(Math.max(-240, Math.min(240, e.deltaY * unit)));
  }, { passive: false });

  // phones: native touch scrolling, then a gentle settle onto a nearby crystal
  addEventListener('touchstart', () => { touching = true; clearTimeout(touchIdle); }, { passive: true });
  addEventListener('touchend', () => { touching = false; }, { passive: true });
  addEventListener('touchcancel', () => { touching = false; }, { passive: true });

  // scrollbar drags, touch and anything else outside our loop: adopt the new position
  addEventListener('scroll', () => {
    if (Math.abs(scrollY - cur) > 3) { cur = target = scrollY; }
    if (!touching && !running) {
      clearTimeout(touchIdle);
      touchIdle = setTimeout(() => { if (!touching) { cur = target = scrollY; settle(); } }, 160);
    }
  }, { passive: true });

  addEventListener('keydown', (e) => {
    if (skip(document.activeElement) || e.altKey || e.ctrlKey || e.metaKey) return;
    const h = innerHeight;
    const kstep = { ArrowDown: 120, ArrowUp: -120, PageDown: h * 0.9, PageUp: -h * 0.9, ' ': e.shiftKey ? -h * 0.9 : h * 0.9 }[e.key];
    if (e.key === 'Home') { e.preventDefault(); go(0, 4); }
    else if (e.key === 'End') { e.preventDefault(); go(max(), 4); }
    else if (kstep !== undefined) { e.preventDefault(); holdUntil = 0; step(kstep); }
  });

  // in-page links (logo, stage dots) glide instead of jumping
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    const el = document.querySelector(a.getAttribute('href'));
    if (!el) return;
    e.preventDefault();
    go(el.offsetTop, 3.5);
  });
})();

// ---------- chat assistant (Claude, via /api/chat) ----------
{
  const chat = $('chat');
  const log = $('chat-log');
  const input = $('chat-input');
  const form = $('chat-form');
  const sendBtn = form.querySelector('button');
  let history = [];
  try { history = JSON.parse(sessionStorage.getItem('flamingo-chat') || '[]'); } catch {}
  let busy = false;

  const save = () => { try { sessionStorage.setItem('flamingo-chat', JSON.stringify(history.slice(-30))); } catch {} };

  // the assistant marks every prompt it suggests with a "Prompt:" line (see api/chat.js);
  // only those lines get a button, so ordinary sentences never do
  function promptLines(text) {
    return text.split('\n')
      .map((l) => l.trim().replace(/^[*_\s-]+/, '').match(/^prompt\s*[:：]\s*(.+)$/i))
      .filter(Boolean)
      .map((m) => m[1].replace(/[*_]+/g, '').trim().replace(/^["“”'`]+|["“”'`]+$/g, '').trim())
      .filter((p) => p.length > 3 && !/[؀-ۿ]/.test(p));
  }
  function bubble(role, text) {
    const el = document.createElement('div');
    el.className = 'msg ' + role;
    el.dir = 'auto';
    el.textContent = text;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }
  function addUse(el, text) {
    for (const p of promptLines(text).slice(0, 2)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'use-prompt';
      b.textContent = '↳ ' + T('chatUse');
      b.title = p;
      b.onclick = () => {
        promptEl.value = p;
        closeChat();
        const c = $('create');
        scrollTo({ top: c.offsetTop + (c.offsetHeight - innerHeight) / 2, behavior: 'smooth' });
        setTimeout(() => openPanel('create'), 900);
      };
      el.appendChild(b);
    }
  }
  function render() {
    log.innerHTML = '';
    bubble('assistant', T('chatHello'));
    history.forEach((m) => { const el = bubble(m.role, m.content); if (m.role === 'assistant') addUse(el, m.content); });
  }
  function openChat() {
    chat.classList.add('open');
    document.body.classList.add('chat-open');
    render();
    setTimeout(() => input.focus({ preventScroll: true }), 250);
  }
  function closeChat() {
    chat.classList.remove('open');
    document.body.classList.remove('chat-open');
  }
  $('chat-toggle').onclick = () => (chat.classList.contains('open') ? closeChat() : openChat());
  chat.querySelector('.chat-close').onclick = closeChat;
  document.addEventListener('keydown', (e) => e.key === 'Escape' && chat.classList.contains('open') && closeChat());
  langHooks.push(() => {
    input.placeholder = T('chatPh');
    if (chat.classList.contains('open')) render();
  });

  input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || busy) return;
    busy = true;
    sendBtn.disabled = true;
    input.value = '';
    input.style.height = 'auto';
    history.push({ role: 'user', content: text.slice(0, 4000) });
    bubble('user', text);
    const out = bubble('assistant typing', '');
    let reply = '';
    try {
      const r = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history }),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error(err.error === 'not_configured' ? 'chatOff' : r.status === 429 ? 'chatBusy' : 'chatErr');
      }
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        reply += dec.decode(value, { stream: true });
        out.classList.remove('typing');
        out.textContent = reply;
        log.scrollTop = log.scrollHeight;
      }
      if (!reply.trim()) throw new Error('chatErr');
      history.push({ role: 'assistant', content: reply });
      addUse(out, reply);
      sound.chime();
    } catch (err) {
      history.pop(); // drop the unanswered question so the conversation stays valid
      out.classList.remove('typing');
      out.classList.add('error');
      out.textContent = T(I18N.en[err.message] ? err.message : 'chatErr');
    } finally {
      save();
      busy = false;
      sendBtn.disabled = false;
      input.focus({ preventScroll: true });
    }
  });
}
