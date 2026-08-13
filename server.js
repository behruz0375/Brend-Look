// ==========================================================================
//   KIYIM BOZOR — Backend server (Node.js, tashqi kutubxonasiz)
//   Ishga tushirish:  node server.js   (yoki: npm start)
// ==========================================================================

// SQLite "experimental" ogohlantirishini yashirish (konsol toza bo'lsin)
const _emit = process.emit;
process.emit = function (name, data, ...rest) {
  if (name === 'warning' && data && data.name === 'ExperimentalWarning'
      && /SQLite/i.test(String(data.message))) return false;
  return _emit.call(process, name, data, ...rest);
};

import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize, extname } from 'node:path';
import { routeApi, ApiError } from './src/api.js';
import { cleanupSessions } from './src/auth.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, 'public');
const UPLOAD_DIR = join(__dirname, 'uploads');
const PORT = process.env.PORT || 3000;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.map': 'application/json',
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 10 * 1024 * 1024) { reject(new ApiError(413, 'So\'rov hajmi juda katta')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { resolve({}); }
    });
    req.on('error', reject);
  });
}

async function serveStatic(req, res, urlPath) {
  let baseDir = PUBLIC_DIR;
  let rel = urlPath;

  if (urlPath.startsWith('/uploads/')) { baseDir = UPLOAD_DIR; rel = urlPath.slice('/uploads'.length); }
  if (rel === '/' || rel === '') rel = '/index.html';
  if (rel === '/admin') rel = '/admin.html';
  if (rel === '/courier') rel = '/courier.html';

  // Path traversal himoyasi
  const safe = normalize(rel).replace(/^(\.\.[\/\\])+/, '');
  const filePath = join(baseDir, safe);
  if (!filePath.startsWith(baseDir)) { res.writeHead(403); res.end('Forbidden'); return; }

  try {
    const s = await stat(filePath);
    if (s.isDirectory()) throw new Error('dir');
    const data = await readFile(filePath);
    const type = MIME[extname(filePath).toLowerCase()] || 'application/octet-stream';
    const headers = { 'Content-Type': type };
    if (baseDir === UPLOAD_DIR) headers['Cache-Control'] = 'public, max-age=86400';
    else if (/\.(woff2?|ttf)$/i.test(filePath)) headers['Cache-Control'] = 'public, max-age=604800';
    else headers['Cache-Control'] = 'no-cache, must-revalidate';
    res.writeHead(200, headers);
    res.end(data);
  } catch {
    // SPA-fallback: noma'lum yo'llar -> index.html (lekin api/uploads bundan mustasno)
    if (!urlPath.startsWith('/api') && !urlPath.startsWith('/uploads') && extname(urlPath) === '') {
      try {
        const data = await readFile(join(PUBLIC_DIR, 'index.html'));
        res.writeHead(200, { 'Content-Type': MIME['.html'] });
        return res.end(data);
      } catch {}
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 — topilmadi');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = decodeURIComponent(url.pathname);

  // CORS (bir domenda ishlaydi, lekin xavfsizlik uchun)
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // ---- API ----
  if (pathname.startsWith('/api/')) {
    try {
      const segments = pathname.replace(/^\/api\//, '').replace(/\/+$/, '').split('/').filter(Boolean);
      const query = Object.fromEntries(url.searchParams.entries());
      let body = {};
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) body = await readBody(req);
      const result = await routeApi({ method: req.method, segments, query, body, req, res });
      sendJson(res, 200, result ?? { ok: true });
    } catch (e) {
      if (e instanceof ApiError) sendJson(res, e.status, { error: e.message });
      else { console.error('API xato:', e); sendJson(res, 500, { error: 'Server xatosi: ' + e.message }); }
    }
    return;
  }

  // ---- Statik fayllar ----
  await serveStatic(req, res, pathname);
});

// Har soatda eskirgan sessiyalarni tozalash
cleanupSessions();
setInterval(cleanupSessions, 60 * 60 * 1000).unref();

server.listen(PORT, () => {
  console.log('\n  ╔══════════════════════════════════════════════╗');
  console.log('  ║   KIYIM BOZOR — server ishga tushdi ✔         ║');
  console.log('  ╠══════════════════════════════════════════════╣');
  console.log(`  ║   Do'kon:  http://localhost:${PORT}              ║`);
  console.log(`  ║   Admin:   http://localhost:${PORT}/admin        ║`);
  console.log('  ╠══════════════════════════════════════════════╣');
  console.log('  ║   Admin:  admin@kiyim.uz / admin123           ║');
  console.log('  ║   Mijoz:  user@kiyim.uz  / user123            ║');
  console.log('  ╚══════════════════════════════════════════════╝\n');
});
