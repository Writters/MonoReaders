/* ==========================================================
   Monoritters — app.js (v2)
   Aplikasi front-end murni (tanpa server).
   - Data teks      : localStorage
   - Gambar chapter : IndexedDB (File) -> Object URL saat dibaca
   - Semua data dimulai dari 0
   ========================================================== */
(() => {
'use strict';

/* ---------- Konfigurasi ---------- */
const ADMIN = { email: 'monoritters2213@administrator.com', pass: 'writersur2233' };
const KEY = {
  data: 'mono_data_v2', device: 'mono_device', anon: 'mono_anon',
  lastC: 'mono_last_comment', cTimes: 'mono_comment_times',
  reader: 'mono_reader', admin: 'mono_admin', dim: 'mono_hero_dim', agree: 'mono_agree'
};
const COOLDOWN_SEC = 45;
const MAX_COMMENTS = 4;
const WINDOW_MS = 10 * 60 * 1000;
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Helper ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const xmlEsc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const uid = (n = 8) => Math.random().toString(36).slice(2, 2 + n);
const slug = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'manhwa';
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { toast('Penyimpanan peramban penuh.', true); return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { } }
};
const fmtDate = iso => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
function timeAgo(iso) {
  const s = Math.max(1, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'baru saja';
  if (s < 3600) return Math.floor(s / 60) + ' menit lalu';
  if (s < 86400) return Math.floor(s / 3600) + ' jam lalu';
  if (s < 86400 * 7) return Math.floor(s / 86400) + ' hari lalu';
  return fmtDate(iso);
}
const natural = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
function toast(msg, err = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (err ? ' err' : '');
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3400);
}
const ICON = {
  book: '<svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M9 9h6M9 13h6"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z"/><path d="M10 21h4"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/></svg>',
  pen: '<svg viewBox="0 0 24 24"><path d="M4 20l4-1 11-11-3-3L5 16z"/></svg>',
  chat: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="m6 14 6-6 6 6"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>'
};

/* ---------- Identitas perangkat ---------- */
function deviceId() {
  let id = LS.get(KEY.device, null);
  if (!id) { id = 'd_' + uid(10) + Date.now().toString(36); LS.set(KEY.device, id); }
  return id;
}
function anonName() {
  let n = LS.get(KEY.anon, null);
  if (!n) { n = 100 + Math.floor(Math.random() * 900); LS.set(KEY.anon, n); }
  return 'Anonim #' + n;
}

/* ---------- IndexedDB ---------- */
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      if (this.db) return res(this.db);
      if (!window.indexedDB) return rej(new Error('IndexedDB tidak tersedia'));
      const r = indexedDB.open('monoritters', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('pages');
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('pages', mode);
      const req = fn(t.objectStore('pages'));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('Transaksi dibatalkan'));
    });
  },
  put(k, v) { return this.tx('readwrite', s => s.put(v, k)); },
  get(k) { return this.tx('readonly', s => s.get(k)); },
  del(k) { return this.tx('readwrite', s => s.delete(k)); }
};

/* ---------- Data: mulai dari 0 ---------- */
const emptyData = () => ({ v: 2, manhwas: [], announcements: [], comments: [] });
let data = LS.get(KEY.data, null) || emptyData();
const save = () => LS.set(KEY.data, data);
if (!LS.get(KEY.data, null)) save();
const find = id => data.manhwas.find(m => m.id === id);
const isAdmin = () => sessionStorage.getItem(KEY.admin) === '1';
const score = m => m.votes.count ? (m.votes.sum / m.votes.count).toFixed(2) : '0';
const latest = m => m.chapters.length ? m.chapters[m.chapters.length - 1] : null;
const lastDate = m => latest(m) ? new Date(latest(m).date).getTime() : 0;
const sortChapters = m => m.chapters.sort((a, b) => a.num - b.num);

/* ---------- Gambar buatan ---------- */
const svgURI = svg => 'data:image/svg+xml,' + encodeURIComponent(svg);
const coverCache = {};
function wrapTitle(t, max = 11) {
  const lines = []; let cur = '';
  t.split(/\s+/).forEach(w => {
    if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  });
  if (cur) lines.push(cur);
  return lines.slice(0, 4);
}
function cover(m) {
  if (m.cover) return m.cover;
  const k = m.id + m.title + m.hue;
  if (coverCache[k]) return coverCache[k];
  const h = m.hue || 28;
  const lines = wrapTitle(m.title);
  const text = lines.map((l, i) => `<text x='28' y='${255 + i * 38}' font-family='Georgia,serif' font-size='32' font-weight='700' fill='#F0DCC3'>${xmlEsc(l)}</text>`).join('');
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 420'>
<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='hsl(${h},22%,19%)'/><stop offset='1' stop-color='hsl(${h},26%,5%)'/></linearGradient>
<radialGradient id='r' cx='.7' cy='.28' r='.5'><stop offset='0' stop-color='hsl(${h},60%,62%)' stop-opacity='.55'/><stop offset='1' stop-color='hsl(${h},60%,62%)' stop-opacity='0'/></radialGradient></defs>
<rect width='300' height='420' fill='url(#g)'/><rect width='300' height='420' fill='url(#r)'/>
<circle cx='210' cy='118' r='58' fill='none' stroke='#F0DCC3' stroke-opacity='.4' stroke-width='1.4'/>
<circle cx='210' cy='118' r='30' fill='#F0DCC3' fill-opacity='.14'/>
<path d='M0 340 L58 268 L104 312 L168 226 L232 300 L300 244 L300 420 L0 420Z' fill='hsl(${h},24%,8%)' fill-opacity='.92'/>
${text}<rect x='28' y='${255 + lines.length * 38 - 4}' width='46' height='3' fill='#D8C3A5'/></svg>`;
  return (coverCache[k] = svgURI(svg));
}
function fileToCover(file) {
  return new Promise((res, rej) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const r = Math.min(1, 480 / img.width), c = document.createElement('canvas');
      c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', .82));
    };
    img.onerror = () => rej(new Error('gambar tidak terbaca'));
    img.src = u;
  });
}

/* ---------- Latar hero (foto sendiri atau bawaan) ---------- */
const setHeroVar = u => document.documentElement.style.setProperty('--hero-img', `url("${u}")`);
function defaultHero() {
  let rnd = 7; const r = () => (rnd = (rnd * 9301 + 49297) % 233280) / 233280;
  let b = '', w = '';
  for (let x = 0, i = 0; x < 1600; i++) {
    const bw = 50 + r() * 90, bh = 170 + r() * 360, y = 900 - bh;
    b += `<rect x='${x}' y='${y}' width='${bw}' height='${bh}' fill='hsl(28,14%,${5 + (i % 3)}%)'/>`;
    for (let k = 0; k < 14; k++) if (r() > .72) w += `<rect x='${x + 6 + r() * (bw - 16)}' y='${y + 10 + r() * (bh - 30)}' width='5' height='7' fill='#F0DCC3' fill-opacity='${(.25 + r() * .55).toFixed(2)}'/>`;
    x += bw + r() * 6;
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1600 900' preserveAspectRatio='xMidYMid slice'>
<defs><linearGradient id='s' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#0a0908'/><stop offset='.55' stop-color='#2a1f17'/><stop offset='1' stop-color='#5b4330'/></linearGradient>
<radialGradient id='m' cx='.5' cy='.5' r='.5'><stop offset='0' stop-color='#F0DCC3' stop-opacity='.9'/><stop offset='.35' stop-color='#D8C3A5' stop-opacity='.25'/><stop offset='1' stop-color='#D8C3A5' stop-opacity='0'/></radialGradient>
<linearGradient id='f' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#D8C3A5' stop-opacity='0'/><stop offset='1' stop-color='#D8C3A5' stop-opacity='.22'/></linearGradient></defs>
<rect width='1600' height='900' fill='url(#s)'/><circle cx='1180' cy='250' r='260' fill='url(#m)'/><circle cx='1180' cy='250' r='62' fill='#F0DCC3' fill-opacity='.92'/>
${b}${w}<rect y='560' width='1600' height='340' fill='url(#f)'/></svg>`;
  setHeroVar(svgURI(svg));
}
let heroBlobURL = null;
async function loadHero() {
  document.documentElement.style.setProperty('--hero-dim', LS.get(KEY.dim, .7));
  defaultHero();
  try {
    const f = await DB.get('__hero');
    if (f) { if (heroBlobURL) URL.revokeObjectURL(heroBlobURL); heroBlobURL = URL.createObjectURL(f); setHeroVar(heroBlobURL); return; }
  } catch { }
  // Alternatif: taruh file hero.jpg / hero.png di folder yang sama dengan index.html
  for (const name of ['hero.jpg', 'hero.jpeg', 'hero.png', 'hero.webp']) {
    const ok = await new Promise(r => { const i = new Image(); i.onload = () => r(true); i.onerror = () => r(false); i.src = name; });
    if (ok) { setHeroVar(name); return; }
  }
}

/* ---------- Animasi bantu ---------- */
const cleanups = [];
const onCleanup = f => cleanups.push(f);
let io = null;
function countUp(el) {
  const to = +el.dataset.count || 0;
  if (reduce || to === 0) { el.textContent = to; return; }
  const t0 = performance.now(), dur = 1100;
  const step = t => { const p = Math.min(1, (t - t0) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function reveal(root = app) {
  const items = $$('.rv,[data-count]', root);
  if (reduce || !('IntersectionObserver' in window)) { items.forEach(e => { e.classList.add('in'); if (e.dataset.count) e.textContent = e.dataset.count; }); return; }
  io = io || new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in');
    if (e.target.dataset.count !== undefined) countUp(e.target);
    io.unobserve(e.target);
  }), { threshold: .12, rootMargin: '0px 0px -6% 0px' });
  items.forEach(e => io.observe(e));
}
function onScroll(fn) {
  let t = false;
  const h = () => { if (t) return; t = true; requestAnimationFrame(() => { fn(window.scrollY); t = false; }); };
  window.addEventListener('scroll', h, { passive: true });
  onCleanup(() => window.removeEventListener('scroll', h));
  fn(window.scrollY);
}
const setProg = f => { const i = $('#topProg i'); if (i) i.style.width = (Math.max(0, Math.min(1, f)) * 100) + '%'; };
function trackProgress(el) {
  document.body.classList.add('has-progress');
  onScroll(() => { const r = el.getBoundingClientRect(), total = r.height - innerHeight; setProg(total > 0 ? -r.top / total : 0); });
  onCleanup(() => { document.body.classList.remove('has-progress'); setProg(0); });
}
function startDust(cv) {
  if (reduce || !cv) return;
  const ctx = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
  let w, h, raf, ps = [];
  const size = () => { w = cv.width = cv.clientWidth * dpr; h = cv.height = cv.clientHeight * dpr; };
  size();
  ps = Array.from({ length: 46 }, () => ({ x: Math.random() * w, y: Math.random() * h, r: (.6 + Math.random() * 1.8) * dpr, vx: (Math.random() - .5) * .2 * dpr, vy: -(.1 + Math.random() * .35) * dpr, a: .2 + Math.random() * .5, t: Math.random() * 6 }));
  const loop = () => {
    ctx.clearRect(0, 0, w, h);
    for (const p of ps) {
      p.t += .012; p.x += p.vx + Math.sin(p.t) * .25; p.y += p.vy;
      if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7);
      ctx.fillStyle = `rgba(240,220,195,${(p.a * (.6 + .4 * Math.sin(p.t * 2))).toFixed(3)})`; ctx.fill();
    }
    raf = requestAnimationFrame(loop);
  };
  loop();
  window.addEventListener('resize', size);
  onCleanup(() => { cancelAnimationFrame(raf); window.removeEventListener('resize', size); });
}
// Efek miring 3D pada sampul (hanya perangkat dengan mouse)
if (window.matchMedia('(hover:hover)').matches && !reduce) {
  document.addEventListener('pointermove', e => {
    const c = e.target.closest && e.target.closest('.card-cover');
    $$('.card-cover[data-tilt]').forEach(x => { if (x !== c) { x.style.transform = ''; x.removeAttribute('data-tilt'); } });
    if (!c) return;
    const r = c.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
    c.dataset.tilt = 1;
    c.style.transform = `perspective(700px) rotateY(${px * 12}deg) rotateX(${-py * 12}deg) translateY(-4px)`;
  });
}

/* ---------- Router ---------- */
const app = $('#app');
function setTitle(t) { document.title = t ? `${t} — Monoritters` : 'Monoritters — Manhwa Original'; }
function pageIn() { app.classList.remove('page-in'); void app.offsetWidth; app.classList.add('page-in'); }

async function router() {
  while (cleanups.length) { try { cleanups.pop()(); } catch { } }
  document.body.classList.remove('ui-hidden');
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  const p = path.split('/').filter(Boolean);
  const q = new URLSearchParams(qs || '');
  document.body.classList.toggle('is-reading', p[0] === 'read');
  window.scrollTo(0, 0);
  const section = !p[0] ? 'home' : p[0] === 'series' ? 'home' : p[0] === 'privacy' ? 'terms' : p[0];
  $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === section));
  pageIn();
  switch (p[0]) {
    case undefined: viewHome(); break;
    case 'updates': viewUpdates(); break;
    case 'series': viewSeries(p[1], q.get('tab')); break;
    case 'read': await viewRead(p[1], p[2]); break;
    case 'terms': viewLegal('terms'); break;
    case 'privacy': viewLegal('privacy'); break;
    case 'admin': viewAdmin(); break;
    default: viewNotFound();
  }
  reveal();
}
function viewNotFound() {
  setTitle('Tidak ditemukan');
  app.innerHTML = `<section class="wrap page-top"><h1>Halaman tidak ditemukan</h1><p class="muted">Tautan ini tidak mengarah ke mana pun. Kembali ke <a href="#/" style="color:var(--cream)">beranda</a>.</p></section>`;
}

/* ---------- Komponen ---------- */
function card(m, i = 0) {
  const l = latest(m);
  return `<a class="card rv" style="--d:${(i % 6) * 70}ms" href="#/series/${m.id}">
    <div class="card-cover"><img src="${cover(m)}" alt="Sampul ${esc(m.title)}" loading="lazy"><span class="badge">★ ${score(m)}</span></div>
    <div class="card-body"><h3>${esc(m.title)}</h3><p>${l ? 'Chapter ' + esc(l.num) : 'Belum ada chapter'}${m.genres[0] ? ' · ' + esc(m.genres[0]) : ''}</p></div></a>`;
}
const emptyState = (title, text, icon = 'book') => `<div class="empty-state rv">${ICON[icon]}<h3>${esc(title)}</h3><p>${esc(text)}</p></div>`;
const allGenres = () => [...new Set(data.manhwas.flatMap(m => m.genres))].sort();
const splitWords = t => esc(t).split(/\s+/).map((w, i) => `<span class="w"><span style="--i:${i}">${w}</span></span>`).join(' ');

/* ---------- Beranda ---------- */
function viewHome() {
  setTitle('');
  const byUpdate = [...data.manhwas].sort((a, b) => lastDate(b) - lastDate(a));
  const feat = byUpdate.find(m => m.chapters.length) || byUpdate[0];
  const first = feat && feat.chapters[0];
  const top = [...data.manhwas].filter(m => m.votes.count).sort((a, b) => b.votes.sum / b.votes.count - a.votes.sum / a.votes.count).slice(0, 5);
  const news = [...data.announcements].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 4);
  const totalCh = data.manhwas.reduce((s, m) => s + m.chapters.length, 0);
  const totalVotes = data.manhwas.reduce((s, m) => s + m.votes.count, 0);

  app.innerHTML = `
  <section class="hero" id="hero">
    <canvas class="dust" id="dust" aria-hidden="true"></canvas>
    <div class="wrap"><div class="hero-in">
      ${feat ? `
        <div class="hero-meta fade-up" style="--d:100ms">${feat.genres.map(g => `<span class="pill">${esc(g)}</span>`).join('')}<span class="pill solid">${esc(feat.status)}</span></div>
        <h1 class="split">${splitWords(feat.title)}</h1>
        <p class="lead fade-up" style="--d:700ms">${esc((feat.synopsis || '').split('\n')[0] || 'Manhwa original Monoritters.')}</p>
        <div class="hero-actions fade-up" style="--d:850ms">
          ${first ? `<a class="btn primary" href="#/read/${feat.id}/${first.id}">Mulai baca</a>` : ''}
          <a class="btn ghost" href="#/series/${feat.id}">Lihat detail</a>
        </div>
        <p class="hero-note fade-up" style="--d:1000ms">Rating ${score(feat)} · ${feat.votes.count} suara</p>`
      : `<h1 class="split">${splitWords('Cerita original, dibaca ke bawah.')}</h1>
        <p class="lead fade-up" style="--d:800ms">Monoritters menerbitkan manhwa original karya kami sendiri. Tidak perlu daftar, tinggal buka dan baca.</p>
        <p class="hero-note fade-up" style="--d:1000ms">Judul pertama segera hadir.</p>`}
    </div></div>
    <span class="scroll-cue" aria-hidden="true"></span>
  </section>

  <section class="wrap">
    <div class="stats rv">
      <div class="stat"><b data-count="${data.manhwas.length}">0</b><span>Judul manhwa</span></div>
      <div class="stat"><b data-count="${totalCh}">0</b><span>Chapter tayang</span></div>
      <div class="stat"><b data-count="${totalVotes}">0</b><span>Suara pembaca</span></div>
    </div>
  </section>

  <section class="wrap section" id="pengumuman">
    <div class="section-head rv"><h2>Pengumuman</h2></div>
    ${news.length
      ? `<div class="news">${news.map((n, i) => `<div class="news-item rv" style="--d:${i * 80}ms"><time>${fmtDate(n.date)}</time><p>${esc(n.text)}</p></div>`).join('')}</div>`
      : `<div class="news-empty rv">${ICON.bell}<div><strong>Belum ada pengumuman.</strong><br><span class="muted">Kabar tentang chapter baru dan jadwal tayang akan muncul di sini.</span></div></div>`}
  </section>

  <section class="wrap section">
    <div class="section-head rv"><h2>Daftar manhwa</h2></div>
    ${data.manhwas.length ? `
      <div class="chips rv" id="genreChips" style="margin-bottom:26px"><button class="chip on" data-g="" type="button">Semua</button>${allGenres().map(g => `<button class="chip" data-g="${esc(g)}" type="button">${esc(g)}</button>`).join('')}</div>
      <div class="grid" id="mainGrid"></div>`
    : emptyState('Belum ada manhwa', 'Judul pertama sedang disiapkan. Pantau pengumuman untuk kabar tayangnya.')}
  </section>

  ${top.length ? `<section class="wrap section"><div class="section-head rv"><h2>Peringkat pembaca</h2></div>
    <ol class="rank rv">${top.map((m, i) => `<li><a href="#/series/${m.id}"><span class="pos">${i + 1}</span><span><strong>${esc(m.title)}</strong><small>${esc(m.genres.join(', '))}</small></span><span class="sc">★ ${score(m)}</span></a></li>`).join('')}</ol></section>` : ''}`;

  if (data.manhwas.length) {
    const grid = $('#mainGrid');
    const draw = g => {
      const list = byUpdate.filter(m => !g || m.genres.includes(g));
      grid.innerHTML = list.map(card).join('');
      grid.classList.remove('swap'); void grid.offsetWidth; grid.classList.add('swap');
      reveal(grid);
    };
    draw('');
    $$('#genreChips .chip').forEach(c => c.onclick = () => { $$('#genreChips .chip').forEach(x => x.classList.toggle('on', x === c)); draw(c.dataset.g); });
  }
  startDust($('#dust'));
  const hero = $('#hero');
  onScroll(y => { if (y < innerHeight * 1.2) hero.style.setProperty('--py', (y * .25) + 'px'); });
}

/* ---------- Update ---------- */
function viewUpdates() {
  setTitle('Update');
  const rows = data.manhwas.flatMap(m => m.chapters.map(ch => ({ m, ch }))).sort((a, b) => new Date(b.ch.date) - new Date(a.ch.date)).slice(0, 40);
  app.innerHTML = `<section class="wrap"><div class="page-top"><h1>Update terbaru</h1><p class="muted">Chapter yang baru tayang.</p></div>
    ${rows.length ? `<div class="update-list">${rows.map(({ m, ch }, i) => `<a class="update-row rv" style="--d:${(i % 8) * 50}ms" href="#/read/${m.id}/${ch.id}"><img src="${cover(m)}" alt="" loading="lazy"><span><strong>${esc(m.title)}</strong><span>Chapter ${esc(ch.num)}: ${esc(ch.title)}</span></span><time>${timeAgo(ch.date)}</time></a>`).join('')}</div>` : emptyState('Belum ada chapter tayang', 'Chapter baru akan muncul di sini begitu diterbitkan.', 'book')}</section>`;
}

/* ---------- Detail manhwa ---------- */
function ratingHTML(m) {
  const mine = m.voters && m.voters[deviceId()];
  return `<div class="rating">
    <div class="rating-score"><strong id="scoreNum">${score(m)}</strong><span>dari 5 · ${m.votes.count} suara</span></div>
    <div class="stars ${mine ? 'locked' : ''}" role="group" aria-label="Beri rating">
      ${[1, 2, 3, 4, 5].map(n => `<button type="button" class="star ${mine && n <= mine ? 'on' : ''}" data-star="${n}" ${mine ? 'disabled' : ''} aria-label="${n} bintang">★</button>`).join('')}
    </div>
    <small>${mine ? `Kamu sudah memberi ${mine} bintang dari perangkat ini.` : 'Satu perangkat hanya bisa memberi satu suara.'}</small></div>`;
}
function burst(btn) {
  if (reduce) return;
  for (let i = 0; i < 10; i++) {
    const s = document.createElement('i'); s.className = 'sparkle';
    const a = (i / 10) * Math.PI * 2, d = 22 + Math.random() * 18;
    s.style.setProperty('--x', Math.cos(a) * d + 'px'); s.style.setProperty('--y', Math.sin(a) * d + 'px');
    btn.appendChild(s); setTimeout(() => s.remove(), 800);
  }
}
function castVote(m, n) {
  const dev = deviceId();
  m.voters = m.voters || {};
  if (m.voters[dev]) { toast('Perangkat ini sudah memberi suara.', true); return false; }
  m.voters[dev] = n; m.votes.sum += n; m.votes.count += 1; save();
  toast(`Terima kasih! Kamu memberi ${n} bintang.`);
  return true;
}
function viewSeries(id, tab) {
  const m = find(id);
  if (!m) return viewNotFound();
  setTitle(m.title);
  const first = m.chapters[0], last = latest(m);
  app.innerHTML = `
  <section class="series-top" style="--s-cover:url('${cover(m)}')"><div class="wrap series-grid">
    <div class="series-cover rv"><img src="${cover(m)}" alt="Sampul ${esc(m.title)}"></div>
    <div class="series-info">
      <h1 class="fade-up">${esc(m.title)}</h1>
      <p class="by fade-up" style="--d:80ms">Oleh ${esc(m.author || 'Monoritters')}</p>
      <div class="hero-meta fade-up" style="--d:140ms">${m.genres.map(g => `<span class="pill">${esc(g)}</span>`).join('')}<span class="pill solid">${esc(m.status)}</span></div>
      <div id="ratingBox" class="fade-up" style="--d:200ms">${ratingHTML(m)}</div>
      <div class="hero-actions fade-up" style="--d:260ms">
        ${first ? `<a class="btn primary" href="#/read/${m.id}/${first.id}">Mulai dari chapter ${esc(first.num)}</a>` : '<span class="muted">Chapter pertama belum tayang.</span>'}
        ${last && last !== first ? `<a class="btn ghost" href="#/read/${m.id}/${last.id}">Chapter terbaru</a>` : ''}
      </div>
    </div>
  </div></section>
  <section class="wrap">
    <div class="tabs" role="tablist">
      <button class="tab" role="tab" data-tab="info">Sinopsis</button>
      <button class="tab" role="tab" data-tab="chapters">Chapter (${m.chapters.length})</button>
      <button class="tab" role="tab" data-tab="chars">Karakter</button>
      <button class="tab" role="tab" data-tab="talk">Diskusi (${data.comments.filter(c => c.mid === m.id).length})</button>
    </div>
    <div id="tabBody"></div>
  </section>`;

  const bindRating = (bump) => {
    const box = $('#ratingBox'); box.innerHTML = ratingHTML(m);
    if (bump) $('#scoreNum').classList.add('bump');
    const stars = $$('.star', box);
    stars.forEach(s => {
      s.onmouseenter = () => { if (!s.disabled) stars.forEach(x => x.classList.toggle('hover', +x.dataset.star <= +s.dataset.star)); };
      s.onmouseleave = () => stars.forEach(x => x.classList.remove('hover'));
      s.onclick = () => { burst(s); if (castVote(m, +s.dataset.star)) setTimeout(() => bindRating(true), 120); };
    });
  };
  bindRating();

  const panes = {
    info: () => `<p class="synopsis">${esc(m.synopsis || 'Sinopsis belum tersedia.')}</p>`,
    chapters: () => m.chapters.length ? `<div class="chapters">${[...m.chapters].reverse().map(c => `<a class="chapter-row" href="#/read/${m.id}/${c.id}"><strong>Chapter ${esc(c.num)}: ${esc(c.title)}</strong><span>${fmtDate(c.date)}</span></a>`).join('')}</div>` : emptyState('Belum ada chapter', 'Chapter pertama akan segera tayang.'),
    chars: () => m.characters.length ? `<div class="char-grid">${m.characters.map((c, i) => `<article class="char rv" style="--d:${i * 80}ms"><h3>${esc(c.name)}</h3><p class="role">${esc(c.role)}</p><p>${esc(c.desc)}</p></article>`).join('')}</div>` : emptyState('Karakter belum ditambahkan', 'Profil karakter akan muncul di sini.', 'pen'),
    talk: () => ''
  };
  const show = t => {
    if (!panes[t]) t = 'info';
    $$('.tab').forEach(b => { b.classList.toggle('on', b.dataset.tab === t); b.setAttribute('aria-selected', b.dataset.tab === t); });
    const body = $('#tabBody'); body.classList.remove('swap'); void body.offsetWidth; body.classList.add('swap');
    if (t === 'talk') renderDiscussion(m); else { body.innerHTML = panes[t](); reveal(body); }
  };
  $$('.tab').forEach(b => b.onclick = () => show(b.dataset.tab));
  show(tab || 'info');
}

/* ---------- Diskusi anonim ---------- */
function renderDiscussion(m) {
  const body = $('#tabBody');
  const list = () => data.comments.filter(c => c.mid === m.id).sort((a, b) => new Date(b.date) - new Date(a.date));
  body.innerHTML = `<div class="discuss">
    <form class="comment-form" id="cForm" novalidate>
      <p class="as">Kamu akan tampil sebagai <b>${esc(anonName())}</b></p>
      <textarea id="cText" maxlength="500" placeholder="Tulis pendapatmu tentang ${esc(m.title)}. Hindari spoiler tanpa peringatan." aria-label="Komentar"></textarea>
      <input class="hp" type="text" id="cHp" tabindex="-1" autocomplete="off" aria-hidden="true">
      <p class="form-msg" id="cMsg" role="alert"></p>
      <div class="foot"><span class="count" id="cCount">0 / 500</span><button class="btn primary" id="cBtn" type="submit">Kirim komentar</button></div>
    </form>
    <div id="cList"></div></div>`;
  const drawList = (freshId) => {
    const cs = list();
    $('#cList').innerHTML = cs.length ? cs.map(c => `<article class="comment ${c.id === freshId ? 'fresh' : ''}"><header><b>${esc(c.name)}</b><span><time>${timeAgo(c.date)}</time>${isAdmin() ? ` <button class="btn small danger" data-del="${c.id}" type="button">Hapus</button>` : ''}</span></header><p>${esc(c.text)}</p></article>`).join('') : emptyState('Belum ada komentar', 'Jadilah yang pertama memberi tanggapan.', 'chat');
    $$('[data-del]').forEach(b => b.onclick = () => { data.comments = data.comments.filter(c => c.id !== b.dataset.del); save(); drawList(); });
    const tabBtn = $('.tab[data-tab="talk"]'); if (tabBtn) tabBtn.textContent = `Diskusi (${cs.length})`;
    reveal($('#cList'));
  };
  drawList();
  const ta = $('#cText'), btn = $('#cBtn'), msg = $('#cMsg');
  ta.oninput = () => { $('#cCount').textContent = `${ta.value.length} / 500`; };
  let timer = null;
  const tick = () => {
    const left = Math.ceil(COOLDOWN_SEC - (Date.now() - LS.get(KEY.lastC, 0)) / 1000);
    if (left > 0) { btn.disabled = true; btn.textContent = `Tunggu ${left} dtk`; }
    else { btn.disabled = false; btn.textContent = 'Kirim komentar'; clearInterval(timer); timer = null; }
  };
  const startTick = () => { tick(); if (!timer && btn.disabled) timer = setInterval(tick, 500); };
  onCleanup(() => timer && clearInterval(timer));
  startTick();
  $('#cForm').onsubmit = e => {
    e.preventDefault();
    msg.className = 'form-msg'; msg.textContent = '';
    const fail = t => { msg.textContent = t; };
    if ($('#cHp').value) return;
    const text = ta.value.replace(/\s+\n/g, '\n').trim();
    const now = Date.now(), dev = deviceId();
    if (text.length < 3) return fail('Komentar terlalu pendek. Minimal 3 karakter.');
    if (text.length > 500) return fail('Komentar terlalu panjang. Maksimal 500 karakter.');
    if (/(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|id|xyz|io|ru|cn)\b)/i.test(text)) return fail('Tautan tidak diperbolehkan di komentar.');
    const wait = Math.ceil(COOLDOWN_SEC - (now - LS.get(KEY.lastC, 0)) / 1000);
    if (wait > 0) return fail(`Tunggu ${wait} detik sebelum mengirim komentar lagi.`);
    const times = LS.get(KEY.cTimes, []).filter(t => now - t < WINDOW_MS);
    if (times.length >= MAX_COMMENTS) return fail('Kamu mengirim terlalu banyak komentar. Coba lagi beberapa menit lagi.');
    if (data.comments.some(c => c.dev === dev && c.text === text)) return fail('Komentar yang sama sudah pernah kamu kirim.');
    const c = { id: 'c_' + uid(8), mid: m.id, name: anonName(), text, date: new Date().toISOString(), dev };
    data.comments.push(c);
    times.push(now); LS.set(KEY.cTimes, times); LS.set(KEY.lastC, now); save();
    ta.value = ''; $('#cCount').textContent = '0 / 500';
    msg.className = 'form-msg ok'; msg.textContent = 'Komentar terkirim.';
    drawList(c.id); startTick();
  };
}

/* ---------- Reader gaya webtoon ---------- */
async function viewRead(mid, cid) {
  const m = find(mid), ch = m && m.chapters.find(c => c.id === cid);
  if (!ch) return viewNotFound();
  setTitle(`${m.title} Ch. ${ch.num}`);
  const i = m.chapters.indexOf(ch), prev = m.chapters[i - 1], next = m.chapters[i + 1];
  const st = Object.assign({ width: 'standard', theme: 'dark' }, LS.get(KEY.reader, {}));
  const url = c => `#/read/${m.id}/${c.id}`;
  app.innerHTML = `<section class="reader" id="reader" data-theme="${st.theme}" data-width="${st.width}">
    <div class="reader-bar"><div class="wrap">
      <div class="reader-bar-in">
        <div class="reader-title"><a href="#/series/${m.id}">${esc(m.title)}</a><small>Chapter ${esc(ch.num)}: ${esc(ch.title)}</small></div>
        <a class="rbtn ${prev ? '' : 'off'}" ${prev ? `href="${url(prev)}"` : ''} aria-label="Chapter sebelumnya">Sebelumnya</a>
        <select id="chSel" aria-label="Pilih chapter">${m.chapters.map(c => `<option value="${c.id}" ${c.id === ch.id ? 'selected' : ''}>Chapter ${esc(c.num)}</option>`).join('')}</select>
        <a class="rbtn ${next ? '' : 'off'}" ${next ? `href="${url(next)}"` : ''} aria-label="Chapter berikutnya">Berikutnya</a>
        <button class="rbtn" id="setBtn" type="button" aria-expanded="false">Tampilan</button>
      </div>
      <div class="reader-settings hidden" id="setPanel">
        <div class="grp"><span>Lebar halaman</span><div class="seg" data-key="width">
          <button type="button" data-v="standard">Standard</button><button type="button" data-v="full">Full Width</button></div></div>
        <div class="grp"><span>Warna latar</span><div class="seg" data-key="theme">
          <button type="button" data-v="dark">Dark</button><button type="button" data-v="black">Black</button><button type="button" data-v="light">Light</button></div></div>
      </div>
    </div></div>
    <div class="reader-pages" id="pages"><div class="loading">Memuat halaman…</div></div>
    <div class="reader-end">
      <h3>Chapter ${esc(ch.num)} selesai</h3>
      <p class="muted">${next ? 'Lanjut ke chapter berikutnya atau kembali ke halaman judul.' : 'Ini chapter terbaru. Pantau pengumuman untuk jadwal chapter berikutnya.'}</p>
      <div class="row">
        ${prev ? `<a class="rbtn" href="${url(prev)}">Sebelumnya</a>` : ''}
        <a class="rbtn" href="#/series/${m.id}">Halaman judul</a>
        ${next ? `<a class="rbtn cta" href="${url(next)}">Chapter berikutnya</a>` : ''}
      </div>
    </div></section>
    <button class="fab" id="toTop" type="button" aria-label="Kembali ke atas">${ICON.up}</button>
    <div class="tap-hint" id="tapHint">Ketuk halaman untuk menyembunyikan bilah</div>`;

  const reader = $('#reader');
  const mark = () => $$('.seg').forEach(seg => $$('button', seg).forEach(b => b.classList.toggle('on', st[seg.dataset.key] === b.dataset.v)));
  mark();
  $$('.seg button').forEach(b => b.onclick = () => { const k = b.parentElement.dataset.key; st[k] = b.dataset.v; reader.dataset[k] = st[k]; LS.set(KEY.reader, st); mark(); });
  $('#setBtn').onclick = e => { const p = $('#setPanel'); p.classList.toggle('hidden'); e.currentTarget.setAttribute('aria-expanded', !p.classList.contains('hidden')); };
  $('#chSel').onchange = e => { location.hash = `#/read/${m.id}/${e.target.value}`; };
  $('#toTop').onclick = () => window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  setTimeout(() => { const h = $('#tapHint'); h && h.remove(); }, 6000);

  // Scroll: bilah tersembunyi saat turun, muncul saat naik; progres baca
  let lastY = window.scrollY;
  document.body.classList.add('has-progress');
  onScroll(y => {
    const d = y - lastY;
    if (Math.abs(d) > 8) { document.body.classList.toggle('ui-hidden', d > 0 && y > 160 && $('#setPanel').classList.contains('hidden')); lastY = y; }
    const fab = $('#toTop'); if (fab) fab.classList.toggle('show', y > 700);
    const r = $('#pages').getBoundingClientRect(), total = r.height - innerHeight;
    setProg(total > 0 ? -r.top / total : 0);
  });
  onCleanup(() => { document.body.classList.remove('has-progress', 'ui-hidden'); setProg(0); });
  $('#pages').onclick = () => document.body.classList.toggle('ui-hidden');
  const keys = e => {
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (e.key === 'ArrowLeft' && prev) location.hash = url(prev);
    if (e.key === 'ArrowRight' && next) location.hash = url(next);
  };
  document.addEventListener('keydown', keys);
  onCleanup(() => document.removeEventListener('keydown', keys));

  // Muat halaman dari IndexedDB
  let urls = [];
  try {
    const files = await DB.get(ch.id);
    urls = (files || []).map(f => URL.createObjectURL(f));
    onCleanup(() => urls.forEach(u => URL.revokeObjectURL(u)));
  } catch { urls = []; }
  const box = $('#pages');
  if (!box) return;
  box.innerHTML = urls.length
    ? urls.map((u, k) => `<img src="${u}" alt="Halaman ${k + 1}" ${k > 1 ? 'loading="lazy"' : ''}>`).join('')
    : '<div class="none">Halaman chapter ini tidak ditemukan di peramban ini. Admin bisa mengunggah ulang dari dashboard.</div>';
  $$('img', box).forEach(im => { if (im.complete) im.classList.add('ok'); else { im.addEventListener('load', () => im.classList.add('ok')); im.addEventListener('error', () => im.classList.add('ok')); } });
}

/* ---------- Aturan & kebijakan (interaktif) ---------- */
const LEGAL = {
  terms: {
    title: 'Ketentuan Layanan',
    intro: 'Aturan main yang sederhana supaya semua pembaca dan kreator nyaman. Dengan membuka situs ini, kamu setuju dengan isi halaman ini.',
    keys: [['pen', 'Karya original', 'Semua manhwa dibuat sendiri oleh Monoritters.'], ['book', 'Baca bebas', 'Gratis dibaca tanpa daftar. Menyalin ulang tidak diperbolehkan.'], ['chat', 'Komentar sopan', 'Anonim, tapi tetap ada aturan dan jeda anti-spam.']],
    sections: [
      ['Tentang Monoritters', `<p>Monoritters adalah platform baca manhwa original. Seluruh judul, cerita, karakter, dan ilustrasi di situs ini dibuat, dimiliki, dan diterbitkan sendiri oleh Monoritters.</p><p class="note">Karena semua karya adalah milik Monoritters sendiri, tidak ada konten dari pihak lain yang disalin atau diterbitkan tanpa izin di situs ini.</p><p>Pembaca tidak perlu mendaftar. Pembuatan dan pengelolaan konten hanya dilakukan oleh admin atau kreator.</p>`],
      ['Hak cipta dan lisensi baca', `<p>Seluruh karya dilindungi hak cipta. Kamu diberi izin terbatas untuk membaca karya di situs ini untuk keperluan pribadi dan non-komersial.</p><p>Izin ini tidak mencakup hak untuk menggandakan, menjual, atau menerbitkan ulang karya dalam bentuk apa pun tanpa izin tertulis dari Monoritters.</p>`],
      ['Yang boleh dan tidak boleh', `<p>Kamu boleh:</p><ul class="yes"><li>membaca semua chapter secara gratis;</li><li>membagikan tautan halaman judul kepada temanmu;</li><li>memberi rating dan berkomentar sesuai aturan;</li><li>membuat ulasan atau fan art dengan menyebut Monoritters sebagai sumber, selama non-komersial.</li></ul><p>Kamu tidak boleh:</p><ul class="no"><li>mengunggah ulang atau menyebarkan chapter di situs, grup, atau aplikasi lain;</li><li>mengambil konten secara massal memakai bot, scraper, atau alat otomatis;</li><li>menggunakan karya untuk melatih sistem kecerdasan buatan;</li><li>mencoba masuk ke area admin tanpa izin atau mengganggu keamanan situs.</li></ul>`],
      ['Akses admin', `<p>Area dashboard hanya untuk admin yang berwenang. Upaya mengakses area tersebut tanpa izin dilarang dan dapat dikenai tindakan sesuai hukum yang berlaku.</p>`],
      ['Komentar dan diskusi', `<p>Komentar bersifat anonim. Namamu tampil otomatis sebagai "Anonim" diikuti nomor. Meski anonim, kamu tetap bertanggung jawab atas isi komentarmu.</p><ul class="no"><li>ujaran kebencian, pelecehan, ancaman, atau konten SARA;</li><li>spam, iklan, dan tautan promosi;</li><li>spoiler tanpa peringatan;</li><li>data pribadi orang lain;</li><li>konten yang melanggar hukum atau hak pihak lain.</li></ul><p>Sistem menerapkan jeda antar komentar dan batas jumlah komentar per periode untuk mencegah spam. Admin berhak menghapus komentar yang melanggar tanpa pemberitahuan.</p>`],
      ['Rating dan voting', `<p>Setiap perangkat dapat memberi satu suara untuk setiap judul. Skor yang tampil adalah rata-rata dari seluruh suara dan diperbarui otomatis.</p><p>Mencoba memanipulasi rating, misalnya dengan menghapus data peramban berulang kali untuk memberi suara lagi, tidak diperkenankan.</p>`],
      ['Konten dan peringatan', `<p>Beberapa judul dapat memuat tema serius seperti konflik, kehilangan, atau kekerasan fiksi. Genre dan sinopsis ditampilkan di halaman judul sebagai panduan. Pembaca bertanggung jawab memilih bacaan yang sesuai dengan dirinya.</p><p>Jadwal tayang, urutan chapter, dan isi karya dapat diubah atau diperbarui oleh kreator kapan saja.</p>`],
      ['Ketersediaan layanan', `<p>Kami berusaha menjaga situs tetap bisa diakses, tetapi tidak dapat menjamin layanan bebas gangguan. Situs dapat dihentikan sementara untuk perawatan atau perbaikan.</p>`],
      ['Batasan tanggung jawab', `<p>Situs disediakan sebagaimana adanya. Sejauh diizinkan hukum, Monoritters tidak bertanggung jawab atas kerugian yang timbul dari penggunaan situs, gangguan layanan, atau komentar yang ditulis pengguna lain.</p>`],
      ['Laporan dan permintaan', `<p>Jika kamu menemukan komentar yang melanggar aturan, atau merasa ada konten yang melanggar hak pihak lain, sampaikan melalui kanal resmi Monoritters yang diumumkan di bagian Pengumuman di beranda. Kami akan meninjau laporan secepat mungkin.</p>`],
      ['Perubahan dan hukum yang berlaku', `<p>Ketentuan ini dapat diperbarui sewaktu-waktu. Tanggal pembaruan terakhir tertera di bagian atas halaman. Dengan terus menggunakan situs setelah perubahan, kamu dianggap menyetujui ketentuan yang baru.</p><p>Ketentuan ini tunduk pada hukum yang berlaku di Republik Indonesia.</p>`]
    ]
  },
  privacy: {
    title: 'Kebijakan Privasi',
    intro: 'Monoritters dibuat supaya kamu bisa membaca tanpa memberi data pribadi. Halaman ini menjelaskan apa saja yang tersimpan, untuk apa, dan bagaimana kamu mengendalikannya.',
    keys: [['lock', 'Tanpa akun', 'Tidak ada pendaftaran, email, atau kata sandi untuk pembaca.'], ['eye', 'Tanpa pelacak iklan', 'Kami tidak menjual data dan tidak memasang pelacak iklan.'], ['trash', 'Kamu yang pegang kendali', 'Data di perangkatmu bisa dihapus kapan saja.']],
    sections: [
      ['Prinsip kami', `<p>Kami hanya menyimpan data yang benar-benar dibutuhkan agar situs berfungsi: membatasi satu suara per perangkat, menampilkan nama komentar anonim, dan mengingat pilihan tampilan bacamu.</p>`],
      ['Data yang tersimpan di perangkatmu', `<p>Situs menyimpan sedikit data di peramban kamu (localStorage dan IndexedDB):</p><ul><li><b>ID perangkat acak</b> untuk membatasi satu suara per judul. ID ini tidak berisi nama, email, atau data pengenal lain;</li><li><b>Nomor anonim</b> yang dipakai sebagai nama komentar, misalnya "Anonim #123";</li><li><b>Preferensi baca</b>: lebar halaman dan warna latar;</li><li><b>Catatan waktu komentar</b> untuk menerapkan jeda anti-spam;</li><li><b>Konten situs</b>: judul, chapter, komentar, rating, dan pengumuman.</li></ul>`],
      ['Data yang tidak kami kumpulkan', `<ul class="no"><li>nama asli, email, atau nomor telepon pembaca;</li><li>lokasi yang tepat;</li><li>riwayat penelusuranmu di situs lain;</li><li>data untuk iklan bertarget.</li></ul>`],
      ['Bagaimana data dipakai', `<p>Data hanya dipakai untuk fungsi situs: menampilkan rating, menjaga batas satu suara per perangkat, menampilkan komentar, dan mengingat preferensi tampilanmu. Data tidak dijual dan tidak dibagikan untuk keperluan pemasaran.</p>`],
      ['Komentar bersifat publik', `<p>Komentar yang kamu kirim dapat dibaca siapa saja dan ditampilkan dengan nama anonim. Jangan menulis informasi pribadi seperti nomor telepon, alamat, atau akun media sosial di kolom komentar.</p>`],
      ['Layanan pihak ketiga', `<p>Situs memuat huruf (font) dari Google Fonts. Saat memuatnya, alamat IP dan informasi peramban kamu dapat diterima oleh penyedia font sesuai kebijakan privasi mereka. Di luar itu, situs ini tidak memuat skrip pelacak.</p>`],
      ['Keamanan', `<p>Area admin dilindungi login khusus, dan sesi admin hanya bertahan selama tab peramban terbuka. Kami berusaha menjaga data tetap aman, tetapi tidak ada metode penyimpanan yang sepenuhnya bebas risiko.</p>`],
      ['Hak dan kendali kamu', `<p>Kamu dapat melihat dan menghapus data yang tersimpan di perangkatmu kapan saja lewat panel "Data di perangkat ini" di bawah daftar bagian. Kamu juga bisa menghapus data situs lewat pengaturan peramban.</p><p class="note">Menghapus data akan mengatur ulang ID perangkat dan nomor anonim, sehingga kamu bisa memberi suara lagi dan mendapat nomor anonim baru.</p>`],
      ['Anak-anak', `<p>Situs ini tidak ditujukan untuk mengumpulkan data pribadi anak. Orang tua atau wali disarankan mendampingi anak saat membaca, terutama untuk judul dengan tema serius.</p>`],
      ['Perubahan kebijakan', `<p>Kebijakan ini dapat diperbarui. Perubahan penting akan diumumkan di bagian Pengumuman di beranda, dan tanggal pembaruan terakhir tertera di bagian atas halaman.</p>`]
    ]
  }
};
function viewLegal(kind) {
  const L = LEGAL[kind];
  setTitle(L.title);
  const upd = fmtDate(new Date().toISOString());
  const agreed = (LS.get(KEY.agree, {}))[kind];
  app.innerHTML = `<div id="legalRoot">
    <div class="wrap legal-hero">
      <div class="legal-switch"><a class="chip ${kind === 'terms' ? 'on' : ''}" href="#/terms">Ketentuan Layanan</a><a class="chip ${kind === 'privacy' ? 'on' : ''}" href="#/privacy">Kebijakan Privasi</a></div>
      <h1 class="fade-up">${L.title}</h1>
      <p class="fade-up" style="--d:100ms">${L.intro}</p>
      <p class="muted fade-up" style="--d:160ms;margin-top:8px;font-size:.88rem">Terakhir diperbarui: ${upd}</p>
    </div>
    <div class="wrap legal-grid">
      <aside class="toc"><h4>Isi halaman</h4><ol>${L.sections.map((s, i) => `<li><button type="button" data-go="${i}">${esc(s[0])}</button></li>`).join('')}</ol></aside>
      <div>
        <div class="keys">${L.keys.map((k, i) => `<div class="key rv" style="--d:${i * 90}ms">${ICON[k[0]]}<b>${k[1]}</b><span>${k[2]}</span></div>`).join('')}</div>
        <div class="acc-tools"><small>Ketuk judul bagian untuk membuka isinya.</small><div style="display:flex;gap:8px"><button class="btn small" id="openAll" type="button">Buka semua</button><button class="btn small ghost" id="closeAll" type="button">Tutup semua</button></div></div>
        <div id="accs">${L.sections.map((s, i) => `<section class="acc ${i === 0 ? 'open' : ''}" id="sec-${i}" data-i="${i}"><button class="acc-h" type="button" aria-expanded="${i === 0}"><span class="n">${i + 1}</span><span class="t">${esc(s[0])}</span>${ICON.chev}</button><div class="acc-b"><div><div class="acc-in">${s[1]}</div></div></div></section>`).join('')}</div>
        ${kind === 'privacy' ? `<div class="live"><h3>Data di perangkat ini</h3><p class="muted">Ini yang saat ini tersimpan di peramban kamu.</p><dl id="liveData"></dl><button class="btn danger" id="wipeMine" type="button">Hapus data saya di perangkat ini</button></div>` : ''}
        <div class="agree rv"><p>${kind === 'terms' ? 'Sudah baca dan paham aturannya? Tandai di sini supaya kamu tahu kamu sudah membacanya.' : 'Sudah paham bagaimana datamu diperlakukan? Tandai di sini.'}</p><button class="btn ${agreed ? 'done' : 'primary'}" id="agreeBtn" type="button">${agreed ? '✓ Sudah dibaca' : 'Saya mengerti'}</button></div>
      </div>
    </div></div>`;

  const accs = $$('.acc');
  const setOpen = (a, on) => { a.classList.toggle('open', on); $('.acc-h', a).setAttribute('aria-expanded', on); };
  accs.forEach(a => $('.acc-h', a).onclick = () => setOpen(a, !a.classList.contains('open')));
  $('#openAll').onclick = () => accs.forEach(a => setOpen(a, true));
  $('#closeAll').onclick = () => accs.forEach(a => setOpen(a, false));
  $$('[data-go]').forEach(b => b.onclick = () => {
    const a = $('#sec-' + b.dataset.go); setOpen(a, true);
    const y = a.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
  });
  // Scroll-spy + progres baca
  const tocBtns = $$('[data-go]');
  trackProgress($('#legalRoot'));
  onScroll(y => {
    let cur = 0;
    accs.forEach((a, i) => { if (a.getBoundingClientRect().top < 160) cur = i; });
    tocBtns.forEach((b, i) => b.classList.toggle('on', i === cur));
  });
  $('#agreeBtn').onclick = e => {
    const ag = LS.get(KEY.agree, {}); ag[kind] = new Date().toISOString(); LS.set(KEY.agree, ag);
    e.currentTarget.className = 'btn done check-pop'; e.currentTarget.textContent = '✓ Sudah dibaca';
    toast('Terima kasih sudah membaca.');
  };
  if (kind === 'privacy') {
    const drawLive = () => {
      const votes = data.manhwas.filter(m => m.voters && m.voters[LS.get(KEY.device, '')]).length;
      const r = LS.get(KEY.reader, { width: 'standard', theme: 'dark' });
      $('#liveData').innerHTML = `<dt>ID perangkat</dt><dd>${LS.get(KEY.device, null) ? 'Tersimpan' : 'Belum dibuat'}</dd>
        <dt>Nama komentar</dt><dd>${LS.get(KEY.anon, null) ? 'Anonim #' + LS.get(KEY.anon) : 'Belum dibuat'}</dd>
        <dt>Tampilan baca</dt><dd>${esc(r.theme)} · ${esc(r.width)}</dd>
        <dt>Suara yang kamu berikan</dt><dd>${votes} judul</dd>`;
    };
    drawLive();
    $('#wipeMine').onclick = () => {
      if (!confirm('Hapus ID perangkat, nama anonim, dan preferensi baca di perangkat ini?')) return;
      [KEY.device, KEY.anon, KEY.lastC, KEY.cTimes, KEY.reader, KEY.agree].forEach(LS.del);
      toast('Data di perangkat ini sudah dihapus.'); drawLive();
    };
  }
}

/* ---------- Admin ---------- */
let adminTab = 'upload';
let pending = [];
let selSeries = null;

function viewAdmin() {
  if (!isAdmin()) { toast('Halaman ini khusus admin.', true); location.hash = '#/'; return; }
  setTitle('Dashboard');
  const tabs = [['upload', 'Upload chapter'], ['series', 'Manhwa & sinopsis'], ['chars', 'Karakter'], ['news', 'Pengumuman'], ['comments', 'Komentar'], ['display', 'Tampilan']];
  app.innerHTML = `<section class="wrap admin">
    <div class="admin-head"><h1>Dashboard admin</h1><button class="btn" id="logoutBtn" type="button">Keluar</button></div>
    <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button class="tab ${k === adminTab ? 'on' : ''}" data-at="${k}" role="tab">${l}</button>`).join('')}</div>
    <div id="adminBody"></div></section>`;
  $('#logoutBtn').onclick = logout;
  let previews = [];
  onCleanup(() => previews.forEach(u => URL.revokeObjectURL(u)));
  const ctx = { setPreviews: arr => { previews.forEach(u => URL.revokeObjectURL(u)); previews = arr; }, rerender: () => renderTab() };
  const renderTab = () => {
    const body = $('#adminBody'); body.classList.remove('swap'); void body.offsetWidth; body.classList.add('swap');
    ({ upload: tabUpload, series: tabSeries, chars: tabChars, news: tabNews, comments: tabComments, display: tabDisplay }[adminTab])(body, ctx);
  };
  $$('[data-at]').forEach(b => b.onclick = () => { adminTab = b.dataset.at; $$('[data-at]').forEach(x => x.classList.toggle('on', x === b)); renderTab(); });
  renderTab();
}
const seriesOptions = sel => data.manhwas.map(m => `<option value="${m.id}" ${m.id === sel ? 'selected' : ''}>${esc(m.title)}</option>`).join('');
const noSeries = () => emptyState('Belum ada manhwa', 'Buat manhwa pertama di tab "Manhwa & sinopsis".');

function tabUpload(body, ctx) {
  if (!data.manhwas.length) { body.innerHTML = noSeries(); return; }
  if (!find(selSeries)) selSeries = data.manhwas[0].id;
  body.innerHTML = `
  <form class="panel" id="upForm">
    <label>Manhwa tujuan<select id="upSeries">${seriesOptions(selSeries)}</select></label>
    <div class="row2">
      <label>Nomor chapter<input id="upNum" type="number" step="any" min="0" required></label>
      <label>Judul chapter<input id="upTitle" type="text" maxlength="120" required placeholder="Contoh: Lonceng di Menara Barat"></label>
    </div>
    <div class="file-box">
      <input type="file" id="upFiles" multiple accept="image/*">
      <p class="file-info" id="upInfo"></p>
    </div>
    <div class="previews" id="previews"></div>
    <div class="progress" id="upProg" hidden><i></i></div>
    <p class="form-msg" id="upMsg" role="alert"></p>
    <div><button class="btn primary" type="submit" id="upBtn">Unggah chapter</button></div>
  </form>
  <h3>Chapter yang sudah tayang</h3><div class="table" id="chList"></div>`;
  const sel = $('#upSeries'), num = $('#upNum');
  const suggest = () => { const l = latest(find(sel.value)); num.value = l ? Math.floor(l.num) + 1 : 1; };
  const drawChapters = () => {
    const m = find(sel.value);
    $('#chList').innerHTML = m.chapters.length ? [...m.chapters].reverse().map(c => `<div class="trow"><div><strong>Chapter ${esc(c.num)}: ${esc(c.title)}</strong><br><span>${c.count} halaman · ${fmtDate(c.date)}</span></div><button class="btn small danger" data-rm="${c.id}" type="button">Hapus</button></div>`).join('') : '<div class="empty">Belum ada chapter untuk judul ini.</div>';
    $$('[data-rm]').forEach(b => b.onclick = async () => {
      if (!confirm('Hapus chapter ini beserta semua halamannya?')) return;
      const ch = m.chapters.find(c => c.id === b.dataset.rm);
      m.chapters = m.chapters.filter(c => c.id !== ch.id);
      try { await DB.del(ch.id); } catch { }
      save(); drawChapters(); suggest(); toast('Chapter dihapus.');
    });
  };
  const drawPreviews = () => {
    const urls = pending.map(f => URL.createObjectURL(f));
    ctx.setPreviews(urls);
    $('#previews').innerHTML = pending.map((f, i) => `<figure class="pv"><img src="${urls[i]}" alt=""><figcaption>${i + 1}. ${esc(f.name)}</figcaption>
      <div class="pv-actions"><button type="button" data-mv="${i}" data-d="-1" aria-label="Geser ke depan">◀</button><button type="button" data-x="${i}" aria-label="Buang">✕</button><button type="button" data-mv="${i}" data-d="1" aria-label="Geser ke belakang">▶</button></div></figure>`).join('');
    const mb = pending.reduce((s, f) => s + f.size, 0) / 1048576;
    $('#upInfo').textContent = pending.length ? `${pending.length} gambar dipilih · ${mb.toFixed(1)} MB. Halaman akan dibaca dari atas ke bawah sesuai urutan ini.` : 'Pilih banyak gambar sekaligus. Urutan mengikuti nama file, dan bisa kamu geser setelahnya.';
    $$('[data-x]').forEach(b => b.onclick = () => { pending.splice(+b.dataset.x, 1); drawPreviews(); });
    $$('[data-mv]').forEach(b => b.onclick = () => {
      const i = +b.dataset.mv, j = i + +b.dataset.d;
      if (j < 0 || j >= pending.length) return;
      [pending[i], pending[j]] = [pending[j], pending[i]]; drawPreviews();
    });
  };
  sel.onchange = () => { selSeries = sel.value; suggest(); drawChapters(); };
  $('#upFiles').onchange = e => { pending = Array.from(e.target.files).filter(f => f.type.startsWith('image/')).sort(natural); drawPreviews(); };
  $('#upForm').onsubmit = async e => {
    e.preventDefault();
    const msg = $('#upMsg'); msg.className = 'form-msg'; msg.textContent = '';
    const m = find(sel.value), n = parseFloat(num.value), title = $('#upTitle').value.trim();
    if (isNaN(n) || n < 0) { msg.textContent = 'Nomor chapter tidak valid.'; return; }
    if (!title) { msg.textContent = 'Judul chapter wajib diisi.'; return; }
    if (!pending.length) { msg.textContent = 'Pilih minimal satu gambar halaman.'; return; }
    if (m.chapters.some(c => c.num === n)) { msg.textContent = `Chapter ${n} sudah ada di ${m.title}. Hapus dulu atau gunakan nomor lain.`; return; }
    const btn = $('#upBtn'), prog = $('#upProg'); btn.disabled = true; btn.textContent = 'Menyimpan…'; prog.hidden = false;
    $('i', prog).style.width = '35%';
    try {
      const id = 'ch_' + uid(10);
      await DB.put(id, pending);
      $('i', prog).style.width = '85%';
      m.chapters.push({ id, num: n, title, date: new Date().toISOString(), count: pending.length });
      sortChapters(m);
      if (!save()) throw new Error('save');
      $('i', prog).style.width = '100%';
      toast(`Chapter ${n} tayang. Pembaca bisa langsung membacanya.`);
      pending = []; $('#upFiles').value = ''; $('#upTitle').value = '';
      drawPreviews(); drawChapters(); suggest();
    } catch (err) {
      msg.textContent = 'Gagal menyimpan chapter. Penyimpanan peramban mungkin penuh. Coba kurangi ukuran gambar.';
    } finally {
      btn.disabled = false; btn.textContent = 'Unggah chapter';
      setTimeout(() => { prog.hidden = true; $('i', prog).style.width = '0'; }, 600);
    }
  };
  suggest(); drawChapters(); drawPreviews();
}

function tabSeries(body) {
  const draw = id => {
    const isNew = id === '__new';
    const m = isNew ? { title: '', author: 'Monoritters', status: 'Berjalan', genres: [], synopsis: '', cover: '' } : find(id);
    body.innerHTML = `<form class="panel" id="sForm">
      <label>Pilih manhwa<select id="sSel">${seriesOptions(id)}<option value="__new" ${isNew ? 'selected' : ''}>+ Manhwa baru</option></select></label>
      <label>Judul<input id="sTitle" maxlength="80" required value="${esc(m.title)}"></label>
      <div class="row3"><label>Penulis / kreator<input id="sAuthor" maxlength="60" value="${esc(m.author)}"></label>
        <label>Status<select id="sStatus">${['Berjalan', 'Tamat', 'Hiatus'].map(s => `<option ${s === m.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label></div>
      <label>Genre (pisahkan dengan koma)<input id="sGenres" value="${esc(m.genres.join(', '))}" placeholder="Fantasi, Aksi"></label>
      <label>Sampul (opsional, bisa foto dari perangkat)
        <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">${m.cover ? `<img class="cover-prev" src="${m.cover}" alt="">` : ''}<input type="file" id="sCover" accept="image/*" style="flex:1;min-width:200px"></div></label>
      ${m.cover ? '<label class="check"><input type="checkbox" id="sRmCover"> Pakai sampul bawaan lagi</label>' : ''}
      <label>Sinopsis<textarea id="sSyn" maxlength="2000">${esc(m.synopsis)}</textarea></label>
      <p class="form-msg" id="sMsg"></p>
      <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn primary" type="submit">${isNew ? 'Buat manhwa' : 'Simpan perubahan'}</button>
        ${isNew ? '' : '<button class="btn danger" type="button" id="sDel">Hapus manhwa</button>'}</div>
    </form>`;
    $('#sSel').onchange = e => draw(e.target.value);
    $('#sForm').onsubmit = async e => {
      e.preventDefault();
      const title = $('#sTitle').value.trim(); if (!title) return;
      const genres = $('#sGenres').value.split(',').map(s => s.trim()).filter(Boolean);
      const fields = { title, author: $('#sAuthor').value.trim() || 'Monoritters', status: $('#sStatus').value, genres, synopsis: $('#sSyn').value.trim() };
      const f = $('#sCover').files[0];
      try {
        if (f) fields.cover = await fileToCover(f);
        else if ($('#sRmCover') && $('#sRmCover').checked) fields.cover = '';
      } catch { toast('Gambar sampul tidak bisa dibaca.', true); return; }
      if (isNew) {
        const nm = Object.assign({ id: slug(title) + '-' + uid(4), hue: Math.floor(Math.random() * 360), votes: { sum: 0, count: 0 }, voters: {}, chapters: [], characters: [], cover: '' }, fields);
        data.manhwas.push(nm); save(); selSeries = nm.id; toast('Manhwa baru dibuat.'); draw(nm.id);
      } else { Object.assign(m, fields); save(); toast('Perubahan disimpan.'); draw(m.id); }
    };
    if (!isNew) $('#sDel').onclick = async () => {
      if (!confirm(`Hapus "${m.title}" beserta semua chapter dan komentarnya?`)) return;
      for (const c of m.chapters) { try { await DB.del(c.id); } catch { } }
      data.manhwas = data.manhwas.filter(x => x.id !== m.id);
      data.comments = data.comments.filter(c => c.mid !== m.id);
      save(); toast('Manhwa dihapus.'); draw(data.manhwas[0] ? data.manhwas[0].id : '__new');
    };
  };
  draw(data.manhwas[0] ? data.manhwas[0].id : '__new');
}

function tabChars(body) {
  if (!data.manhwas.length) { body.innerHTML = noSeries(); return; }
  if (!find(selSeries)) selSeries = data.manhwas[0].id;
  const draw = () => {
    const m = find(selSeries);
    body.innerHTML = `<div class="panel"><label>Manhwa<select id="cSel">${seriesOptions(selSeries)}</select></label>
      <div id="cRows" style="display:grid;gap:14px">${m.characters.map((c, i) => `
        <div class="edit-row" data-i="${i}">
          <div class="row3"><label>Nama<input data-f="name" maxlength="60" value="${esc(c.name)}"></label><label>Peran<input data-f="role" maxlength="60" value="${esc(c.role)}"></label></div>
          <label>Deskripsi<textarea data-f="desc" maxlength="500" style="min-height:80px">${esc(c.desc)}</textarea></label>
          <div class="acts"><button class="btn small danger" type="button" data-rmc="${i}">Hapus karakter</button></div></div>`).join('') || '<div class="empty">Belum ada karakter.</div>'}</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" type="button" id="cAdd">+ Tambah karakter</button><button class="btn primary" type="button" id="cSave">Simpan karakter</button></div></div>`;
    const collect = () => $$('.edit-row').map(r => ({ name: $('[data-f=name]', r).value.trim(), role: $('[data-f=role]', r).value.trim(), desc: $('[data-f=desc]', r).value.trim() }));
    $('#cSel').onchange = e => { selSeries = e.target.value; draw(); };
    $('#cAdd').onclick = () => { m.characters = collect(); m.characters.push({ name: '', role: '', desc: '' }); draw(); };
    $$('[data-rmc]').forEach(b => b.onclick = () => { m.characters = collect(); m.characters.splice(+b.dataset.rmc, 1); draw(); });
    $('#cSave').onclick = () => { m.characters = collect().filter(c => c.name); save(); toast('Karakter disimpan.'); draw(); };
  };
  draw();
}

function tabNews(body) {
  const draw = () => {
    const list = [...data.announcements].sort((a, b) => new Date(b.date) - new Date(a.date));
    body.innerHTML = `<form class="panel" id="nForm"><label>Pengumuman baru (tampil di beranda)<textarea id="nText" maxlength="400" required placeholder="Contoh: Chapter 4 tayang Jumat ini."></textarea></label><div><button class="btn primary" type="submit">Terbitkan</button></div></form>
      <h3>Pengumuman aktif</h3><div style="display:grid;gap:12px;max-width:860px">${list.map(n => `<div class="edit-row" data-id="${n.id}"><textarea maxlength="400" style="min-height:70px">${esc(n.text)}</textarea><div class="acts"><span class="muted" style="margin-right:auto;font-size:.82rem">${fmtDate(n.date)}</span><button class="btn small" data-save="${n.id}" type="button">Simpan</button><button class="btn small danger" data-del="${n.id}" type="button">Hapus</button></div></div>`).join('') || '<div class="empty">Belum ada pengumuman.</div>'}</div>`;
    $('#nForm').onsubmit = e => {
      e.preventDefault(); const t = $('#nText').value.trim(); if (!t) return;
      data.announcements.push({ id: 'a_' + uid(6), text: t, date: new Date().toISOString() }); save(); toast('Pengumuman terbit di beranda.'); draw();
    };
    $$('[data-save]').forEach(b => b.onclick = () => { const a = data.announcements.find(x => x.id === b.dataset.save); a.text = $('textarea', b.closest('.edit-row')).value.trim() || a.text; save(); toast('Pengumuman diperbarui.'); });
    $$('[data-del]').forEach(b => b.onclick = () => { if (!confirm('Hapus pengumuman ini?')) return; data.announcements = data.announcements.filter(x => x.id !== b.dataset.del); save(); draw(); });
  };
  draw();
}

function tabComments(body) {
  const draw = () => {
    const list = [...data.comments].sort((a, b) => new Date(b.date) - new Date(a.date));
    body.innerHTML = `<h3>Komentar pembaca (${list.length})</h3><div class="table">${list.map(c => { const m = find(c.mid); return `<div class="trow"><div><strong>${esc(c.name)}</strong> <span>di ${esc(m ? m.title : 'judul yang sudah dihapus')} · ${timeAgo(c.date)}</span><p style="white-space:pre-wrap;word-break:break-word">${esc(c.text)}</p></div><button class="btn small danger" data-dc="${c.id}" type="button">Hapus</button></div>`; }).join('') || '<div class="empty">Belum ada komentar dari pembaca.</div>'}</div>`;
    $$('[data-dc]').forEach(b => b.onclick = () => { data.comments = data.comments.filter(c => c.id !== b.dataset.dc); save(); draw(); });
  };
  draw();
}

function tabDisplay(body, ctx) {
  const dim0 = Math.round(LS.get(KEY.dim, .7) * 100);
  body.innerHTML = `
  <div class="panel">
    <h3 style="margin:0">Foto latar beranda</h3>
    <p class="muted">Pilih foto dari perangkatmu. Foto landscape dengan lebar minimal 1600 px paling bagus. Kamu juga bisa menaruh file <b>hero.jpg</b> di folder yang sama dengan index.html.</p>
    <div class="hero-prev" id="hPrev"></div>
    <div class="file-box"><input type="file" id="hFile" accept="image/*"></div>
    <label>Seberapa gelap foto (supaya tulisan tetap terbaca)
      <div class="range"><input type="range" id="hDim" min="30" max="95" value="${dim0}" style="flex:1"><span id="hDimV">${dim0}%</span></div></label>
    <p class="form-msg" id="hMsg"></p>
    <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn primary" id="hSave" type="button">Pakai foto ini</button><button class="btn" id="hReset" type="button">Kembali ke latar bawaan</button></div>
  </div>
  <div class="panel">
    <h3 style="margin:0">Atur ulang semua data ke 0</h3>
    <p class="muted">Menghapus semua manhwa, chapter, komentar, rating, dan pengumuman di peramban ini. Tidak bisa dibatalkan.</p>
    <div><button class="btn danger" id="wipe" type="button">Hapus semua data</button></div>
  </div>`;
  let chosen = null, chosenURL = null;
  $('#hFile').onchange = e => {
    chosen = e.target.files[0] || null;
    if (chosen) { chosenURL = URL.createObjectURL(chosen); ctx.setPreviews([chosenURL]); $('#hPrev').style.backgroundImage = `url("${chosenURL}")`; }
  };
  $('#hDim').oninput = e => {
    const v = +e.target.value / 100; $('#hDimV').textContent = e.target.value + '%';
    document.documentElement.style.setProperty('--hero-dim', v); LS.set(KEY.dim, v);
  };
  $('#hSave').onclick = async () => {
    if (!chosen) { $('#hMsg').textContent = 'Pilih foto dulu.'; return; }
    try { await DB.put('__hero', chosen); setHeroVar(chosenURL); toast('Foto latar diperbarui. Cek di beranda.'); $('#hMsg').textContent = ''; }
    catch { $('#hMsg').textContent = 'Gagal menyimpan foto. Coba foto dengan ukuran lebih kecil.'; }
  };
  $('#hReset').onclick = async () => { try { await DB.del('__hero'); } catch { } await loadHero(); $('#hPrev').style.backgroundImage = ''; toast('Latar dikembalikan ke bawaan.'); };
  $('#wipe').onclick = async () => {
    if (!confirm('Hapus SEMUA manhwa, chapter, komentar, rating, dan pengumuman?')) return;
    for (const m of data.manhwas) for (const c of m.chapters) { try { await DB.del(c.id); } catch { } }
    data = emptyData(); save(); toast('Semua data sudah diatur ulang ke 0.');
  };
}

/* ---------- Login admin ---------- */
const modal = $('#loginModal');
let fails = 0, lockUntil = 0;
function openLogin() {
  if (isAdmin()) { location.hash = '#/admin'; return; }
  modal.hidden = false; $('#loginMsg').textContent = ''; $('#loginForm').reset();
  setTimeout(() => $('#loginForm [name=email]').focus(), 30);
}
function closeLogin() { modal.hidden = true; }
function updateAuthUI() { ['#navAdmin', '#bnAdmin'].forEach(s => { $(s).hidden = !isAdmin(); }); }
function logout() { sessionStorage.removeItem(KEY.admin); updateAuthUI(); toast('Kamu sudah keluar.'); location.hash = '#/'; }
$('#footerM').onclick = openLogin;
$$('[data-close]', modal).forEach(el => el.onclick = closeLogin);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeLogin(); });
$('#loginForm').onsubmit = e => {
  e.preventDefault();
  const msg = $('#loginMsg');
  if (Date.now() < lockUntil) { msg.textContent = `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil((lockUntil - Date.now()) / 1000)} detik.`; return; }
  const f = e.target, email = f.email.value.trim().toLowerCase(), pass = f.pass.value;
  if (email === ADMIN.email && pass === ADMIN.pass) {
    sessionStorage.setItem(KEY.admin, '1'); fails = 0; closeLogin(); updateAuthUI();
    toast('Selamat datang, kreator.'); location.hash = '#/admin';
  } else {
    fails++; msg.textContent = 'Email atau kata sandi salah.';
    if (fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; msg.textContent = 'Terlalu banyak percobaan. Tunggu 30 detik.'; }
  }
};

/* ---------- Init ---------- */
$('#year').textContent = new Date().getFullYear();
deviceId(); loadHero(); updateAuthUI();
window.addEventListener('hashchange', router);
router();
})();