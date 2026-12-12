import { LineEngine, resample, liftCrossings, makeTagTextures } from './line.js';

const root = document.documentElement;
const qs = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const freezeT = qs.has('t') ? Math.max(0, parseFloat(qs.get('t')) || 0) : null;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
window.__cc = { ok: true };

// ---------- entrances ----------
$$('.label, .sec-head h2, .sec-sub, .why-lead, .why-cols p, .principle, .scoreboard, .tier, .closing-row .btn, .hero-intro > *').forEach((el) => {
  el.setAttribute('data-r', '');
});
$$('.principle, .tier, .why-cols p').forEach((el, i) => el.style.setProperty('--d', `${(i % 3) * 0.09}s`));
$$('.hero-intro > *').forEach((el, i) => el.style.setProperty('--d', `${0.25 + i * 0.1}s`));
$$('.hero-title .w, .hero-title em').forEach((el, i) => el.style.setProperty('--d', `${0.1 + i * 0.11}s`));
const io = new IntersectionObserver((es) => {
  for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
$$('[data-r]').forEach((el) => io.observe(el));

// ---------- join dialog ----------
const dialog = $('#joinDialog');
$$('[data-join]').forEach((b) => b.addEventListener('click', (e) => {
  if (b.getAttribute('href') !== '#join') return; // a real payment link: let it through
  e.preventDefault();
  $('#joinBody').textContent = `${b.dataset.join}, $${b.dataset.price} a month, isn't taking payments yet. Check back soon.`;
  dialog.showModal();
}));
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

// ---------- subscribe dock ----------
{
  const dock = $('#dock'), seen = new Map();
  const update = () => dock.classList.toggle('on', seen.get('heroCta') === false && !seen.get('membership') && !seen.get('closing'));
  const note = (es) => { for (const e of es) seen.set(e.target.id, e.isIntersecting); update(); };
  new IntersectionObserver(note).observe($('#heroCta'));
  const io = new IntersectionObserver(note, { rootMargin: '0px 0px -12% 0px' });
  ['membership', 'closing'].forEach((id) => io.observe($('#' + id)));
}

// ---------- the line ----------
let engine = null;
const canvas = document.createElement('canvas');
canvas.id = 'line';
canvas.setAttribute('aria-hidden', 'true');
try {
  document.body.appendChild(canvas);
  engine = new LineEngine(canvas, { reduced });
  root.classList.add('gl');
} catch (err) {
  console.warn('The line could not start:', err);
  canvas.remove();
  engine = null;
  root.classList.add('no-gl');
}

const pageRect = (el) => {
  const r = el.getBoundingClientRect();
  const l = r.left + scrollX, t = r.top + scrollY;
  return { l, t, r: l + r.width, b: t + r.height, w: r.width, h: r.height, cx: l + r.width / 2, cy: t + r.height / 2 };
};
function baselineOf(el) {
  const probe = document.createElement('span');
  probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
  el.appendChild(probe);
  const y = probe.getBoundingClientRect().top + scrollY;
  probe.remove();
  return y;
}

let layout = null;
function buildPath() {
  const W = root.clientWidth;
  const desktop = W >= 900;
  const R = desktop ? clamp(W * 0.0058, 8.6, 12) : clamp(W * 0.0105, 6.4, 8.4);
  const sp = R;
  const sc = R / 9;
  const pad = clamp(W * 0.04, 20, 76);
  const OL = -150, OR = W + 150;
  const pts = [];
  const add = (x, y) => pts.push([x, y]);

  // hero
  const hero = pageRect($('#hero'));
  const title = $('.hero-title');
  const F = parseFloat(getComputedStyle(title).fontSize);
  const em = pageRect($('.hero-title em'));
  const base2 = baselineOf($('.hero-title em'));
  const yu = base2 + F * (desktop ? 0.14 : 0.22);
  const l1 = pageRect($('.hero-title .l1'));
  let ax, ay;
  if (desktop) {
    const wa = pageRect($('[data-gap="a"]')), wb = pageRect($('[data-gap="b"]'));
    const gx = lerp(wa.r, wb.l, 0.6);
    ax = W - pad - 250 * sc; ay = hero.t + Math.max(196, hero.h * 0.2);
    const V = l1.t + F * 0.1 - ay;
    const th0 = 0.3;
    for (const th of [th0, th0 + 0.07, 0.62, 0.86, 1.1, 1.32, 1.5]) {
      add(gx + (ax - gx) * (1 - Math.sin(th)) / (1 - Math.sin(th0)), ay + V * (Math.cos(th0) - Math.cos(th)) / Math.cos(th0));
    }
    add(gx, l1.t + F * 0.3);
    add(gx, l1.t + F * 0.52);
    add(gx, l1.b - F * 0.02);
    add(gx - W * 0.006, l1.b + F * 0.26);
    add(gx - W * 0.035, yu - F * 0.17);
    add(Math.max(em.r + W * 0.015, gx - W * 0.11), yu - F * 0.015);
    add(em.l + em.w * 0.7, yu + F * 0.012);
    add(em.l + em.w * 0.36, yu + F * 0.02);
    add(em.l + em.w * 0.05, yu);
    add(-70, yu + F * 0.1);
    add(OL, yu + F * 0.5);
  } else {
    ax = W - pad - 150 * sc - 48; ay = hero.t + 138;
    const top = pageRect(title).t;
    const V = top - ay;
    add(ax, ay);
    add(ax - 44, ay + 20);
    add(W * 0.34, ay + V * 0.34);
    add(W * 0.14, ay + V * 0.56);
    add(W * 0.3, ay + V * 0.8);
    add(W * 0.72, ay + V * 0.8);
    add(W + 16, ay + V * 0.98);
    add(W + 40, top + (yu - top) * 0.55);
    add(W - 6, yu - F * 0.12);
    add(em.r - em.w * 0.1, yu);
    add(em.l + em.w * 0.4, yu + F * 0.03);
    add(em.l, yu);
    add(-50, yu + F * 0.12);
    add(OL, yu + F * 0.6);
  }
  const heroCtrl = pts.length;

  // why: a tangle beside "full of camps"
  const st = pageRect($('[data-stage="tangle"]'));
  {
    const cx = st.l + st.w * (desktop ? 0.5 : 0.55), cy = st.t + st.h * (desktop ? 0.44 : 0.5);
    const a = desktop ? Math.min(st.w * 0.4, 190) : Math.min(st.w * 0.3, st.h * 0.44);
    const b = desktop ? a * 0.86 : a * 0.8;
    add(OL - 40, st.t - 160);
    add(-60, st.t + st.h * 0.1);
    const K = 30;
    for (let k = 0; k <= K; k++) {
      const u = k / K, ang = -2.5 + u * Math.PI * 2 * 2.4;
      add(cx + a * (0.7 + 0.3 * Math.sin(u * 9.1 + 1)) * Math.cos(ang) + a * 0.24 * Math.sin(u * 5.3),
          cy + b * (0.76 + 0.24 * Math.cos(u * 7.7)) * Math.sin(ang) + b * 0.2 * Math.cos(u * 4.1 + 2));
    }
    add(st.l + st.w * 0.16, st.t + st.h * (desktop ? 0.9 : 1.0));
    add(-60, st.b + (desktop ? 30 : 10));
    add(OL, st.b + 150);
  }

  // philosophy: a clean signal across the page
  const sw = pageRect($('[data-stage="wave"]'));
  {
    add(OL - 40, sw.cy - 220);
    add(-60, sw.cy + sw.h * 0.06);
    const K = desktop ? 14 : 8, cycles = desktop ? 2.25 : 1.25, amp = sw.h * (desktop ? 0.26 : 0.3);
    for (let k = 0; k <= K; k++) {
      const u = k / K;
      add(lerp(W * 0.02, W * 0.98, u), sw.cy + amp * Math.sin(u * Math.PI * 2 * cycles) * Math.sin(Math.PI * clamp(u * 1.15, 0, 1)) ** 0.6);
    }
    add(W + 60, sw.cy - sw.h * 0.04);
    add(OR, sw.cy + 90);
  }

  // timing lane: dead straight
  const ln = pageRect($('#lane'));
  {
    add(OR + 40, ln.cy - 240);
    add(W + 90, ln.cy);
    for (let k = 8; k >= 0; k--) add((W * k) / 8, ln.cy);
    add(-90, ln.cy);
    add(OL, ln.cy + 90);
  }

  // membership: one loop above each tier
  const sl = pageRect($('[data-stage="loops"]'));
  {
    const tiers = $$('.tier').map(pageRect);
    const r = Math.min(sl.h * 0.3, desktop ? 60 : 34);
    const yb = sl.t + sl.h * 0.7;
    add(OL - 40, yb - 240);
    add(-60, yb + r * 0.2);
    const cols = desktop ? tiers : [{ cx: W * 0.5 }];
    let drop = 0;
    for (const t of cols) {
      const cx = t.cx, cy = yb - r + drop;
      const y0 = yb + drop;
      add(cx - 2.6 * r, y0 - 0.06 * r);
      add(cx - 1.3 * r, y0 + 0.02 * r);
      add(cx - 0.2 * r, y0 + 0.1 * r);
      add(cx + 0.74 * r, y0 - 0.34 * r);
      add(cx + 1.0 * r, cy);
      add(cx + 0.7 * r, cy - 0.72 * r);
      add(cx, cy - r);
      add(cx - 0.7 * r, cy - 0.72 * r);
      add(cx - 1.0 * r, cy);
      add(cx - 0.72 * r, cy + 0.7 * r);
      add(cx - 0.02 * r, y0 + 0.28 * r);
      add(cx + 1.1 * r, y0 + 0.44 * r);
      add(cx + 2.6 * r, y0 + 0.3 * r);
      drop += r * 0.0;
    }
    add(W + 60, yb + r * 0.1);
    add(OR, yb + 100);
  }

  // closing: the handle
  const sh = pageRect($('[data-stage="handle"]'));
  let splice;
  {
    const L = desktop ? Math.min(sh.w * 0.5, 430) : Math.min(sh.w * 0.62, 250);
    const Wd = L * 0.46;
    const sx = desktop ? sh.l + sh.w * 0.66 : sh.l + sh.w * 0.74, sy = sh.t + sh.h * (desktop ? 0.42 : 0.5);
    splice = [sx, sy];
    add(OR + 40, sy - 260);
    add(W + 70, sy - R * 3.5);
    add(sx + (W - sx) * 0.5, sy - R * 1.6);
    add(sx + 44, sy - R);
    add(sx, sy - R);
    add(sx - L * 0.2, sy - Wd * 0.3);
    add(sx - L * 0.55, sy - Wd * 0.5);
    add(sx - L * 0.88, sy - Wd * 0.34);
    add(sx - L, sy);
    add(sx - L * 0.88, sy + Wd * 0.34);
    add(sx - L * 0.55, sy + Wd * 0.5);
    add(sx - L * 0.2, sy + Wd * 0.3);
    add(sx, sy + R);
    add(sx + 20, sy + R);
  }

  const xy = resample(pts, sp);
  const n = xy.length / 2;
  const lift = liftCrossings(xy, sp, R);
  const nodes = new Float32Array(n * 3);
  let heroEnd = n - 1, laneI0 = -1, laneI1 = -1, spliceI = 1, sd = 1e9, heroSeen = false;
  for (let i = 0; i < n; i++) {
    const x = xy[i * 2], y = xy[i * 2 + 1];
    nodes[i * 3] = x; nodes[i * 3 + 1] = y; nodes[i * 3 + 2] = lift[i];
    if (!heroSeen && y > hero.t + 100 && x < -40) { heroEnd = i; heroSeen = true; }
    if (Math.abs(y - ln.cy) < 0.6 && x > -80 && x < W + 80) { if (laneI0 < 0) laneI0 = i; laneI1 = i; }
    if (i < n - 40) { const d = Math.hypot(x - splice[0], y - (splice[1] - R)); if (d < sd) { sd = d; spliceI = i; } }
  }
  layout = { W, desktop, R, sp, sc, n, nodes, heroEnd, hero, ln, gateX: pageRect($('#gate')).l, ax, ay, docH: root.scrollHeight };
  return { nodes, sp, R, meta: { lane: laneI0 >= 0 ? { i0: laneI0, i1: laneI1 } : null, splice: spliceI, tagHang: desktop ? -1.36 : -1.5 } };
}

// ---------- timing trainer ----------
const game = { x: -200, v: 0, wait: 0.6, marked: false, crossed: false, best: null, tries: 0, last: 0 };
const scoreNum = $('#scoreNum'), verdict = $('#scoreVerdict'), gateEl = $('#gate'), marks = $('#laneMarks');
function launchPulse() {
  const W = layout.W;
  game.v = W * (0.3 + Math.random() * 0.26);
  game.x = -160;
  game.marked = false; game.crossed = false;
}
function tickGame(dt) {
  if (!layout) return null;
  const { W, gateX, sc } = layout;
  if (freezeT != null) {
    const v = W * 0.42, span = W + 420;
    return { x: -160 + ((freezeT * v) % span), amp: 36 * sc, w: 40 * sc };
  }
  if (game.wait > 0) { game.wait -= dt; if (game.wait <= 0) launchPulse(); return null; }
  const prev = game.x;
  game.x += game.v * dt;
  if (!game.crossed && prev < gateX && game.x >= gateX) {
    game.crossed = true;
    gateEl.classList.remove('hit'); void gateEl.offsetWidth; gateEl.classList.add('hit');
  }
  if (game.x > W + 200) { game.wait = 0.45 + Math.random() * 0.9; return null; }
  return { x: game.x, amp: 36 * sc, w: 40 * sc };
}
function mark() {
  if (!layout) return;
  if (game.wait > 0 || game.marked) {
    if (!game.marked) verdict.textContent = 'Nothing to mark yet. Wait for the pulse.';
    return;
  }
  game.marked = true; game.tries++;
  const ms = Math.round(((game.x - layout.gateX) / game.v) * 1000);
  const abs = Math.abs(ms);
  scoreNum.firstChild.textContent = (ms > 0 ? '+' : ms < 0 ? '−' : '') + abs;
  scoreNum.firstChild.classList.remove('ghost');
  $('#scoreNext').hidden = false;
  scoreNum.classList.toggle('good', abs <= 40);
  verdict.textContent =
    abs <= 40 ? 'That is the moment. Do it again.' :
    ms < 0 ? (abs > 250 ? 'Early. You marked what you expected, not what happened.' : 'A touch early. Wait for it to arrive.') :
    (abs > 250 ? 'Late. The moment has passed and the dog has moved on.' : 'A touch late. Closer than most.');
  if (game.best == null || abs < game.best) game.best = abs;
  $('#scoreBest').textContent = `${game.best} ms`;
  $('#scoreTries').textContent = game.tries;
  const m = document.createElement('i');
  m.style.left = `${game.x}px`;
  m.dataset.ms = `${ms > 0 ? '+' : ms < 0 ? '−' : ''}${abs} ms`;
  marks.appendChild(m);
  setTimeout(() => m.remove(), 4600);
}
$('#markBtn').addEventListener('click', mark);
$('#lane').addEventListener('pointerdown', () => mark());
$('#lane').addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); mark(); } });

// ---------- wiring ----------
const tilt = { x: 0, y: 0 };
let lastScroll = scrollY, lastT = performance.now(), idleAt = performance.now(), built = false;

function rebuild(first) {
  if (!engine) return;
  const vh = window.innerHeight;
  engine.resize(root.clientWidth, vh);
  const p = buildPath();
  engine.setPath(p.nodes, p.sp, p.R, p.meta);
  if (first && !reduced && freezeT == null && scrollY < 80) engine.playSlide(layout.heroEnd + 30, 2.6);
  if (freezeT != null) {
    if (freezeT < 6 && scrollY < 80) engine.playSlide(layout.heroEnd + 30, 2.6);
    const top = scrollY - vh, bottom = scrollY + vh * 2;
    engine.lanePulse = tickGame(0);
    while (engine.time < freezeT) { engine.time += 1 / 120; engine.step(top, bottom); }
    engine.frozen = true;
  }
  engine.forceRender = true;
  built = true;
}

async function start() {
  try {
    await Promise.race([
      Promise.all([document.fonts.load('italic 420 80px Fraunces'), document.fonts.load('600 20px "Instrument Sans"'), document.fonts.ready]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch {}
  if (qs.has('s')) {
    root.style.scrollBehavior = 'auto';
    scrollTo(0, clamp(parseFloat(qs.get('s')) || 0, 0, 1) * (root.scrollHeight - innerHeight));
    lastScroll = scrollY;
  }
  if (engine) {
    engine.hardwareLocal = engine.buildHardware(makeTagTextures(1024));
    engine.spliceMesh = engine.buildSplice();
    rebuild(true);
  }
  root.classList.add('ready');
  requestAnimationFrame(loop);
}

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (!engine || !built) return;
  const sy = scrollY;
  if (sy !== lastScroll) { engine.scrollBy(sy - lastScroll); lastScroll = sy; }
  const laneSeen = layout.ln.b > sy - 100 && layout.ln.t < sy + innerHeight + 100;
  engine.lanePulse = laneSeen && !reduced ? tickGame(dt) : null;
  if (!reduced && freezeT == null && now - idleAt > 6500 && sy < layout.hero.h * 0.7 && engine.grab < 0) {
    engine.flick(8, layout.heroEnd - 10, 300, 15 * layout.sc, 10);
    idleAt = now + Math.random() * 2500;
  }
  engine.frame(sy, layout.docH, dt, tilt);
  frames++;
}
let frames = 0;
window.__cc.fps = () => new Promise((res) => { const f0 = frames, t0 = performance.now(); setTimeout(() => res(((frames - f0) * 1000) / (performance.now() - t0)), 2000); });
window.__cc.engine = engine;
window.__cc.state = () => ({ layout: layout && { W: layout.W, n: layout.n, R: layout.R, heroEnd: layout.heroEnd, docH: layout.docH }, dpr: engine && engine.dpr, ms: engine && engine.frameMs });

if (engine) {
  const interactive = (t) => t.closest && t.closest('a, button, input, textarea, select, dialog, .lane');
  window.addEventListener('pointermove', (e) => {
    tilt.x = (e.clientX / innerWidth) * 2 - 1; tilt.y = (e.clientY / innerHeight) * 2 - 1;
    if (e.pointerType === 'touch') return;
    engine.pointerMove(e.pageX, e.pageY);
    idleAt = performance.now();
    if (engine.grab < 0) root.classList.toggle('near-line', !interactive(e.target) && engine.nearest(e.pageX, e.pageY, layout.R + 34) >= 0);
  }, { passive: true });
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.button !== 0 || interactive(e.target)) return;
    if (engine.pointerDown(e.pageX, e.pageY)) { e.preventDefault(); root.classList.add('grabbing'); getSelection()?.removeAllRanges(); }
  });
  window.addEventListener('mousedown', (e) => { if (engine.grab >= 0) e.preventDefault(); });
  const release = () => { engine.pointerUp(); root.classList.remove('grabbing'); };
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') { if (!interactive(e.target)) engine.tap(e.pageX, e.pageY); return; }
    release();
  });
  window.addEventListener('pointercancel', release);
  window.addEventListener('blur', () => { release(); engine.pointerLeave(); });
  document.addEventListener('pointerleave', () => engine.pointerLeave());

  let rz = 0, lastW = root.clientWidth, lastH = root.scrollHeight, lastVH = innerHeight;
  const onResize = () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      const w = root.clientWidth, h = root.scrollHeight, vh = innerHeight;
      if (w === lastW && Math.abs(h - lastH) < 2 && Math.abs(vh - lastVH) < 120) return;
      lastW = w; lastH = h; lastVH = vh;
      rebuild(false);
    }, 140);
  };
  window.addEventListener('resize', onResize);
  new ResizeObserver(onResize).observe(document.body);
}

start();
