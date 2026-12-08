// Usage: node scripts/photos.mjs [path/to/photos.zip | folder]
// Builds public/photos/{large,thumb}/<id>.jpg and src/data/photos.json.
// With no real photos available it renders clearly-labelled placeholders.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const stations = JSON.parse(fs.readFileSync(path.join(root, 'src/data/stations.json'), 'utf8'));
const srcDir = path.join(root, 'photos-src');
const arg = process.argv[2];
if (arg && arg.endsWith('.zip')) {
  fs.rmSync(srcDir, { recursive: true, force: true }); fs.mkdirSync(srcDir, { recursive: true });
  execFileSync('unzip', ['-o', '-j', '-q', path.resolve(arg), '-d', srcDir]);
} else if (arg) { fs.mkdirSync(srcDir, { recursive: true }); for (const f of fs.readdirSync(arg)) fs.copyFileSync(path.join(arg, f), path.join(srcDir, f)); }

const found = {};
if (fs.existsSync(srcDir)) for (const f of fs.readdirSync(srcDir)) { const m = f.match(/(\d{6})(?:_0)?\.(jpe?g|png|heic|webp)$/i); if (m) found[m[1]] = path.join(srcDir, f); }
const out = { large: path.join(root, 'public/photos/large'), thumb: path.join(root, 'public/photos/thumb') };
for (const d of Object.values(out)) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }

function placeholderSvg(id, st, w, h) {
  const night = st.phase >= 3;
  const top = night ? '#0b1024' : st.phase === 0 ? '#3d8fd6' : '#5a4aa0';
  const lights = Array.from({ length: 40 }, (_, i) => { const x = (i * 97 + id * 13) % w, y = h * 0.62 + ((i * 53 + id) % Math.floor(h * 0.3));
    return `<circle cx="${x}" cy="${y}" r="${3 + (i % 4)}" fill="${st.phase >= 1 ? '#ffd98a' : '#ffffff'}" opacity="${night ? 0.9 : 0.35}"/>`; }).join('');
  let sky = '', x = 0, i = 0; while (x < w) { const bw = 40 + ((i * 37 + id) % 90), bh = h * (0.12 + ((i * 29 + id) % 30) / 100); sky += `<rect x="${x}" y="${h * 0.6 - bh}" width="${bw}" height="${bh + h}" fill="#0a0d1c" opacity="0.92"/>`; x += bw + 4; i++; }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="0.62" stop-color="${st.color}"/><stop offset="1" stop-color="#0b1024"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/>${sky}${lights}
  <text x="50%" y="40%" text-anchor="middle" font-family="WenQuanYi Zen Hei, sans-serif" font-size="${Math.min(w, h) * 0.075}" fill="#fff" opacity="0.95">${st.n}・${st.short}</text>
  <text x="50%" y="47%" text-anchor="middle" font-family="WenQuanYi Zen Hei, sans-serif" font-size="${Math.min(w, h) * 0.034}" fill="#fff" opacity="0.8">示意圖・${id}_0.jpg</text></svg>`;
}

const manifest = {}; let real = 0;
for (const st of stations) for (let id = st.from; id <= st.to; id++) {
  let img;
  if (found[id]) { img = sharp(found[id]).rotate(); real++; }
  else { const land = id % 3 === 0; const [w, h] = land ? [1600, 1200] : [1200, 1600]; img = sharp(Buffer.from(placeholderSvg(id, st, w, h))); }
  const buf = await img.toBuffer();
  const L = await sharp(buf).resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(out.large, `${id}.jpg`));
  await sharp(buf).resize({ width: 420, height: 420, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 74, mozjpeg: true }).toFile(path.join(out.thumb, `${id}.jpg`));
  manifest[id] = [L.width, L.height];
}
fs.writeFileSync(path.join(root, 'src/data/photos.json'), JSON.stringify({ placeholder: real === 0, photos: manifest }));
console.log(`photos: ${Object.keys(manifest).length} (${real} real, ${Object.keys(manifest).length - real} placeholder)`);
