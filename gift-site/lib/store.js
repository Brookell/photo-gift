import { put, get } from '@vercel/blob';
const at = id => `gifts/${id}.json`, DAYS = 'stats/days.json';
const read = async p => { const r = await get(p, { access: 'private' }); return r?.statusCode === 200 ? new Response(r.stream).text() : null; };
export default {
  put: (id, body) => put(at(id), body, { access: 'private', contentType: 'application/json' }),
  get: id => read(at(id)),
  days: () => read(DAYS),
  keepDays: body => put(DAYS, body, { access: 'private', contentType: 'application/json', allowOverwrite: true }),
};
