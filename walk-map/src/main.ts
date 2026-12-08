import * as maplibregl from 'maplibre-gl';
import { Map as MLMap, GeoJSONSource, LngLat } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
maplibregl.setWorkerUrl(workerUrl);
import '@fontsource/noto-sans-tc/400.css';
import '@fontsource/noto-sans-tc/500.css';
import '@fontsource/noto-sans-tc/700.css';
import '@fontsource/noto-sans-tc/900.css';
import '@fontsource/sora/400.css';
import '@fontsource/sora/600.css';
import '@fontsource/sora/700.css';
import './style.css';
import { nightStyle } from './mapstyle';
import {
  STATIONS, COORDS, TOTAL_M, PHASES, PHOTOS, ALL_PHOTOS, ARRIVE, T_TOTAL, T_END, T_START,
  walkD, pointAt, gradientExpr, cameraAt, cardPhase, colorAtF, type Cam,
} from './story';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const qs = new URLSearchParams(location.search);
const RECORD = qs.has('record');
const STILL = qs.get('still');            // 'overview' | 'station'
const STILL_I = Number(qs.get('i') || 1) - 1;
const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
let reduced = reduceMQ.matches && !RECORD && !STILL;
const BASE = import.meta.env.BASE_URL;
const photoUrl = (id: number, size: 'large' | 'thumb') => `${BASE}photos/${size}/${id}.jpg`;
const pad2 = (n: number) => String(n).padStart(2, '0');
const app = $('app');
if (RECORD) app.classList.add('mode-record');
if (STILL) app.classList.add('mode-still', `still-${STILL}`);
if (qs.get('markers') === '0') app.classList.add('no-markers');

$('stat-km').textContent = (TOTAL_M / 1000).toFixed(2);

// ---------------------------------------------------------------- map
const map = new MLMap({
  container: 'map',
  style: nightStyle(),
  center: STATIONS[0].lngLat, zoom: 15, pitch: 0, bearing: 0,
  maxPitch: 70,
  attributionControl: false,
  fadeDuration: RECORD || STILL ? 0 : 300,
  localIdeographFontFamily: "'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', sans-serif",
  interactive: !STILL && !RECORD,
  dragRotate: true, touchPitch: true,
});
map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: '路線：OSRM 步行路由' }), 'bottom-right');
(window as any).__map = map;

const routeLine = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: COORDS } } as any;
const walkerFC = (p: [number, number]) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: p } }) as any;

function addRouteLayers() {
  map.addSource('route', { type: 'geojson', data: routeLine, lineMetrics: true });
  map.addSource('walker', { type: 'geojson', data: walkerFC(STATIONS[0].lngLat) });
  const w = (a: number, b: number) => ['interpolate', ['exponential', 1.5], ['zoom'], 13, a, 17, b] as any;
  const L = { 'line-cap': 'round', 'line-join': 'round' } as any;
  map.addLayer({ id: 'route-ghost', type: 'line', source: 'route', layout: L, paint: { 'line-color': '#8ea0ff', 'line-opacity': 0.22, 'line-width': w(1, 2.4), 'line-dasharray': [1.2, 1.6] } });
  map.addLayer({ id: 'route-halo', type: 'line', source: 'route', layout: L, paint: { 'line-gradient': gradientExpr(0), 'line-width': w(14, 34), 'line-blur': w(10, 24), 'line-opacity': 0.32 } });
  map.addLayer({ id: 'route-glow', type: 'line', source: 'route', layout: L, paint: { 'line-gradient': gradientExpr(0), 'line-width': w(5, 11), 'line-blur': w(3, 6), 'line-opacity': 0.85 } });
  map.addLayer({ id: 'route-core', type: 'line', source: 'route', layout: L, paint: { 'line-gradient': gradientExpr(0, 0.45), 'line-width': w(1.6, 3.4) } });
  map.addLayer({ id: 'walker-halo', type: 'circle', source: 'walker', paint: { 'circle-radius': 22, 'circle-color': '#6cc3ff', 'circle-opacity': 0.28, 'circle-blur': 1, 'circle-pitch-alignment': 'map' } });
  map.addLayer({ id: 'walker-dot', type: 'circle', source: 'walker', paint: { 'circle-radius': 6, 'circle-color': '#ffffff', 'circle-stroke-width': 3, 'circle-stroke-color': '#6cc3ff' } });
}

let lastP = -1;
function setProgress(p: number) {
  if (Math.abs(p - lastP) < 1e-5) return; lastP = p;
  map.setPaintProperty('route-halo', 'line-gradient', gradientExpr(p));
  map.setPaintProperty('route-glow', 'line-gradient', gradientExpr(p));
  map.setPaintProperty('route-core', 'line-gradient', gradientExpr(p, 0.45));
}
function setWalker(d: number | null, t = 0) {
  const vis = d !== null;
  map.setLayoutProperty('walker-halo', 'visibility', vis ? 'visible' : 'none');
  map.setLayoutProperty('walker-dot', 'visibility', vis ? 'visible' : 'none');
  if (d === null) return;
  const c = colorAtF(d / TOTAL_M); const col = `rgb(${c.join(',')})`;
  (map.getSource('walker') as GeoJSONSource).setData(walkerFC(pointAt(d)));
  map.setPaintProperty('walker-halo', 'circle-color', col);
  map.setPaintProperty('walker-halo', 'circle-radius', 18 + 7 * Math.sin(t * 6.2) ** 2);
  map.setPaintProperty('walker-dot', 'circle-stroke-color', col);
}

// ---------------------------------------------------------------- camera helpers
const isMobile = () => innerWidth < 760;
function chromePadding() {
  if (STILL) { const p = (qs.get('pad') || '40,40,40,40').split(',').map(Number); return { top: p[0], right: p[1], bottom: p[2], left: p[3] }; }
  if (isMobile()) return { top: 190, right: 28, bottom: 120, left: 28 };
  return { top: 80, right: 110, bottom: 150, left: Math.min(520, innerWidth * 0.34) };
}
/** fit the whole route on screen for a given pitch/bearing, measuring in screen space */
function fitRoute(pitch: number, bearing: number, padding = chromePadding()): Cam {
  const save = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
  const c0 = map.cameraForBounds(routeBounds(), { padding: 0, bearing })!;
  const cc = LngLat.convert(c0.center!);
  let cam: Cam = { center: [cc.lng, cc.lat], zoom: c0.zoom!, pitch, bearing };
  const W = map.getContainer().clientWidth, H = map.getContainer().clientHeight;
  const box = { x0: padding.left, y0: padding.top, x1: W - padding.right, y1: H - padding.bottom };
  for (let k = 0; k < 6; k++) {
    map.jumpTo(cam);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < COORDS.length; i += 2) { const p = map.project(COORDS[i]); x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    const s = Math.min((box.x1 - box.x0) / (x1 - x0), (box.y1 - box.y0) / (y1 - y0));
    const want = map.unproject([(x0 + x1) / 2 - ((box.x0 + box.x1) / 2 - W / 2), (y0 + y1) / 2 - ((box.y0 + box.y1) / 2 - H / 2)]);
    cam = { ...cam, center: [want.lng, want.lat], zoom: cam.zoom + Math.log2(s) * 0.92 };
  }
  map.jumpTo(save);
  return cam;
}
function routeBounds() {
  const b = new maplibregl.LngLatBounds(COORDS[0], COORDS[0]); for (const c of COORDS) b.extend(c); return b;
}
const OV_BEARING = () => (isMobile() ? -8 : -24);
let overview: Cam;
let followZoom = 16.3;
function computeCams() {
  const w = Math.max(360, Math.min(3840, innerWidth));
  followZoom = 16.35 + 0.75 * Math.log2(w / 1920);
  overview = fitRoute(STILL ? Number(qs.get('pitch') ?? 0) : 40, STILL ? Number(qs.get('bearing') ?? 0) : OV_BEARING());
}

// ---------------------------------------------------------------- markers & cards overlay
const markersEl = $('markers'), cardsEl = $('cards'), leaders = document.getElementById('leaders') as unknown as SVGSVGElement;
const markerEls = STATIONS.map((s, i) => {
  const b = document.createElement('button');
  b.className = 'mk'; b.type = 'button'; b.setAttribute('role', 'listitem');
  b.style.setProperty('--c', s.color);
  b.setAttribute('aria-label', `第 ${s.n} 站：${s.name}`);
  b.innerHTML = `<span class="ring"></span><span class="ring r2"></span><span class="num">${s.n}</span><span class="tip">${s.short}</span>`;
  b.addEventListener('click', () => openStation(i));
  markersEl.appendChild(b); return b;
});
const cardEls = STATIONS.map(s => {
  const f = document.createElement('figure'); f.className = 'card'; f.style.setProperty('--c', s.color);
  f.innerHTML = `<img src="${photoUrl(s.photos[0], 'thumb')}" alt="" decoding="sync"/><figcaption><b>${pad2(s.n)}</b><span>${s.short}</span></figcaption>`;
  cardsEl.appendChild(f); return f;
});

type MState = { vis: boolean; burst: number; cls: string };
const mstate: MState[] = STATIONS.map(() => ({ vis: true, burst: 1, cls: '' }));
const cardState: (number | null)[] = STATIONS.map(() => null);
let activeIdx = -1;

function declutter(pts: { x: number; y: number; on: boolean }[], minD: number) {
  const pos = pts.map(p => ({ x: p.x, y: p.y }));
  for (let it = 0; it < 24; it++) {
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
      if (!pts[i].on || !pts[j].on) continue;
      let dx = pos[j].x - pos[i].x, dy = pos[j].y - pos[i].y, d = Math.hypot(dx, dy);
      if (d >= minD) continue;
      if (d < 0.01) { const a = (j * 2.399); dx = Math.cos(a); dy = Math.sin(a); d = 1; }
      const push = (minD - d) / 2 / d; pos[i].x -= dx * push; pos[i].y -= dy * push; pos[j].x += dx * push; pos[j].y += dy * push;
    }
    for (let i = 0; i < pos.length; i++) { pos[i].x += (pts[i].x - pos[i].x) * 0.04; pos[i].y += (pts[i].y - pos[i].y) * 0.04; }
  }
  return pos;
}

export function placeOverlay() {
  const W = map.getContainer().clientWidth, H = map.getContainer().clientHeight;
  const snap = (v: number) => (RECORD || STILL ? Math.round(v) : v);
  const anchors = STATIONS.map((s, i) => { const p = map.project(s.lngLat); return { x: snap(p.x), y: snap(p.y), on: mstate[i].vis && p.x > -80 && p.y > -80 && p.x < W + 80 && p.y < H + 80 }; });
  const sz = STILL === 'station' ? 26 : isMobile() ? 28 : 32;
  const pos = declutter(anchors, sz + 4).map(q => ({ x: snap(q.x), y: snap(q.y) }));
  let svg = '';
  const exported: any[] = [];
  STATIONS.forEach((s, i) => {
    const el = markerEls[i], m = mstate[i], a = anchors[i], p = pos[i];
    el.style.transform = `translate(${p.x}px, ${p.y}px)`;
    el.classList.toggle('hidden', !m.vis);
    el.className = el.className.replace(/\b(is-\S+)\b/g, '').trim() + (m.cls ? ' ' + m.cls : '') + (i === activeIdx ? ' is-active' : '');
    el.style.setProperty('--burst', String(m.burst));
    el.classList.toggle('tip-below', p.y < 96);
    el.classList.toggle('tip-l', p.x < 110); el.classList.toggle('tip-r', p.x > W - 110);
    const off = Math.hypot(p.x - a.x, p.y - a.y);
    if (m.vis && a.on && off > 3) svg += `<line x1="${a.x}" y1="${a.y}" x2="${p.x}" y2="${p.y}" stroke="${s.color}" stroke-opacity=".75" stroke-width="1.4"/><circle cx="${a.x}" cy="${a.y}" r="3" fill="${s.color}"/>`;
    exported.push({ n: s.n, x: p.x, y: p.y, ax: a.x, ay: a.y, vis: m.vis && a.on });
    // cards
    const c = cardEls[i], ph = cardState[i];
    if (ph === null) { c.style.opacity = '0'; c.style.visibility = 'hidden'; return; }
    const inn = Math.min(1, ph / 0.16), out = ph > 0.8 ? (ph - 0.8) / 0.2 : 0;
    const e = 1 - Math.pow(1 - inn, 3);
    const side = i % 2 === 0 ? -1 : 1, cw = c.offsetWidth || 220, ch = c.offsetHeight || 260;
    let x = p.x - cw / 2 + side * cw * 0.42, y = p.y - ch - 40 + (1 - e) * 46 - out * 26;
    x = snap(Math.max(16, Math.min(W - cw - 16, x))); y = snap(Math.max(16, Math.min(H - ch - 140, y)));
    c.style.visibility = 'visible';
    c.style.opacity = String(e * (1 - out));
    c.style.transform = `translate(${x}px, ${y}px) rotate(${side * (3 + 2 * (1 - e))}deg) scale(${0.72 + 0.28 * e - out * 0.05})`;
  });
  leaders.innerHTML = svg;
  (window as any).__markers = exported;
}
map.on('render', placeOverlay);

// ---------------------------------------------------------------- timeline
const phasesEl = $('phases'), dotsEl = $('tl-dots'), fillEl = $('tl-fill');
{
  const ranges: [number, number][] = PHASES.map((_, k) => { const idx = STATIONS.filter(s => s.phase === k).map(s => s.n); return [Math.min(...idx), Math.max(...idx)]; });
  phasesEl.innerHTML = ranges.map(([a, b], k) => `<span style="grid-column:${a} / ${b + 1};--c:${STATIONS[a - 1].color}">${PHASES[k]}</span>`).join('');
  const stops = STATIONS.map((s, i) => `${s.color} ${(i / 15) * 100}%`).join(',');
  (document.querySelector('.timeline .bar') as HTMLElement).style.background = `linear-gradient(90deg, ${stops})`;
  fillEl.style.background = `linear-gradient(90deg, ${stops})`;
  dotsEl.innerHTML = STATIONS.map((s, i) => `<li><button type="button" style="--c:${s.color}" data-i="${i}" aria-label="第 ${s.n} 站 ${s.name}"><span>${s.n}</span><em>${s.short}</em></button></li>`).join('');
  dotsEl.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('button'); if (b) openStation(Number(b.dataset.i)); });
}
function setTimeline(walk: number, active: number) {
  let i = 0; while (i < STATIONS.length - 1 && STATIONS[i + 1].d <= walk) i++;
  const frac = i >= STATIONS.length - 1 ? 15 : i + (walk - STATIONS[i].d) / (STATIONS[i + 1].d - STATIONS[i].d);
  fillEl.style.clipPath = `inset(0 ${100 - (frac / 15) * 100}% 0 0)`;
  dotsEl.querySelectorAll('button').forEach((b, k) => { b.classList.toggle('done', STATIONS[k].d <= walk + 0.5); b.classList.toggle('active', k === active); });
}

// ---------------------------------------------------------------- intro
let introOn = false, introT0 = 0, raf = 0;
function renderAt(t: number) {
  const d = walkD(t);
  map.jumpTo(cameraAt(t, overview, followZoom));
  setProgress(d / TOTAL_M);
  setWalker(t < T_TOTAL - 0.05 ? d : null, t);
  let last = -1;
  STATIONS.forEach((_, i) => {
    const on = t >= ARRIVE[i]; if (on) last = i;
    mstate[i].vis = on; mstate[i].burst = on ? Math.min(1, (t - ARRIVE[i]) / 1.1) : 0;
    mstate[i].cls = on && t - ARRIVE[i] < 1.1 ? 'is-pop' : '';
    cardState[i] = cardPhase(t, i);
  });
  setTimeline(d, t >= T_TOTAL ? -1 : last);
  placeOverlay();
}
function startIntro() {
  closeDrawer(true); closeLightbox();
  introOn = true; app.classList.add('intro'); $('btn-skip').hidden = false; $('btn-replay').hidden = true; $('btn-overview').hidden = true;
  introT0 = performance.now();
  const tick = () => {
    const t = (performance.now() - introT0) / 1000;
    if (t >= T_TOTAL) { finishIntro(); return; }
    renderAt(t); raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}
function finishIntro() {
  cancelAnimationFrame(raf);
  introOn = false; app.classList.remove('intro');
  renderAt(T_TOTAL);
  STATIONS.forEach((_, i) => { mstate[i].burst = 1; mstate[i].cls = ''; cardState[i] = null; });
  placeOverlay();
  $('btn-skip').hidden = true; $('btn-replay').hidden = false; $('btn-overview').hidden = false;
  showHint();
}
function showHint() {
  const h = $('hint'); h.textContent = isMobile() ? '點編號或下方時間軸看照片' : '點地圖上的編號或下方時間軸看照片 ・ ← → 翻照片 ・ Esc 關閉';
  h.hidden = false; h.classList.add('show'); setTimeout(() => h.classList.remove('show'), 4200);
}
$('btn-skip').addEventListener('click', finishIntro);
$('btn-replay').addEventListener('click', () => reduced ? finishIntro() : startIntro());
$('btn-overview').addEventListener('click', () => { closeDrawer(); goOverview(); });
function goOverview() { computeCams(); reduced ? map.jumpTo(overview) : map.flyTo({ ...overview, duration: 1600, essential: true }); }
// any manual map gesture skips the intro
['mousedown', 'touchstart', 'wheel'].forEach(ev => $('map').addEventListener(ev, () => { if (introOn) finishIntro(); }, { passive: true }));

// ---------------------------------------------------------------- drawer
let cur = -1, photoIdx = 0;
const drawer = $('drawer');
function openStation(i: number, photo = 0, fly = true) {
  if (introOn) finishIntro();
  i = (i + STATIONS.length) % STATIONS.length;
  const s = STATIONS[i], changed = i !== cur;
  cur = i; photoIdx = photo; activeIdx = i;
  drawer.style.setProperty('--c', s.color);
  $('dr-num').textContent = pad2(s.n);
  $('dr-phase').textContent = `${PHASES[s.phase]} ・ ${s.photos.length} 張`;
  $('dr-name').textContent = s.name;
  $('dr-desc').textContent = s.desc;
  $('dr-prev').toggleAttribute('disabled', i === 0);
  $('dr-next').textContent = i === STATIONS.length - 1 ? '回到起點 ↺' : '下一站 →';
  $('dr-thumbs').innerHTML = s.photos.map((id, k) => `<button type="button" role="listitem" data-k="${k}" aria-label="第 ${k + 1} 張"><img src="${photoUrl(id, 'thumb')}" alt="" loading="lazy" /></button>`).join('');
  showPhoto(photo);
  const wasOpen = app.classList.contains('drawer-open');
  app.classList.add('drawer-open'); drawer.setAttribute('aria-hidden', 'false');
  if (!wasOpen) setTimeout(() => ($('dr-close') as HTMLButtonElement).focus({ preventScroll: true }), 50);
  setTimeline(TOTAL_M, i); placeOverlay();
  if (fly && changed) flyToStation(i);
}
function flyToStation(i: number) {
  const s = STATIONS[i], mob = isMobile();
  const padding = mob ? { top: 60, bottom: Math.round(innerHeight * 0.6), left: 0, right: 0 } : { top: 40, bottom: 120, left: 0, right: drawer.offsetWidth + 20 };
  const cam = { center: s.lngLat, zoom: mob ? 16.6 : 17, pitch: 55, bearing: map.getBearing(), padding };
  reduced ? map.jumpTo(cam) : map.flyTo({ ...cam, duration: 1500, curve: 1.3, essential: true });
}
function showPhoto(k: number) {
  const s = STATIONS[cur]; photoIdx = (k + s.photos.length) % s.photos.length;
  const id = s.photos[photoIdx], img = $('dr-img') as HTMLImageElement;
  img.src = photoUrl(id, 'large'); img.alt = `${s.name} 第 ${photoIdx + 1} 張照片（${id}_0.jpg）`;
  const [w, h] = PHOTOS[id]; img.width = w; img.height = h;
  $('dr-bg').style.backgroundImage = `url(${photoUrl(id, 'thumb')})`;
  $('dr-count').textContent = `${photoIdx + 1} / ${s.photos.length}`;
  const multi = s.photos.length > 1; $('dr-pprev').hidden = !multi; $('dr-pnext').hidden = !multi;
  $('dr-thumbs').querySelectorAll('button').forEach((b, j) => { b.classList.toggle('on', j === photoIdx); if (j === photoIdx) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  ($('dr-thumbs').children[photoIdx] as HTMLElement)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  // preload neighbours
  [s.photos[(photoIdx + 1) % s.photos.length]].forEach(n => { const im = new Image(); im.src = photoUrl(n, 'large'); });
}
/** step through all 46 photos, crossing into neighbouring stations */
function stepPhoto(dir: number) {
  const g = ALL_PHOTOS.findIndex(p => p.id === STATIONS[cur].photos[photoIdx]) + dir;
  const n = ALL_PHOTOS[(g + ALL_PHOTOS.length) % ALL_PHOTOS.length];
  if (n.station !== cur) openStation(n.station, STATIONS[n.station].photos.indexOf(n.id)); else showPhoto(STATIONS[cur].photos.indexOf(n.id));
}
function closeDrawer(silent = false) {
  if (!app.classList.contains('drawer-open')) return;
  app.classList.remove('drawer-open'); drawer.setAttribute('aria-hidden', 'true');
  activeIdx = -1; cur = -1; setTimeline(TOTAL_M, -1); placeOverlay();
  if (!silent) markerEls[0]?.blur();
}
$('dr-close').addEventListener('click', () => closeDrawer());
$('dr-prev').addEventListener('click', () => openStation(cur - 1));
$('dr-next').addEventListener('click', () => openStation(cur + 1));
$('dr-pprev').addEventListener('click', () => showPhoto(photoIdx - 1));
$('dr-pnext').addEventListener('click', () => showPhoto(photoIdx + 1));
$('dr-thumbs').addEventListener('click', e => { const b = (e.target as HTMLElement).closest('button'); if (b) showPhoto(Number(b.dataset.k)); });
$('dr-open').addEventListener('click', () => openLightbox(ALL_PHOTOS.findIndex(p => p.id === STATIONS[cur].photos[photoIdx])));
swipe($('dr-stage'), dir => showPhoto(photoIdx + dir));
// pull the mobile sheet down to close it
{
  let y0: number | null = null;
  const head = drawer.querySelector('.grab') as HTMLElement;
  [head, drawer.querySelector('.dr-head') as HTMLElement].forEach(el => {
    el.addEventListener('pointerdown', e => { if (isMobile()) y0 = e.clientY; });
    el.addEventListener('pointerup', e => { if (y0 !== null && e.clientY - y0 > 50) closeDrawer(); y0 = null; });
  });
}

// ---------------------------------------------------------------- lightbox
let lbIdx = -1, lbReturn: HTMLElement | null = null;
const lb = $('lightbox');
function openLightbox(g: number) {
  lbReturn = document.activeElement as HTMLElement; lb.hidden = false; app.classList.add('lb-open');
  showLb(g); ($('lb-close') as HTMLButtonElement).focus();
}
function showLb(g: number) {
  lbIdx = (g + ALL_PHOTOS.length) % ALL_PHOTOS.length;
  const p = ALL_PHOTOS[lbIdx], s = STATIONS[p.station], img = $('lb-img') as HTMLImageElement;
  img.src = photoUrl(p.id, 'large'); img.alt = `${s.name}（${p.id}_0.jpg）`;
  $('lb-cap').innerHTML = `<b style="color:${s.color}">${pad2(s.n)}</b> ${s.name}<span>${lbIdx + 1} / ${ALL_PHOTOS.length}</span>`;
  for (const n of [lbIdx + 1, lbIdx - 1]) { const q = ALL_PHOTOS[(n + ALL_PHOTOS.length) % ALL_PHOTOS.length]; const im = new Image(); im.src = photoUrl(q.id, 'large'); }
  if (p.station !== cur) openStation(p.station, s.photos.indexOf(p.id)); else showPhoto(s.photos.indexOf(p.id));
}
function closeLightbox() {
  if (lb.hidden) return; lb.hidden = true; app.classList.remove('lb-open'); lbReturn?.focus?.();
}
$('lb-prev').addEventListener('click', () => showLb(lbIdx - 1));
$('lb-next').addEventListener('click', () => showLb(lbIdx + 1));
$('lb-close').addEventListener('click', closeLightbox);
lb.addEventListener('click', e => { if (e.target === lb) closeLightbox(); });
swipe(lb, dir => showLb(lbIdx + dir));

function swipe(el: HTMLElement, cb: (dir: number) => void) {
  let x0: number | null = null, y0 = 0;
  el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', e => {
    if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) cb(dx < 0 ? 1 : -1);
  });
}

// ---------------------------------------------------------------- keyboard
addEventListener('keydown', e => {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.key;
  if (!lb.hidden) {
    if (k === 'ArrowRight') showLb(lbIdx + 1); else if (k === 'ArrowLeft') showLb(lbIdx - 1); else if (k === 'Escape') closeLightbox(); else return;
    e.preventDefault(); return;
  }
  if (introOn && (k === 'Escape' || k === ' ' || k === 'Enter')) { finishIntro(); e.preventDefault(); return; }
  const inDrawer = app.classList.contains('drawer-open');
  if (k === 'Escape' && inDrawer) { closeDrawer(); e.preventDefault(); return; }
  if (k === 'ArrowRight' || k === 'ArrowLeft') {
    const dir = k === 'ArrowRight' ? 1 : -1;
    if (inDrawer) stepPhoto(dir); else openStation(dir > 0 ? 0 : STATIONS.length - 1);
    e.preventDefault();
  } else if ((k === 'PageDown' || k === ']') && inDrawer) { openStation(cur + 1); e.preventDefault(); }
  else if ((k === 'PageUp' || k === '[') && inDrawer) { openStation(cur - 1); e.preventDefault(); }
  else if (k.toLowerCase() === 'r' && !inDrawer) { startIntro(); }
});
reduceMQ.addEventListener('change', e => { reduced = e.matches && !RECORD && !STILL; if (reduced && introOn) finishIntro(); });

// ---------------------------------------------------------------- boot
function idle(): Promise<void> {
  return new Promise(res => {
    let done = false; const fin = () => { if (!done) { done = true; res(); } };
    map.once('idle', fin); map.triggerRepaint(); setTimeout(fin, 15000);
  });
}
const raf2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
function preload(urls: string[]) {
  return Promise.all(urls.map(u => new Promise(r => { const im = new Image(); im.onload = im.onerror = r; im.src = u; })));
}

function setupStill() {
  computeCams();
  map.jumpTo(overview);
  if (STILL === 'overview') {
    setProgress(1); setWalker(null);
    STATIONS.forEach((_, i) => { mstate[i] = { vis: true, burst: 1, cls: '' }; });
  } else {
    const s = STATIONS[STILL_I];
    setProgress(s.f); setWalker(s.d, 0.25);
    map.setPaintProperty('route-ghost', 'line-opacity', 0.6);
    map.setPaintProperty('route-ghost', 'line-width', 2.2);
    STATIONS.forEach((_, i) => { mstate[i] = { vis: i <= STILL_I, burst: 1, cls: i < STILL_I ? 'is-past' : '' }; });
    activeIdx = STILL_I;
  }
  placeOverlay();
}

map.on('load', async () => {
  addRouteLayers();
  document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
  await document.fonts.load('700 16px "Noto Sans TC"', '從白天走進夜晚公館師大').catch(() => {});
  computeCams();
  app.classList.remove('is-loading');
  addEventListener('resize', () => { const was = overview; computeCams(); if (!introOn && !STILL && !app.classList.contains('drawer-open') && was) placeOverlay(); });
  if (STILL) {
    setupStill(); await idle(); await raf2(); (window as any).__ready = true; return;
  }
  if (RECORD) {
    await preload(STATIONS.map(s => photoUrl(s.photos[0], 'thumb')));
    (window as any).__frame = async (t: number) => { renderAt(Math.min(t, T_TOTAL)); await idle(); placeOverlay(); await raf2(); };
    (window as any).__T = T_TOTAL;
    renderAt(0); await idle(); (window as any).__ready = true; return;
  }
  // deep link: #s=5 opens a station
  const m = location.hash.match(/s=(\d+)/);
  if (reduced || m) { finishIntro(); if (m) openStation(Number(m[1]) - 1); }
  else { await preload(STATIONS.map(s => photoUrl(s.photos[0], 'thumb'))); renderAt(0); await idle(); startIntro(); }
});
// expose a few constants for tooling
(window as any).__story = { T_TOTAL, T_END, T_START, ARRIVE };
