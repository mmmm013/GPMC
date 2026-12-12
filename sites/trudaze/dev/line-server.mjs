/* Local preview of the private line, with an in-memory store and throwaway test links.
   node dev/line-server.mjs  ->  http://localhost:4317/l/<token>  (tokens printed below). Never used on Vercel. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.TRUDAZE_LINE_DEV_MEMORY = '1';
process.env.TRUDAZE_LINE_DEV_FRIEND_TOKEN ||= 'devFriendLinkAAAAAAAAAAAA';
process.env.TRUDAZE_LINE_DEV_OWNER_TOKEN ||= 'devOwnerLinkBBBBBBBBBBBBB';
process.env.TRUDAZE_LINE_SECRET ||= 'local-test-secret-not-for-production-0123456789';
process.env.TRUDAZE_LINE_DEV_FRIEND_NAME ||= 'Friend';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const page = (await import('../api/line-page.js')).default;
const api = (await import('../api/line.js')).default;
const types = { '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.html': 'text/html' };

createServer(async (req, res) => {
  const u = new URL(req.url, 'http://local');
  const m = u.pathname.match(/^\/l\/([^/]+)$/);
  if (m) { req.url = `/api/line-page?t=${encodeURIComponent(m[1])}`; return page(req, res); }
  if (u.pathname === '/api/line') return api(req, res);
  try {
    const f = join(root, 'src', u.pathname.replace(/\.\./g, ''));
    const body = await readFile(f);
    res.setHeader('Content-Type', types[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream');
    res.end(body);
  } catch { res.statusCode = 404; res.end('not found'); }
}).listen(4317, () => {
  console.log(`friend: http://localhost:4317/l/${process.env.TRUDAZE_LINE_DEV_FRIEND_TOKEN}`);
  console.log(`owner:  http://localhost:4317/l/${process.env.TRUDAZE_LINE_DEV_OWNER_TOKEN}`);
});
