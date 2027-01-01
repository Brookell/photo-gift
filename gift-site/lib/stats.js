// The owner's numbers, behind a password. STATS_PASSWORD and STATS_TOKEN are set in the Vercel project, never here.
import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import page from './stats-page.js';

const DAY = 864e5, BIRTH = '2026-12-25', KEEP = 90 * DAY, PATHS = ['/', '/made', '/gift', '/unwrapped'];
const iso = t => new Date(t).toISOString().slice(0, 10), later = (a, b) => a > b ? a : b;
const HEAD = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'same-origin', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY' };
const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; form-action 'self'; base-uri 'none'";
const html = (status, view, more = {}) => new Response(page.replace('data-view=""', `data-view="${view}"`), { status, headers: { ...HEAD, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP, ...more } });
const json = (status, body) => Response.json(body, { status, headers: HEAD });

// a signed-in browser holds the date its visit ends and a signature; a new password makes every old one worthless
let known = '', key;
const keyOf = pw => { if (pw !== known) { key = scryptSync(pw, 'photo-gift stats', 32); known = pw; } return key; };
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);
const sign = (t, pw) => createHmac('sha256', keyOf(pw)).update(String(t)).digest('base64url');
const signedIn = (req, pw) => {
  const m = /(?:^|;\s*)stats=(\d{13})\.([\w-]{43})(?:;|$)/.exec(req.headers.get('cookie') || '');
  return !!m && +m[1] > Date.now() && same(Buffer.from(m[2]), Buffer.from(sign(m[1], pw)));
};

const ask = async (env, by, since) => {
  const q = new URLSearchParams({ projectId: env.VERCEL_PROJECT_ID, since: since + 'T00:00:00.000Z', until: new Date().toISOString(), limit: '100' });
  for (const b of by) q.append('by', b);
  const r = await fetch('https://api.vercel.com/v1/query/web-analytics/visits/aggregate?' + q, { headers: { authorization: 'Bearer ' + env.STATS_TOKEN }, signal: AbortSignal.timeout(15e3) });
  if (!r.ok) { const e = new Error('analytics ' + r.status); e.status = r.status; throw e; }
  return (await r.json()).data;
};
// a day only ever grows, so the larger count is the right one
const merge = (a, b) => { const o = { ...a }; for (const [d, x] of Object.entries(b)) if (d >= BIRTH && (!o[d] || x.all[1] >= o[d].all[1])) o[d] = x; return o; };

let past, cache = {};
async function numbers(span, env, store) {
  const now = Date.now(), hit = cache[span];
  if (hit && now - hit.at < 6e4) return hit;
  // only the last month can be asked for; finished days are kept in one small file, written about once a day
  const today = iso(now), month = later(BIRTH, iso(now - 29 * DAY)), start = span === 'day' ? today : span === 'week' ? later(month, iso(now - 6 * DAY)) : month;
  const lists = ['referrerHostname', 'country', 'deviceType'];
  const [paths, all, ...rest] = await Promise.all([ask(env, ['day', 'requestPath'], month), ask(env, ['day'], month), ...lists.map(b => ask(env, [b], start))]);
  const live = {}, two = x => [+x.visitors || 0, +x.pageviews || 0];
  for (const x of all) live[x.timestamp.slice(0, 10)] = { all: two(x) };
  for (const x of paths) { const d = live[x.timestamp.slice(0, 10)]; if (d && PATHS.includes(x.requestPath)) d[x.requestPath] = two(x); }
  let read = !!past;
  if (!past) try { past = JSON.parse(await store.days() || '{}'); read = true; } catch (e) { console.error('stats read', e); }
  const done = Object.fromEntries(Object.entries(live).filter(([d]) => d < today)), kept = merge(past || {}, done);
  // never written over an answer that was not read
  if (read && JSON.stringify(kept) !== JSON.stringify(past)) try { await store.keepDays(JSON.stringify(kept)); past = kept; } catch (e) { console.error('stats keep', e); }
  const [ref, land, dev] = rest.map((r, i) => r.map(x => [x[lists[i]] ?? '', +x.visitors || 0]));
  return cache[span] = { at: now, days: merge(kept, live), parts: { ref, land, dev } };
}

export async function stats(req, store, env = process.env) {
  const u = new URL(req.url, 'http://x'), pw = env.STATS_PASSWORD || '', secure = req.headers.get('x-forwarded-proto') === 'https' ? '; Secure' : '', cookie = (v, age) => ({ 'set-cookie': `stats=${v}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Lax${secure}` });
  if (!pw || !env.STATS_TOKEN) return html(503, 'unset');
  if (pw.length < 10) return html(503, 'short');
  if (req.method === 'POST') {
    const from = req.headers.get('origin');
    if (from && from !== 'null' && new URL(from).host !== (req.headers.get('x-forwarded-host') || req.headers.get('host'))) return html(403, 'enter');
    if (Number(req.headers.get('content-length')) > 2000) return html(413, 'enter');
    const f = new URLSearchParams(await req.text());
    if (f.has('leave')) return new Response(null, { status: 303, headers: { ...HEAD, location: '/stats', ...cookie('', 0) } });
    if (!same(scryptSync((f.get('password') || '').slice(0, 500), 'photo-gift stats', 32), keyOf(pw))) { await new Promise(r => setTimeout(r, 900)); return html(401, 'wrong'); }
    const t = Date.now() + KEEP;
    return new Response(null, { status: 303, headers: { ...HEAD, location: '/stats', ...cookie(`${t}.${sign(t, pw)}`, KEEP / 1000) } });
  }
  const ok = signedIn(req, pw), span = u.searchParams.get('span');
  if (span === null) return html(200, ok ? 'numbers' : 'enter');
  if (!ok) return json(401, { error: 'enter' });
  if (!['all', 'week', 'day'].includes(span)) return json(400, { error: 'span' });
  try { return json(200, await numbers(span, env, store)); }
  catch (e) { console.error('stats', e.message); return json(502, { error: e.status === 401 || e.status === 403 ? 'token' : 'busy' }); }
}
