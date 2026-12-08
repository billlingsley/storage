// Build deliverables/散步路線-從白天走進夜晚.pptx (16:9, 18 slides) for Canva.
// Needs: npm run build (dist/) and npm run video (cover-last-frame.png).
// Usage: npm run deck  [-- --url https://your-site/]
import fs from 'node:fs'; import path from 'node:path';
import sharp from 'sharp';
import PptxGenJS from 'pptxgenjs';
import { launch, waitFor } from './browser.mjs';
import { serve } from './serve.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const stations = JSON.parse(fs.readFileSync(path.join(root, 'src/data/stations.json'), 'utf8'));
const { photos: dims } = JSON.parse(fs.readFileSync(path.join(root, 'src/data/photos.json'), 'utf8'));
const route = JSON.parse(fs.readFileSync(path.join(root, 'src/data/route.json'), 'utf8'));
const urlArg = process.argv.indexOf('--url');
const SITE = urlArg > 0 ? process.argv[urlArg + 1] : (process.env.SITE_URL || 'https://billlingsley.github.io/storage/');
const out = path.join(root, 'deliverables'); fs.mkdirSync(out, { recursive: true });
const tmp = path.join(out, '.deck-tmp'); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
const PH = ['藍天', '夕陽', '晚霞', '暮色', '夜晚・路燈'];
const C = { bg: '0B1024', ink: 'EEF1FF', muted: '9AA3D1', line: '252D5A', panel: '121A40' };
const hex = c => c.replace('#', '').toUpperCase();
const FONT = 'Noto Sans TC', NUM = 'Sora';
const DPI = Number(process.env.DECK_DPI || 190), JPG_Q = Number(process.env.DECK_Q || 78);
const pad2 = n => String(n).padStart(2, '0');
const km = (route.total / 1000).toFixed(2);

// ------------------------------------------------------------ captures
const srv = await serve(4181);
const browser = await launch();
async function still(query, w, h, file, dsf = 2) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf });
  const p = await ctx.newPage(); p.on('pageerror', e => console.error('pageerror', e.message));
  await p.goto(srv.url + '?' + query); await waitFor(p, 'window.__ready === true', 120000);
  await p.waitForTimeout(400);
  const buf = await p.screenshot({ type: 'png' });
  const markers = await p.evaluate(() => window.__markers);
  await ctx.close();
  await sharp(buf).jpeg({ quality: 80, mozjpeg: true }).toFile(file);
  return markers;
}
const OV = { w: 1100, h: 1180 };
console.log('overview map…');
const ovMarkers = await still(`still=overview&markers=0&pitch=28&bearing=-14&pad=80,70,70,70`, OV.w, OV.h, path.join(tmp, 'overview.jpg'));
for (const s of stations) {
  console.log('mini map', s.n);
  await still(`still=station&i=${s.n}&pitch=0&bearing=0&pad=34,34,34,34`, 560, 560, path.join(tmp, `mini-${s.n}.jpg`), 1.6);
}
// numbered marker images (rendered with the web fonts so they match the site)
{
  const ctx = await browser.newContext({ deviceScaleFactor: 4 }); const p = await ctx.newPage();
  const sora = path.join(root, 'node_modules/@fontsource/sora/files/sora-latin-700-normal.woff2');
  await p.setContent(`<style>@font-face{font-family:S;src:url(data:font/woff2;base64,${fs.readFileSync(sora).toString('base64')})}
    body{margin:0;background:transparent} .m{width:44px;height:44px;display:inline-grid;place-items:center;margin:8px}
    .m i{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font:700 15px S;color:#10142e;font-style:normal;
    box-shadow:0 0 0 2.5px #0b1024,0 0 10px 2px var(--g)}</style>` +
    stations.map(s => `<div class="m" id="m${s.n}" style="--g:${s.color}aa"><i style="background:radial-gradient(circle at 35% 30%, color-mix(in srgb, ${s.color} 55%, #fff), ${s.color} 62%)">${s.n}</i></div>`).join(''));
  await p.evaluate(() => document.fonts.ready);
  for (const s of stations) await p.locator('#m' + s.n).screenshot({ path: path.join(tmp, `mk-${s.n}.png`), omitBackground: true });
  await ctx.close();
}
await browser.close(); await srv.close();

// cover
const coverSrc = path.join(out, 'cover-last-frame.png');
if (!fs.existsSync(coverSrc)) throw new Error('run `npm run video` first (needs cover-last-frame.png)');
await sharp(coverSrc).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(tmp, 'cover.jpg'));

// ------------------------------------------------------------ helpers
const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in
pptx.title = '從白天走進夜晚｜公館 → 師大散步路線';
pptx.author = '大學入門期末報告';
const SW = 13.333, SHh = 7.5;
const MAP_SLIDE = 2, stSlide = i => 3 + i;   // i = 0-based station index

function link(slide, x, y, w, h, target, tooltip) {
  slide.addShape(pptx.ShapeType.rect, { x, y, w, h, fill: { color: 'FFFFFF', transparency: 100 }, line: { type: 'none' },
    hyperlink: typeof target === 'number' ? { slide: target, tooltip } : { url: target, tooltip } });
}
function button(slide, x, y, w, h, label, target, { primary = false, color = 'FFD98A' } = {}) {
  slide.addShape(pptx.ShapeType.roundRect, { x, y, w, h, rectRadius: h / 2, fill: primary ? { color } : { color: C.panel }, line: primary ? { type: 'none' } : { color: '3A4380', width: 1 } });
  slide.addText(label, { x, y, w, h, align: 'center', valign: 'middle', fontFace: FONT, fontSize: 14, bold: true, color: primary ? '10142E' : C.ink, margin: 0 });
  link(slide, x, y, w, h, target, label);
}
function skyStrip(slide, y, cur) { // 16 clickable dots on the day->night gradient
  const x0 = 0.6, x1 = SW - 0.6, step = (x1 - x0) / 15;
  slide.addShape(pptx.ShapeType.line, { x: x0, y, w: x1 - x0, h: 0, line: { color: '2A3366', width: 1.5 } });
  stations.forEach((s, i) => {
    const r = i === cur ? 0.15 : 0.085, cx = x0 + step * i;
    slide.addShape(pptx.ShapeType.ellipse, { x: cx - r, y: y - r, w: 2 * r, h: 2 * r, fill: { color: hex(s.color), transparency: i === cur ? 0 : i < cur ? 15 : 55 },
      line: i === cur ? { color: 'FFFFFF', width: 1.5 } : { type: 'none' } });
    if (i === cur) slide.addText(String(s.n), { x: cx - r, y: y - r, w: 2 * r, h: 2 * r, align: 'center', valign: 'middle', fontFace: NUM, fontSize: 9, bold: true, color: '10142E', margin: 0 });
    link(slide, cx - 0.16, y - 0.16, 0.32, 0.32, stSlide(i), `${s.n} ${s.name}`);
  });
}
/** natural-ratio collage, no cropping: tries every split into rows and into columns,
 *  keeps the one where the photos end up largest; boxes are centred in the area */
function justify(aspects, W, H, gap) {
  const n = aspects.length; let best = null;
  const groupings = [];
  for (let mask = 0; mask < 1 << (n - 1); mask++) {
    const g = [[0]]; for (let i = 1; i < n; i++) (mask >> (i - 1)) & 1 ? g.push([i]) : g.at(-1).push(i);
    groupings.push(g);
  }
  for (const vertical of [false, true]) for (const g of groupings) {
    // rows: each row shares a height; columns: each column shares a width
    const sizes = g.map(r => vertical
      ? (H - gap * (r.length - 1)) / r.reduce((a, i) => a + 1 / aspects[i], 0)
      : (W - gap * (r.length - 1)) / r.reduce((a, i) => a + aspects[i], 0));
    const tot = sizes.reduce((a, b) => a + b, 0) + gap * (g.length - 1);
    const k = Math.min(1, (vertical ? W : H) / tot);
    const area = g.reduce((a, r, j) => a + r.reduce((s, i) => s + (vertical ? (sizes[j] * k) ** 2 / aspects[i] : (sizes[j] * k) ** 2 * aspects[i]), 0), 0);
    const spread = Math.max(...sizes) / Math.min(...sizes);
    const score = area / (W * H) - 0.04 * (spread - 1);
    if (!best || score > best.score) best = { score, g, sizes, k, tot, vertical };
  }
  const { g, sizes, k, tot, vertical } = best, boxes = [];
  if (!vertical) {
    let y = (H - tot * k) / 2;
    g.forEach((r, j) => {
      const h = sizes[j] * k, rw = r.reduce((a, i) => a + aspects[i] * h, 0) + gap * (r.length - 1); let x = (W - rw) / 2;
      for (const i of r) { boxes[i] = { x, y, w: aspects[i] * h, h }; x += aspects[i] * h + gap; }
      y += h + gap;
    });
  } else {
    let x = (W - tot * k) / 2;
    g.forEach((c, j) => {
      const w = sizes[j] * k, ch = c.reduce((a, i) => a + w / aspects[i], 0) + gap * (c.length - 1); let y = (H - ch) / 2;
      for (const i of c) { boxes[i] = { x, y, w, h: w / aspects[i] }; y += w / aspects[i] + gap; }
      x += w + gap;
    });
  }
  return boxes;
}

// ------------------------------------------------------------ slide 1: cover (last frame of the intro video)
{
  const s = pptx.addSlide(); s.background = { color: C.bg };
  s.addImage({ path: path.join(tmp, 'cover.jpg'), x: 0, y: 0, w: SW, h: SHh });
  link(s, 0, 0, SW, SHh, MAP_SLIDE, '前往總地圖');
  s.addNotes('封面：開場動畫的最後一格。在 Canva 可以把 intro-1080p.mp4 放在這一頁並設為自動播放。點畫面進入總地圖。');
}

// ------------------------------------------------------------ slide 2: overview map
{
  const s = pptx.addSlide(); s.background = { color: C.bg };
  const mapW = 6.9, mapH = mapW * OV.h / OV.w, mapX = 0, mapY = (SHh - mapH) / 2;
  s.addImage({ path: path.join(tmp, 'overview.jpg'), x: mapX, y: mapY, w: mapW, h: mapH });
  const sz = 0.38;
  for (const m of ovMarkers) {
    if (!m.vis) continue; const st = stations[m.n - 1];
    const x = mapX + m.x / OV.w * mapW - sz / 2, y = mapY + m.y / OV.h * mapH - sz / 2;
    s.addImage({ path: path.join(tmp, `mk-${m.n}.png`), x, y, w: sz, h: sz, hyperlink: { slide: stSlide(m.n - 1), tooltip: st.name } });
  }
  const X = 7.35, W = SW - X - 0.55;
  s.addText('大學入門期末報告｜公館 → 師大散步路線', { x: X, y: 0.45, w: W, h: 0.35, fontFace: FONT, fontSize: 12, color: C.muted, margin: 0 });
  s.addText('從白天走進夜晚', { x: X, y: 0.8, w: W, h: 0.7, fontFace: FONT, fontSize: 34, bold: true, color: 'FFD98A', margin: 0 });
  s.addText([
    { text: km, options: { fontFace: NUM, fontSize: 18, bold: true, color: 'FFFFFF' } }, { text: ' 公里　', options: { fontSize: 11, color: C.muted } },
    { text: '16', options: { fontFace: NUM, fontSize: 18, bold: true, color: 'FFFFFF' } }, { text: ' 個地點　', options: { fontSize: 11, color: C.muted } },
    { text: '46', options: { fontFace: NUM, fontSize: 18, bold: true, color: 'FFFFFF' } }, { text: ' 張照片', options: { fontSize: 11, color: C.muted } },
  ], { x: X, y: 1.55, w: W, h: 0.4, fontFace: FONT, margin: 0, valign: 'middle' });
  s.addShape(pptx.ShapeType.line, { x: X, y: 2.08, w: W, h: 0, line: { color: C.line, width: 1 } });
  // two-column clickable station list
  const colW = (W - 0.25) / 2, rowH = 0.5, y0 = 2.25;
  stations.forEach((st, i) => {
    const col = i < 8 ? 0 : 1, row = i % 8, x = X + col * (colW + 0.25), y = y0 + row * rowH;
    s.addShape(pptx.ShapeType.ellipse, { x, y: y + 0.08, w: 0.32, h: 0.32, fill: { color: hex(st.color) }, line: { type: 'none' } });
    s.addText(String(st.n), { x, y: y + 0.08, w: 0.32, h: 0.32, align: 'center', valign: 'middle', fontFace: NUM, fontSize: 10, bold: true, color: '10142E', margin: 0 });
    s.addText([{ text: st.short, options: { fontSize: 13, bold: true, color: C.ink, breakLine: true } }, { text: PH[st.phase], options: { fontSize: 9, color: hex(st.color) } }],
      { x: x + 0.42, y, w: colW - 0.42, h: rowH - 0.02, fontFace: FONT, valign: 'middle', margin: 0, lineSpacingMultiple: 0.95 });
    link(s, x, y, colW, rowH - 0.04, stSlide(i), st.name);
  });
  button(s, X, 6.5, 2.6, 0.5, '開啟互動地圖 ↗', SITE, { primary: true });
  s.addText('點編號或站名進入該站', { x: X + 2.8, y: 6.5, w: W - 2.8, h: 0.5, fontFace: FONT, fontSize: 11, color: C.muted, valign: 'middle', margin: 0 });
  s.addNotes(`總地圖：16 個編號和右側站名都可以點，連到該站的頁面。「開啟互動地圖」連到 ${SITE}`);
}

// ------------------------------------------------------------ slides 3–18: one per station
for (const [i, st] of stations.entries()) {
  const s = pptx.addSlide(); s.background = { color: C.bg };
  const col = hex(st.color);
  s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: SW, h: 0.07, fill: { color: col }, line: { type: 'none' } });
  // header
  s.addShape(pptx.ShapeType.roundRect, { x: 0.55, y: 0.42, w: 0.86, h: 0.86, rectRadius: 0.16, fill: { color: col }, line: { type: 'none' } });
  s.addText(pad2(st.n), { x: 0.55, y: 0.42, w: 0.86, h: 0.86, align: 'center', valign: 'middle', fontFace: NUM, fontSize: 26, bold: true, color: '10142E', margin: 0 });
  s.addText(`${PH[st.phase]}　·　${st.to - st.from + 1} 張照片`, { x: 1.62, y: 0.4, w: 7.3, h: 0.3, fontFace: FONT, fontSize: 11, color: col, margin: 0, charSpacing: 2 });
  s.addText(st.name, { x: 1.62, y: 0.68, w: 7.4, h: 0.62, fontFace: FONT, fontSize: st.name.length > 14 ? 24 : 28, bold: true, color: C.ink, margin: 0, fit: 'shrink', valign: 'middle' });
  s.addText(st.desc, { x: 0.55, y: 1.42, w: 8.4, h: 0.36, fontFace: FONT, fontSize: 14, color: 'C8CDF0', margin: 0 });
  // photos
  const ids = []; for (let id = st.from; id <= st.to; id++) ids.push(id);
  const A = { x: 0.55, y: 1.95, w: 8.4, h: 4.6 };
  const boxes = justify(ids.map(id => dims[id][0] / dims[id][1]), A.w, A.h, 0.12);
  for (const [k, id] of ids.entries()) {
    const b = boxes[k], file = path.join(tmp, `p-${id}.jpg`);
    const px = Math.min(1600, Math.round(b.w * DPI));
    await sharp(path.join(root, 'public/photos/large', `${id}.jpg`)).resize({ width: px, withoutEnlargement: true }).jpeg({ quality: JPG_Q, mozjpeg: true }).toFile(file);
    s.addImage({ path: file, x: A.x + b.x, y: A.y + b.y, w: b.w, h: b.h });
  }
  // mini map + navigation
  const M = { x: 9.3, y: 0.42, w: 3.48 };
  s.addShape(pptx.ShapeType.roundRect, { x: M.x - 0.04, y: M.y - 0.04, w: M.w + 0.08, h: M.w + 0.08, rectRadius: 0.12, fill: { color: C.panel }, line: { color: col, width: 1.25 } });
  s.addImage({ path: path.join(tmp, `mini-${st.n}.jpg`), x: M.x, y: M.y, w: M.w, h: M.w });
  link(s, M.x, M.y, M.w, M.w, MAP_SLIDE, '回總地圖');
  s.addText([{ text: `第 ${st.n} / 16 站`, options: { bold: true, color: C.ink } }, { text: `　目前走到這裡`, options: { color: C.muted } }],
    { x: M.x, y: M.y + M.w + 0.14, w: M.w, h: 0.32, fontFace: FONT, fontSize: 11.5, margin: 0 });
  s.addText(`已走 ${(route.stationD[i] / 1000).toFixed(2)} / ${km} 公里`, { x: M.x, y: M.y + M.w + 0.46, w: M.w, h: 0.3, fontFace: FONT, fontSize: 10.5, color: C.muted, margin: 0 });
  const by = 6.05, bw = (M.w - 0.16) / 2;
  button(s, M.x, by, bw, 0.5, '← 回地圖', MAP_SLIDE);
  if (i < stations.length - 1) button(s, M.x + bw + 0.16, by, bw, 0.5, '下一站 →', stSlide(i + 1), { primary: true, color: col });
  else button(s, M.x + bw + 0.16, by, bw, 0.5, '回到封面', 1, { primary: true, color: col });
  skyStrip(s, 7.0, i);
  s.addNotes(`${st.n}. ${st.name}｜${st.desc}｜照片 ${st.from}_0.jpg ～ ${st.to}_0.jpg`);
}

const file = path.join(out, '散步路線-從白天走進夜晚.pptx');
await pptx.writeFile({ fileName: file, compression: true });
fs.rmSync(tmp, { recursive: true, force: true });
const mb = fs.statSync(file).size / 1e6;
console.log('wrote', file, mb.toFixed(1), 'MB');
if (mb > 14.5) { console.error(`太大了（${mb.toFixed(1)} MB）：請改用  DECK_DPI=150 DECK_Q=72 npm run deck`); process.exitCode = 1; }
