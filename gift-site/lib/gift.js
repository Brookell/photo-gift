import { randomBytes } from 'node:crypto';
import page from './page.js';

const MAX = 4_000_000, ID = /^[A-Za-z0-9_-]{16}$/;
const json = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const text = (v, n) => typeof v === 'string' ? [...v].slice(0, n).join('') : '';
const num = (v, a, b, d) => Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d;
const int = v => Number.isInteger(v) && v >= 0 && v < 200 ? v : 0;

// Only a real picture is kept: the declared type has to match the first bytes.
const photo = u => {
  const m = typeof u === 'string' && /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(u);
  if (!m) return '';
  const b = Buffer.from(m[2].slice(0, 32), 'base64');
  const ok = { jpeg: b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff, png: b.toString('latin1', 1, 4) === 'PNG', webp: b.toString('latin1', 8, 12) === 'WEBP' }[m[1]];
  return ok ? u : '';
};
const own = o => o.paper === 'own' && typeof o.wrap === 'string' && o.wrap.length < 900_000 ? photo(o.wrap) : '';
const tidy = o => ({
  fmt: int(o.fmt), z: num(o.z, 1, 3, 1), ox: num(o.ox, 0, 1, .5), oy: num(o.oy, 0, 1, .5), cap: text(o.cap, 22),
  frame: int(o.frame), mat: int(o.mat), paper: own(o) ? 'own' : int(o.paper), pz: num(o.pz, 1, 6, 1), tie: int(o.tie), rib: int(o.rib), rp: o.rp ? 1 : 0, v: 2,
  lang: o.lang === 'en' ? 'en' : 'zh', to: text(o.to, 10), msg: text(o.msg, 200),
  st: (Array.isArray(o.st) ? o.st : []).slice(0, 24).filter(s => Array.isArray(s) && s.length === 4 && s.every(Number.isFinite)),
  photo: photo(o.photo),
  ...(own(o) && { wrap: o.wrap }),
});

export async function save(req, store) {
  const from = req.headers.get('origin');
  if (from && new URL(from).host !== (req.headers.get('x-forwarded-host') || req.headers.get('host'))) return json(403, { error: 'origin' });
  if (Number(req.headers.get('content-length')) > MAX) return json(413, { error: 'size' });
  let o;
  try { const t = await req.text(); if (t.length > MAX) return json(413, { error: 'size' }); o = JSON.parse(t); } catch { return json(400, { error: 'json' }); }
  if (!o || typeof o !== 'object') return json(400, { error: 'json' });
  const gift = tidy(o);
  if (!gift.photo) return json(400, { error: 'photo' });
  const id = randomBytes(12).toString('base64url');
  try { await store.put(id, JSON.stringify(gift)); } catch (e) { console.error('put', e); return json(503, { error: 'store' }); }
  return json(201, { id });
}

const esc = t => t.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const html = (status, body) => new Response(body, { status, headers: {
  'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-cache', 'x-robots-tag': 'noindex, nofollow',
  'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY' } });
const note = (a, b, en) => `<!DOCTYPE html><html lang="${en ? 'en' : 'zh-CN'}"><head><meta charset="utf-8"><title>${a}</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:18px;padding:30px;box-sizing:border-box;text-align:center;background:#e9e4d6;color:#5a3a34;font:600 20px/1.6 "Courier New","Cutive Mono",Courier,"Songti SC","STSong","SimSun","Noto Serif CJK SC",serif}p{margin:0}a{color:#c23853}</style></head><body><p>${a}</p>${b}</body></html>`;

export async function open(req, store) {
  const u = new URL(req.url, 'http://x'), id = u.searchParams.get('id') || u.pathname.split('/').pop();
  const al = req.headers.get('accept-language') || '', en = !!al && !/zh/i.test(al);
  const lost = () => html(404, en ? note('This gift could not be found', '<a href="/">Wrap one yourself</a>', 1) : note('没有找到这份礼物', '<a href="/">自己包一份</a>'));
  if (!ID.test(id)) return lost();
  let raw;
  try { raw = await store.get(id); } catch (e) { console.error('get', e); return html(503, en ? note('This gift won\'t open just now. Please try again soon.', '', 1) : note('礼物暂时打不开，过一会儿再试', '')); }
  if (!raw) return lost();
  const g = JSON.parse(raw), to = g.to.trim(), eng = g.lang === 'en', tap = eng ? 'Tap to open it' : '点开就能拆',
    name = esc(eng ? `A gift for ${to || 'you'}` : to ? `给${to}的礼物` : '送你一份礼物');
  return html(200, page
    .replace('<title>包一张照片送你</title>', () => `<title>${name}</title>`)
    .replace(/<meta property="og:title"[^>]*>/, () => `<meta property="og:title" content="${name}">`)
    .replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${tap}">`)
    .replace('/share.jpg">', '/share-gift.jpg">')
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${tap}">`)
    .replace('<script id="gift" type="application/json"></script>', () => `<script id="gift" type="application/json">${raw.replace(/</g, '\\u003c')}</script>`));
}
