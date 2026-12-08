// Capture the intro frame by frame (time-driven, so every run is identical)
// and encode deliverables/intro-1080p.mp4 (1920x1080, 30 fps, H.264).
// Usage: npm run build && npm run video   [-- --fps 30 --hold 1]
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { launch, waitFor } from './browser.mjs';
import { serve } from './serve.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? Number(process.argv[i + 1]) : d; };
const FPS = arg('fps', 30), HOLD = arg('hold', 1);
const outDir = path.join(root, 'deliverables'); fs.mkdirSync(outDir, { recursive: true });
const mp4 = path.join(outDir, 'intro-1080p.mp4');

const srv = await serve();
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage();
page.on('pageerror', e => console.error('pageerror', e.message));
await page.goto(srv.url + '?record');
await waitFor(page, 'window.__ready === true', 120000);
const T = await page.evaluate(() => window.__T);
const frames = Math.round(T * FPS);

const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-movflags', '+faststart', mp4], { stdio: ['pipe', 'inherit', 'inherit'] });
const write = buf => new Promise(r => ff.stdin.write(buf) ? r() : ff.stdin.once('drain', r));

const t0 = Date.now(); let last;
for (let f = 0; f <= frames; f++) {
  await page.evaluate(t => window.__frame(t), f / FPS);
  last = await page.screenshot({ type: 'jpeg', quality: 92 });
  await write(last);
  if (f % 30 === 0) console.log(`frame ${f}/${frames}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
for (let k = 0; k < HOLD * FPS; k++) await write(last);
await page.screenshot({ path: path.join(outDir, 'cover-last-frame.png') });
ff.stdin.end();
await new Promise(r => ff.on('close', r));
await browser.close(); await srv.close();
console.log('wrote', mp4, (fs.statSync(mp4).size / 1e6).toFixed(1), 'MB');
