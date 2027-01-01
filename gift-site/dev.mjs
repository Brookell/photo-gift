// Local copy of the site; gifts are kept in .gifts/ in place of Vercel Blob.
import http from 'node:http';
import { mkdirSync, promises as fs } from 'node:fs';
import { save, open } from './lib/gift.js';
import { stats } from './lib/stats.js';
import page from './lib/page.js';
const dir = new URL('.gifts/', import.meta.url); mkdirSync(dir, { recursive: true });
const store = { put: (id, b) => fs.writeFile(new URL(id, dir), b), get: id => fs.readFile(new URL(id, dir), 'utf8').catch(() => null), days: () => fs.readFile(new URL('stats-days', dir), 'utf8').catch(() => null), keepDays: b => fs.writeFile(new URL('stats-days', dir), b) };
http.createServer(async (q, s) => {
  const p = new URL(q.url, 'http://x').pathname, body = q.method === 'POST' ? Buffer.concat(await q.toArray()) : undefined;
  const req = new Request('http://' + q.headers.host + q.url, { method: q.method, headers: q.headers, body });
  const r = p === '/api/gift' && q.method === 'POST' ? await save(req, store) : p.startsWith('/g/') ? await open(req, store) : p === '/stats' ? await stats(req, store) : p === '/' ? new Response(page, { headers: { 'content-type': 'text/html; charset=utf-8' } }) : /^\/share(-gift)?\.jpg$/.test(p) ? new Response(await fs.readFile(new URL('public' + p, import.meta.url)), { headers: { 'content-type': 'image/jpeg' } }) : new Response('', { status: 404 });
  s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(Buffer.from(await r.arrayBuffer()));
}).listen(5190, '127.0.0.1');
