// Shared Playwright launcher: WebGL via SwiftShader, outbound traffic via the env proxy.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // uses the globally installed Playwright if present
export async function launch() {
  const proxyUrl = process.env.HTTPS_PROXY || process.env.https_proxy;
  return chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--font-render-hinting=none'],
    ...(proxyUrl ? { proxy: { server: proxyUrl, bypass: 'localhost,127.0.0.1' } } : {}),
  });
}
export async function waitFor(page, expr, timeout = 90000) {
  await page.waitForFunction(expr, null, { timeout, polling: 200 });
}
