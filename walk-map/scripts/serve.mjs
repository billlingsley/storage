// Serve dist/ with Vite's preview server for the capture scripts.
import { preview } from 'vite';
export async function serve(port = 4180) {
  const server = await preview({ preview: { port, strictPort: false, host: '127.0.0.1' }, logLevel: 'warn' });
  const url = server.resolvedUrls.local[0];
  return { url, close: () => new Promise(r => server.httpServer.close(r)) };
}
