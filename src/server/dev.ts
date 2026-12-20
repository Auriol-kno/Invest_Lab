// Serwer lokalny: statyczny frontend z public/ + API pod /api/*. Uruchom: npm run dev  (http://localhost:3000)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { SECURITY_HEADERS, handleNode } from './node-adapter';

const ROOT = resolve(__dirname, '../../public');
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
};

export function createApp() {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname.startsWith('/api/')) return handleNode(req, res);
    let rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    if (rel.includes('..')) { res.writeHead(400).end('Bad request'); return; }
    let file = join(ROOT, rel || 'index.html');
    try {
      const s = await stat(file);
      if (s.isDirectory()) file = join(file, 'index.html');
    } catch {
      if (extname(rel)) { res.writeHead(404, SECURITY_HEADERS).end('Nie znaleziono'); return; }
      file = join(ROOT, 'index.html'); // SPA fallback
    }
    try {
      const data = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream', 'Cache-Control': file.endsWith('sw.js') ? 'no-cache' : 'no-cache', ...SECURITY_HEADERS });
      res.end(data);
    } catch {
      res.writeHead(404, SECURITY_HEADERS).end('Nie znaleziono');
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 3000);
  createApp().listen(port, () => console.log(`Invest Lab → http://localhost:${port}  (DATA_MODE=${process.env.DATA_MODE ?? 'auto'})`));
}
