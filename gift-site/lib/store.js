import { put, get } from '@vercel/blob';
const at = id => `gifts/${id}.json`;
export default {
  put: (id, body) => put(at(id), body, { access: 'private', contentType: 'application/json' }),
  async get(id) { const r = await get(at(id), { access: 'private' }); return r?.statusCode === 200 ? new Response(r.stream).text() : null; },
};
