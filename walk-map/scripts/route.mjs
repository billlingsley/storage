// Fetch OSRM foot routes through the waypoints, trim in/out spurs at waypoints,
// and place the 16 stations along the cleaned line.
import fs from 'node:fs';

const R1 = [
  [25.0087349,121.5347789],[25.0135532,121.5342346],[25.0136172,121.5331851],[25.0150165,121.5299095],
  [25.013827,121.529843],[25.013284,121.5303215],[25.0143751,121.5308937],[25.0119237,121.5285383],
  [25.0123658,121.527478],[25.0158188,121.5253016]];
const R2 = [
  [25.0159163,121.5256766],[25.0167044,121.5275528],[25.0176086,121.5285405],[25.0210081,121.5284349],
  [25.0220769,121.529221],[25.0233237,121.5287158],[25.0246215,121.5285129],[25.0271087,121.5283608]];

const toRad = d => d * Math.PI / 180;
const dist = (a, b) => { // [lon,lat] -> metres
  const R = 6371008.8, dLat = toRad(b[1]-a[1]), dLon = toRad(b[0]-a[0]);
  const h = Math.sin(dLat/2)**2 + Math.cos(toRad(a[1]))*Math.cos(toRad(b[1]))*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.sqrt(h));
};
const same = (a, b) => dist(a, b) < 0.6;

async function legs(wps) {
  const coords = wps.map(([la, lo]) => `${lo},${la}`).join(';');
  const url = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${coords}?overview=false&steps=true&geometries=geojson&continue_straight=false`;
  const r = await fetch(url); const j = await r.json();
  if (j.code !== 'Ok') throw new Error(JSON.stringify(j));
  return j.routes[0].legs.map(leg => {
    const pts = [];
    for (const s of leg.steps) for (const c of s.geometry.coordinates) if (!pts.length || !same(pts.at(-1), c)) pts.push(c);
    return pts;
  });
}

// Remove the back-and-forth spur where leg i ends and leg i+1 starts on the same street.
function trimJoin(a, b, maxSpur = 160) {
  let k = 0, len = 0;
  while (k + 1 < a.length && k + 1 < b.length && same(a[a.length-1-k-1], b[k+1])) {
    len += dist(a[a.length-1-k], a[a.length-2-k]); k++;
  }
  if (k > 0 && len <= maxSpur) return { a: a.slice(0, a.length - k), b: b.slice(k), spur: len };
  return { a, b, spur: 0 };
}

function stitch(ls) {
  const out = ls.map(l => l.slice()); const spurs = [];
  for (let i = 0; i + 1 < out.length; i++) {
    const t = trimJoin(out[i], out[i+1]); out[i] = t.a; out[i+1] = t.b; spurs.push(+t.spur.toFixed(1));
  }
  const line = [];
  for (const l of out) for (const c of l) if (!line.length || !same(line.at(-1), c)) line.push(c);
  return { line, spurs };
}

// generic in-line spur removal (A -> ... -> X -> ... -> A, short)
function despur(line, maxSpur = 160) {
  const st = [];
  for (const p of line) {
    if (st.length >= 2 && same(st[st.length-2], p)) { st.pop(); continue; }
    st.push(p);
  }
  return st;
}

const l1 = await legs(R1), l2 = await legs(R2);
const s1 = stitch(l1), s2 = stitch(l2);
let line = [...s1.line];
for (const c of s2.line) if (!same(line.at(-1), c)) line.push(c);
const before = line.length; line = despur(line);

const cum = [0]; for (let i = 1; i < line.length; i++) cum.push(cum[i-1] + dist(line[i-1], line[i]));
const total = cum.at(-1);

// project a [lon,lat] to the line -> distance along, searching from `fromD` forward
function along(p, fromD = 0) {
  let best = { d: 0, e: Infinity };
  const kx = 111320 * Math.cos(toRad(25.02)), ky = 110574;
  for (let i = 0; i + 1 < line.length; i++) {
    if (cum[i+1] < fromD) continue;
    const ax = line[i][0]*kx, ay = line[i][1]*ky, bx = line[i+1][0]*kx, by = line[i+1][1]*ky, px = p[0]*kx, py = p[1]*ky;
    const dx = bx-ax, dy = by-ay, L2 = dx*dx+dy*dy || 1; let t = ((px-ax)*dx+(py-ay)*dy)/L2; t = Math.max(0, Math.min(1, t));
    const e = Math.hypot(ax+dx*t-px, ay+dy*t-py), d = cum[i] + t*(cum[i+1]-cum[i]);
    if (d < fromD) continue;
    if (e < best.e - 0.5) best = { d, e };
  }
  return best;
}
const ll = ([la, lo]) => [lo, la];
// station -> waypoint (or null = between neighbours)
const map = [R1[0], R1[1], R1[2], R1[3], R1[5], null, R1[7], R1[8], null, R1[9], R2[1], R2[3], R2[4], R2[5], null, R2[7]];
const ds = []; let from = 0;
for (const w of map) { if (w) { const a = along(ll(w), from); ds.push({ d: a.d, off: a.e }); from = a.d; } else ds.push(null); }
for (let i = 0; i < ds.length; i++) if (!ds[i]) ds[i] = { d: ds[i-1].d + (ds[i+1].d - ds[i-1].d) * 0.5, off: null };
console.log('legs spurs r1', s1.spurs, 'r2', s2.spurs, 'despur removed', before - line.length);
console.log('total m', total.toFixed(0));
ds.forEach((x, i) => console.log(i+1, x.d.toFixed(0), x.off == null ? '-' : x.off.toFixed(0)));
fs.writeFileSync(new URL('../src/data/route.json', import.meta.url), JSON.stringify({
  total: Math.round(total), coords: line.map(c => [+c[0].toFixed(6), +c[1].toFixed(6)]), stationD: ds.map(x => Math.round(x.d)),
}));
