// The clock. It must run on Firefox 68 (Android 4.1): no ?. or ??, no container queries, no aspect-ratio.
'use strict';
const W = 48, H = 27, Z = 20;                       // grid, and canvas pixels per cell (960 x 540)
const HOLD = { clock: 20, weather: 10, light: 10, event: 10, limits: 10 };   // seconds per slide
const LEVEL = { alert: 4, clear: 3, light: 2, event: 1 };                     // notification priority
const SHOW = { alert: 30, clear: 15, light: 15, event: 15 };                  // seconds per notification
const NIGHT = [23, 7];                              // from, to: dimmed, only the clock and alerts
const STALE = 120;                                  // seconds without alert data before "no connection"
const LOST = 900;                                   // seconds without an answer before old weather and events are hidden
const WAIT = 20;                                    // seconds before a request without an answer is dropped
const OLD = 3600;                                   // seconds until Claude limits turn grey
const C = { white: '#fff6e8', dim: '#a9a3b5', blue: '#5fa8ff', ice: '#9fe0ff', lamp: '#c39bff', low: '#ff7a45', claude: '#d97757', gray: '#8d8896', blk: '#120b05',
  yel: '#ffc800', red: '#f01818', alarm: '#c4000c', grn: '#0f7a38', violet: '#5b2fa8', navy: '#123f94', sun: '#ffd98a' };
const DAY = ['НД', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'], MON = ['СІЧ', 'ЛЮТ', 'БЕР', 'КВІ', 'ТРА', 'ЧЕР', 'ЛИП', 'СЕР', 'ВЕР', 'ЖОВ', 'ЛИС', 'ГРУ'];

const cv = document.getElementById('led'), g = cv.getContext('2d');
let data = {}, shift = 0, offset = -new Date().getTimezoneOffset(), got = 0;
let queue = [], cur = 'clock', left = HOLD.clock, st = 0, T = 0, fb = [], ground = null, solo = null, last = '';

// ---- Time: server clock and Kyiv offset, so a phone with a wrong clock or old time zones still shows the right time
const stamp = () => Date.now() + shift;
const local = ms => new Date(ms + offset * 60e3);
const two = n => String(n).padStart(2, '0'), hm = d => two(d.getUTCHours()) + ':' + two(d.getUTCMinutes());
const isNight = () => { const h = local(stamp()).getUTCHours(); return h >= NIGHT[0] || h < NIGHT[1]; };
const level = () => data.alert ? data.alert.level : 'none';            // none | yellow | red
const offline = () => !!data.alert && (performance.now() - got) / 1e3 > STALE;
const framed = () => level() !== 'none' || offline();
const stale = () => performance.now() - got > (got ? LOST : 30) * 1e3;    // no answer for long: shown on the clock slide

// ---- Drawing
const px = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) fb[y * W + x] = c; };
const up = s => s.toUpperCase().replace(/[’ʼ`]/g, "'").replace(/[–—]/g, '-');
const tw = (s, k) => [...s].reduce((a, c) => a + (GW[c] ? (GW[c] + 1) * k : 0), -k);
function txt(s, x, y, c, k) {                        // y is the first body row; a mark goes above it, a tail below the body
  for (const ch of s) {
    const w = GW[ch], m = F[ch]; if (!w) continue;
    if (m) for (let r = 0; r < 9 * k; r++) for (let b = 0; b < w * k; b++) if (m[r / k | 0] >> (w - 1 - (b / k | 0)) & 1 && x + b > 1 && x + b < 46) px(x + b, y + r - k, c);
    x += (w + 1) * k;
  }
}
const mid = (s, y, c, k) => txt(s, Math.round((W - tw(s, k)) / 2), y, c, k);
const high = (s, c) => mid(s, 2, c, 2);
const lowY = () => framed() ? 17 : 18;               // bottom line, one row higher when a frame is on, so that tails stay clear of it
function low(s, c) {                                 // bottom line; long text scrolls
  s = up(s); const w = tw(s, 1), y = lowY(); if (w <= 44) return mid(s, y, c, 1);
  const L = w + 14, o = Math.floor(Math.max(0, st - 1.2) * 14) % L; txt(s, 2 - o, y, c, 1); txt(s, 2 - o + L, y, c, 1);
}
const pic = (rows, x, y, c) => rows.forEach((r, j) => [...r].forEach((b, i) => { if (b === '#') px(x + i, y + j, c); }));
const CLOUD = ['....####....', '..########..', '.##########.', '############', '############', '.##########.'];
const SUN = ['.....##.....', '.#........#.', '....####....', '...######...', '...######...', '#..######..#', '#..######..#', '...######...', '...######...', '....####....', '.#........#.', '.....##.....'];
const MOON = ['...####.', '..###...', '.###....', '.###....', '.###....', '.####...', '..######', '...####.'];
const CLAUDE = ['..########..', '..#.####.#..', '..#.####.#..', '############', '..########..', '..#.#..#.#..'];
function icon(k) {
  if (k === 'clear') return pic(SUN, 3, 3, C.sun);
  if (k === 'moon') return pic(MOON, 5, 4, C.dim);
  if (k === 'fog') { for (const y of [4, 7, 10, 13]) for (let x = 0; x < 12; x++) if ((x + y) % 7) px(3 + x, y, C.dim); return; }
  pic(CLOUD, 3, 3, C.dim);
  const f = k === 'snow' ? 3 : 8;
  if (k !== 'cloud') for (let i = 0; i < 4; i++) { const y = 10 + (Math.floor(T * f) + i * 2) % 6; px(4 + i * 3, y, C.ice); if (k !== 'snow' && y > 10) px(4 + i * 3, y - 1, C.ice); }
}
const lightText = () => data.light.change === 'off' ? 'ВИМКНУТЬ' : 'УВІМКНУТЬ';

const SLIDE = {
  clock() { const d = local(stamp()); high(hm(d), C.white); if (offline() || stale()) low("НЕМАЄ ЗВ'ЯЗКУ", C.gray); else low(DAY[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()], C.dim); },
  weather() { const w = data.weather, t = w.temp + '°', n = tw(t, 2); if (n <= 28) icon(w.icon); txt(t, 45 - n, 2, C.white, 2); low(w.text, C.ice); },
  light() { high(hm(local(data.light.at)), C.lamp); low(lightText(), C.white); },
  event() { high(hm(local(data.event.start)), C.blue); low(data.event.title || 'Без назви', C.white); },
  limits() {
    const l = data.limits, a = l.five, b = l.week, old = stamp() - l.checkedAt > OLD * 1e3;
    const c = v => old || v === null ? C.gray : v <= 20 ? C.low : C.white, pc = v => v === null ? '--' : v + '%';
    if (a === 0 && st % 6 >= 3 && l.reset) high(hm(local(l.reset)), c(a));
    else { const t = a === 100 ? '100' : pc(a); txt('5Г', 3, 9, C.dim, 1); txt(t, 45 - tw(t, 2), 2, c(a), 2); pic(CLAUDE, 2, 2, C.claude); }
    txt('7Д', 3, lowY(), C.dim, 1); txt(pc(b), 45 - tw(pc(b), 1), lowY(), c(b), 1);
  }
};
const NOTE = {
  alert() { const y = level() === 'yellow'; ground = y ? C.yel : C.alarm; solo = ['ТРИВОГА', y ? C.blk : C.white]; },
  clear() { ground = C.grn; solo = ['ВІДБІЙ', C.white]; },
  light() { ground = C.violet; high(hm(local(data.light.at)), C.white); low(lightText(), C.white); },
  event(n) { ground = C.navy; const m = String(Math.max(0, Math.round((data.event.start - stamp()) / 60e3))); const x = Math.round((W - tw(m, 2) - 5 - tw('ХВ', 2)) / 2); m.length < 3 ? (txt(m, x, 2, C.white, 2), txt('ХВ', x + tw(m, 2) + 5, 2, C.white, 2)) : high(hm(local(data.event.start)), C.white); low(data.event.title || 'Без назви', C.white); }
};
function frame() {
  const n = queue[0] && queue[0].k; if (n === 'alert' || n === 'clear') return;
  const off = offline(), l = level(), c = off ? C.gray : l === 'yellow' ? C.yel : l === 'red' ? C.red : null; if (!c) return;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const e = Math.min(x, y, W - 1 - x, H - 1 - y);
    if (e === 0) px(x, y, !off || (x + y) % 4 < 2 ? c : null); else if (e === 1) px(x, y, null);
  }
}
function word(s, c) {                                // a word alone: the same letters, pixels 1.3 times larger
  const u = Z * 1.3, d = u / 10, y = Math.round((cv.height - 7 * u) / 2); let x = Math.round((cv.width - tw(s, 1) * u) / 2); g.fillStyle = c;
  for (const ch of s) { const w = GW[ch]; F[ch].forEach((m, r) => { for (let b = 0; b < w; b++) if (m >> (w - 1 - b) & 1) g.fillRect(x + b * u + d / 2, y + (r - 1) * u + d / 2, u - d, u - d); }); x += (w + 1) * u; }
}
function draw() {
  fb = Array(W * H).fill(null); ground = solo = null;
  if (queue[0]) NOTE[queue[0].k](); else SLIDE[cur]();
  frame();
  const dark = isNight() && !(queue[0] && LEVEL[queue[0].k] >= 3), ring = framed();
  const key = fb.join() + ground + solo + dark + ring; if (key === last) return; last = key;
  g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); if (dark) g.globalAlpha = .35;
  if (ground) { const e = ring && !solo ? 2 * Z : 0; g.fillStyle = ground; g.fillRect(e, e, cv.width - 2 * e, cv.height - 2 * e); }
  if (solo) word(solo[0], solo[1]);
  fb.forEach((c, i) => { if (c) { g.fillStyle = c; g.fillRect(i % W * Z + 1, (i / W | 0) * Z + 1, Z - 2, Z - 2); } });
}

// ---- What is shown
const lightSoon = () => !!data.light && data.light.at > stamp() && data.light.at - stamp() <= 3600e3;
const eventNext = () => !!data.event && data.event.start > stamp();
function slides() {
  const s = ['clock']; if (offline() || isNight()) return s;
  const ok = !stale();
  if (ok && data.weather) s.push('weather'); if (ok && lightSoon()) s.push('light'); if (ok && eventNext()) s.push('event'); if (data.limits) s.push('limits');
  return s;
}
const drop = k => { queue = queue.filter(n => n.k !== k); };
function notify(k) {
  if (LEVEL[k] < 3 && (isNight() || offline())) return;
  drop(k); if (queue[0] && LEVEL[queue[0].k] < LEVEL[k]) queue[0].t = SHOW[queue[0].k];
  queue.push({ k, t: SHOW[k] }); queue.sort((a, b) => LEVEL[b.k] - LEVEL[a.k]); st = 0;
}
const go = k => { cur = k; left = HOLD[k]; st = 0; };
function next(d) { const s = slides(); go(s[(s.indexOf(cur) + d + s.length) % s.length]); }

const told = {};                                     // reminders already shown
function once(id, k) { if (!told[id]) { told[id] = 1; notify(k); } }
function due() {
  if (lightSoon()) once('light' + data.light.change + data.light.at, 'light'); else drop('light');
  if (!eventNext()) return drop('event');
  (data.event.reminders || []).forEach(t => { if (stamp() >= t && stamp() - t < 5 * 60e3) once('event' + data.event.start + t, 'event'); });
}
function take(d) {
  const before = level(); shift = d.now - Date.now(); offset = d.offset; data = d; got = performance.now();
  const after = level();
  if (after !== before) { if (after === 'none') { drop('alert'); notify('clear'); } else { drop('clear'); notify('alert'); } }
}
// tick() starts every request, so one that never answers (weak Wi-Fi) is dropped and cannot stop the next ones
let ask = 0, sent = 0, fails = 0, stop = null;       // when to ask next, when the open request started
function answered(ok) {
  stop = null; fails = ok ? 0 : fails + 1;
  ask = performance.now() + (ok ? data.alert ? 30 : 300 : Math.min(60, 15 * Math.pow(2, fails - 1))) * 1e3;
}
function load() {
  const c = stop = new AbortController(), mine = f => x => { if (stop === c) f(x); }; sent = performance.now();
  fetch('/api/state', { cache: 'no-store', signal: c.signal }).then(r => { if (!r.ok) throw r.status; return r.json(); })
    .then(mine(d => { take(d); answered(true); })).catch(mine(() => answered(false)));
}
function refresh() {
  const n = performance.now();
  if (stop && n - sent > WAIT * 1e3) { const c = stop; answered(false); c.abort(); }
  if (!stop && n >= ask) load();
}
const soon = () => { if (performance.now() - got > 60e3) ask = 0; };   // the page is shown again or the network is back

let was = performance.now();
function tick() {
  const n = performance.now(), dt = Math.min(1, (n - was) / 1e3); was = n; T += dt; st += dt; refresh(); due();
  if (queue[0]) { queue[0].t -= dt; if (queue[0].t <= 0) { queue.shift(); st = 0; } } else if ((left -= dt) <= 0) next(1);
  if (slides().indexOf(cur) < 0) go('clock');
  draw();
}

// ---- Touch: tap closes a notification (or opens full screen), swipe changes the slide.
// Firefox for Android has pointer events only since version 79, so this uses touch, mouse and click.
let p0 = null, lock = null;
function wake() { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(l => { lock = l; }, () => {}); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { wake(); soon(); } });
window.addEventListener('online', soon);
function swiped(p) {                                 // true if the finger or mouse moved far enough
  if (!p0) return false; const x = p.clientX - p0[0], y = p.clientY - p0[1], m = Math.abs(x) > Math.abs(y) ? x : y; p0 = null;
  if (Math.abs(m) <= 40) return false;
  if (!queue[0]) next(m < 0 ? 1 : -1); return true;
}
function fullScreen() {
  const el = document.documentElement, ask = el.requestFullscreen || el.mozRequestFullScreen;
  if (!ask || document.fullscreenElement || document.mozFullScreenElement) return;
  const turn = () => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); };
  const f = ask.call(el); if (f) f.then(turn, () => {});
}
document.addEventListener('touchstart', e => { p0 = [e.touches[0].clientX, e.touches[0].clientY]; });
document.addEventListener('touchmove', e => { e.preventDefault(); }, { passive: false });
document.addEventListener('touchend', e => { if (swiped(e.changedTouches[0])) e.preventDefault(); }, { passive: false });
document.addEventListener('mousedown', e => { p0 = [e.clientX, e.clientY]; });
document.addEventListener('click', e => {
  if (swiped(e)) return;
  if (queue[0]) { queue.shift(); st = 0; return; }
  wake(); fullScreen();
});
wake(); setInterval(tick, 66); tick();
