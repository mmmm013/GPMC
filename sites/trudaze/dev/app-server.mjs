/* Local test server for the home-screen app: serves src/ as Vercel does and runs api/*.js.
   Use `npm run dev:app` (a pretend account; nothing real is read). Not deployed. */
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT || 4318);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.svg': 'image/svg+xml' };

http.createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    if (path.startsWith('/api/')) {
      const file = join(root, normalize(path).replace(/\/$/, '') + '.js');
      if (!file.startsWith(join(root, 'api')) || file.includes('/_')) { res.statusCode = 404; return res.end('Not found'); }
      const mod = await import(file);
      return await mod.default(req, res);
    }
    let file = join(root, 'src', normalize(path));
    if (!file.startsWith(join(root, 'src'))) { res.statusCode = 404; return res.end(); }
    try { if ((await stat(file)).isDirectory()) file = join(file, 'index.html'); } catch { file += '.html'; }
    const body = await readFile(file);
    res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream');
    return res.end(body);
  } catch (e) {
    if (e.code === 'ENOENT') { res.statusCode = 404; return res.end('Not found'); }
    console.error(e); res.statusCode = 500; res.end('Server error');
  }
}).listen(PORT, () => console.log(`TruDaze local: http://localhost:${PORT}/  (home-screen app: /app/)`));
