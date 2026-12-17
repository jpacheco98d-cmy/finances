import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);

const STATIC_FILES = new Map([
  ['/', { file: 'index.html', type: 'text/html; charset=utf-8', cache: 'no-cache' }],
  ['/index.html', { file: 'index.html', type: 'text/html; charset=utf-8', cache: 'no-cache' }],
  ['/manifest.json', { file: 'manifest.json', type: 'application/manifest+json; charset=utf-8', cache: 'no-cache' }],
  ['/sw.js', { file: 'sw.js', type: 'application/javascript; charset=utf-8', cache: 'no-cache' }],
  ['/icons/icon-192.png', { file: 'icons/icon-192.png', type: 'image/png', cache: 'public, max-age=86400' }],
  ['/icons/icon-512.png', { file: 'icons/icon-512.png', type: 'image/png', cache: 'public, max-age=86400' }],
  ['/icons/apple-touch-icon.png', { file: 'icons/apple-touch-icon.png', type: 'image/png', cache: 'public, max-age=86400' }],
  ['/vendor/pdf.min.js', { file: 'vendor/pdf.min.js', type: 'application/javascript; charset=utf-8', cache: 'public, max-age=604800' }],
  ['/vendor/pdf.worker.min.js', { file: 'vendor/pdf.worker.min.js', type: 'application/javascript; charset=utf-8', cache: 'public, max-age=604800' }],
]);

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (url.pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
    return;
  }

  const entry = STATIC_FILES.get(url.pathname);
  if (!entry) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }

  const fullPath = path.join(__dirname, entry.file);
  fs.readFile(fullPath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': entry.type,
      'Cache-Control': entry.cache,
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`Finances PWA running on http://localhost:${PORT}`);
});
