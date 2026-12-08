// Pure, time-driven story model: everything the intro shows is a function of t,
// so frame-by-frame capture is reproducible.
import routeData from './data/route.json';
import stationsData from './data/stations.json';
import photoData from './data/photos.json';

export type Station = typeof stationsData[number] & { d: number; f: number; lngLat: [number, number]; photos: number[] };
export const COORDS = routeData.coords as [number, number][];
export const TOTAL_M = routeData.total;
export const PHASES = ['藍天', '夕陽', '晚霞', '暮色', '夜晚・路燈'];
export const PHOTOS = photoData.photos as unknown as Record<string, [number, number]>;
export const PLACEHOLDER = photoData.placeholder;

const R = 6371008.8, rad = Math.PI / 180;
function dist(a: number[], b: number[]) {
  const dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const CUM: number[] = [0];
for (let i = 1; i < COORDS.length; i++) CUM.push(CUM[i - 1] + dist(COORDS[i - 1], COORDS[i]));
const LEN = CUM[CUM.length - 1];

export function pointAt(d: number): [number, number] {
  d = Math.max(0, Math.min(LEN, d));
  let lo = 0, hi = CUM.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (CUM[m] <= d) lo = m; else hi = m; }
  const seg = CUM[hi] - CUM[lo] || 1, t = (d - CUM[lo]) / seg;
  return [COORDS[lo][0] + (COORDS[hi][0] - COORDS[lo][0]) * t, COORDS[lo][1] + (COORDS[hi][1] - COORDS[lo][1]) * t];
}
export function sliceTo(d: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < COORDS.length && CUM[i] < d; i++) out.push(COORDS[i]);
  out.push(pointAt(d));
  return out.length > 1 ? out : [COORDS[0], COORDS[0]];
}

export const STATIONS: Station[] = stationsData.map((s, i) => {
  const d = Math.min(routeData.stationD[i], LEN);
  const photos: number[] = []; for (let p = s.from; p <= s.to; p++) photos.push(p);
  return { ...s, d, f: d / LEN, lngLat: pointAt(d), photos };
});
export const ALL_PHOTOS = STATIONS.flatMap(s => s.photos.map(id => ({ id, station: s.n - 1 })));

// ---- colour along the route ----
function hex(c: string) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export function colorAtF(f: number, lighten = 0): [number, number, number] {
  const S = STATIONS; let i = 0;
  while (i < S.length - 1 && S[i + 1].f <= f) i++;
  const a = hex(S[i].color), b = hex(S[Math.min(i + 1, S.length - 1)].color);
  const span = (S[Math.min(i + 1, S.length - 1)].f - S[i].f) || 1, t = Math.max(0, Math.min(1, (f - S[i].f) / span));
  return a.map((v, k) => Math.round((v + (b[k] - v) * t) * (1 - lighten) + 255 * lighten)) as any;
}
const rgba = (c: number[], a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/** line-gradient expression showing the route up to fraction p */
export function gradientExpr(p: number, lighten = 0): any {
  const stops: [number, string][] = [];
  const keys = new Set<number>([0, ...STATIONS.map(s => s.f), 1]);
  for (let k = 0; k <= 40; k++) keys.add(k / 40);
  const fs = [...keys].sort((a, b) => a - b);
  if (p >= 0.9999) for (const f of fs) stops.push([f, rgba(colorAtF(f, lighten))]);
  else {
    for (const f of fs) if (f < p - 0.0006) stops.push([f, rgba(colorAtF(f, lighten))]);
    stops.push([Math.max(p - 0.0005, 0), rgba(colorAtF(p, lighten))]);
    stops.push([Math.max(p, 0.0001), rgba(colorAtF(p, lighten), 0)]);
    stops.push([1, rgba(colorAtF(p, lighten), 0)]);
  }
  const e: any[] = ['interpolate', ['linear'], ['line-progress']];
  let last = -1;
  for (const [f, c] of stops) { if (f <= last) continue; e.push(f, c); last = f; }
  return e;
}

// ---- intro timeline ----
export const T_TOTAL = 20;
export const T_START = 1.6;   // walker leaves station 1
export const T_END = 17.6;    // walker reaches station 16
export const CARD_DUR = 1.5;

const segs = STATIONS.slice(1).map((s, i) => s.d - STATIONS[i].d);
const mean = segs.reduce((a, b) => a + b, 0) / segs.length;
const w = segs.map(s => 0.5 + 0.5 * s / mean), wsum = w.reduce((a, b) => a + b, 0);
export const ARRIVE: number[] = [T_START];
w.forEach((x, i) => ARRIVE.push(ARRIVE[i] + (T_END - T_START) * x / wsum));
ARRIVE[0] = 1.05; // station 1 pops while the camera settles

const smooth = (x: number) => x * x * (3 - 2 * x);
export const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** distance walked at time t */
export function walkD(t: number): number {
  if (t <= T_START) return 0;
  if (t >= T_END) return LEN;
  let i = 1; while (i < ARRIVE.length - 1 && ARRIVE[i] < t) i++;
  const t0 = i === 1 ? T_START : ARRIVE[i - 1], t1 = ARRIVE[i];
  const x = (t - t0) / (t1 - t0), e = 0.55 * x + 0.45 * smooth(x);
  return STATIONS[i - 1].d + (STATIONS[i].d - STATIONS[i - 1].d) * e;
}
/** stations whose marker has appeared by time t */
export const arrived = (t: number, i: number) => t >= ARRIVE[i];

// smoothed heading of travel, precomputed over time so it is deterministic
const N = 800;
const headingTable: number[] = (() => {
  const raw: number[] = [];
  for (let k = 0; k <= N; k++) {
    const t = T_START + (T_END - T_START) * k / N, d = walkD(t);
    const a = pointAt(d - 220), b = pointAt(d + 320);
    raw.push(Math.atan2((b[0] - a[0]) * Math.cos(25 * rad), b[1] - a[1]) / rad);
  }
  for (let k = 1; k < raw.length; k++) { while (raw[k] - raw[k - 1] > 180) raw[k] -= 360; while (raw[k] - raw[k - 1] < -180) raw[k] += 360; }
  let s = raw.slice();
  for (let pass = 0; pass < 3; pass++) { // forward-backward low pass
    for (let k = 1; k < s.length; k++) s[k] = s[k - 1] + (s[k] - s[k - 1]) * 0.035;
    for (let k = s.length - 2; k >= 0; k--) s[k] = s[k + 1] + (s[k] - s[k + 1]) * 0.035;
  }
  return s;
})();
export function headingAt(t: number) {
  const x = Math.max(0, Math.min(1, (t - T_START) / (T_END - T_START))) * N, i = Math.floor(x), f = x - i;
  return headingTable[i] + ((headingTable[Math.min(i + 1, N)] ?? headingTable[i]) - headingTable[i]) * f;
}
export function smoothedCenter(d: number): [number, number] {
  let x = 0, y = 0, n = 0;
  for (let o = -90; o <= 90; o += 15) { const p = pointAt(d + o); x += p[0]; y += p[1]; n++; }
  return [x / n, y / n];
}

export interface Cam { center: [number, number]; zoom: number; pitch: number; bearing: number }
export function lerpCam(a: Cam, b: Cam, x: number): Cam {
  let db = b.bearing - a.bearing; while (db > 180) db -= 360; while (db < -180) db += 360;
  return {
    center: [a.center[0] + (b.center[0] - a.center[0]) * x, a.center[1] + (b.center[1] - a.center[1]) * x],
    zoom: a.zoom + (b.zoom - a.zoom) * x, pitch: a.pitch + (b.pitch - a.pitch) * x, bearing: a.bearing + db * x,
  };
}
/** camera at time t, given the overview camera and the follow zoom for this viewport */
export function cameraAt(t: number, overview: Cam, followZoom: number): Cam {
  const follow = (tt: number): Cam => ({ center: smoothedCenter(walkD(tt)), zoom: followZoom, pitch: 58, bearing: headingAt(tt) });
  if (t < T_START) return lerpCam({ ...overview, pitch: 22 }, follow(T_START), ease(t / T_START));
  if (t <= T_END) return follow(t);
  return lerpCam(follow(T_END), overview, ease((t - T_END) / (T_TOTAL - T_END)));
}
/** progress of station cards: 0..1 inside its window, null when hidden */
export function cardPhase(t: number, i: number): number | null {
  const a = ARRIVE[i]; if (t < a || t > a + CARD_DUR) return null; return (t - a) / CARD_DUR;
}
