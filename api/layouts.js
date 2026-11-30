import { put, list, get, del } from '@vercel/blob';
import { createHash } from 'node:crypto';

const TYPES = new Set(['desk','chair','table','megler','fold','round','coffee','stool','lounge','armchair','highback','sofa','bench','rug','screen','shelf','storage','plant','ottoman','planter','arcsofa']);
const MAX_VERSIONS = 300, MAX_BODY = 400000, MAX_ITEMS = 2500;
const hash = k => createHash('sha256').update(String(k)).digest('hex');
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const pathOf = id => `layouts/${id}.json`;
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n * 1000) / 1000)) : null; };

async function readDoc(pathname) {
  const r = await get(pathname, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  try { return JSON.parse(await new Response(r.stream).text()); } catch { return null; }
}
function cleanItems(list) {
  if (!Array.isArray(list) || list.length > MAX_ITEMS) return null;
  const out = [];
  for (const i of list) {
    if (!i || !TYPES.has(i.t)) return null;
    const o = { id: str(i.id, 40), t: i.t, x: num(i.x, -50, 150), y: num(i.y, -50, 150), w: num(i.w, 0.1, 30), h: num(i.h, 0.1, 30), r: num(i.r, -3600, 3600) };
    if ([o.x, o.y, o.w, o.h, o.r].includes(null) || !o.id) return null;
    if (i.label) o.label = str(i.label, 40);
    if (i.g) o.g = str(i.g, 40);
    out.push(o);
  }
  return out;
}

export default {
  async fetch(request) {
    try {
      const url = new URL(request.url);
      const key = request.headers.get('x-owner-key') || '';
      const keyHash = key.length >= 16 ? hash(key) : null;

      if (request.method === 'GET') {
        const { blobs } = await list({ prefix: 'layouts/', limit: 1000 });
        const docs = await Promise.all(blobs.map(b => readDoc(b.pathname).then(d => d && { id: b.pathname.slice(8, -5), d })));
        const versions = docs.filter(Boolean).map(({ id, d }) => ({ id, name: d.name, author: d.author, company: d.company, updatedAt: d.updatedAt, floor: d.floor === '5' ? '5' : '4', items: d.items, mine: !!keyHash && d.keyHash === keyHash }));
        return json({ versions });
      }

      const id = url.searchParams.get('id') || '';
      if (!/^[A-Za-z0-9]{6,40}$/.test(id)) return json({ error: 'bad id' }, 400);
      if (!keyHash) return json({ error: 'missing key' }, 403);
      const existing = await readDoc(pathOf(id));
      if (existing && existing.keyHash !== keyHash) return json({ error: 'not owner' }, 403);

      if (request.method === 'DELETE') {
        if (existing) await del(pathOf(id));
        return json({ ok: true });
      }
      if (request.method === 'PUT') {
        const raw = await request.text();
        if (raw.length > MAX_BODY) return json({ error: 'too large' }, 413);
        let body; try { body = JSON.parse(raw); } catch { return json({ error: 'bad json' }, 400); }
        const items = cleanItems(body.items), name = str(body.name, 60), author = str(body.author, 40), company = str(body.company, 40);
        if (!items || !name || !author) return json({ error: 'invalid' }, 400);
        if (!existing) {
          const { blobs } = await list({ prefix: 'layouts/', limit: 1000 });
          if (blobs.length >= MAX_VERSIONS) return json({ error: 'full' }, 409);
        }
        const floor = String(body.floor) === '5' ? '5' : '4';
        const doc = { name, author, company, floor, items, updatedAt: new Date().toISOString(), keyHash };
        await put(pathOf(id), JSON.stringify(doc), { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json' });
        return json({ ok: true });
      }
      return json({ error: 'method' }, 405);
    } catch (e) {
      console.error(e);
      return json({ error: 'server' }, 500);
    }
  },
};
