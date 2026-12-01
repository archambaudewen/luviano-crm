// Importe les chiffres OnlyFans depuis l'API Infloww (lecture seule) et les enregistre dans daily_stats.
// Appelé par la base (pg_net) avec la clé interne : la clé Infloww reste dans la base.
const SUPA = 'https://frrxlyvojrzphjkyimuk.supabase.co';
const PUB = 'sb_publishable_PfWYm02hxyl97_FipUKTGw_UwZE3J-Z';
const API = 'https://openapi.infloww.com';

async function rpc(name, args) {
  const r = await fetch(`${SUPA}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: PUB, Authorization: `Bearer ${PUB}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${name}: ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : null;
}

function mk(job) {
  return async function get(path, params) {
    const u = new URL(API + path);
    for (const [k, v] of Object.entries(params || {})) {
      if (Array.isArray(v)) v.forEach(x => u.searchParams.append(k, x)); else if (v != null) u.searchParams.set(k, v);
    }
    const r = await fetch(u, { headers: { Authorization: job.key, 'x-oid': job.oid || '' } });
    const t = await r.text();
    if (!r.ok) {
      let msg = t.slice(0, 200);
      try { msg = JSON.parse(t).errorMessage || msg; } catch {}
      throw new Error(`Infloww ${r.status} (${path}) : ${msg}`);
    }
    return JSON.parse(t);
  };
}

async function all(get, path, params, max = 200) {
  let cursor, out = [], i = 0, platformCode;
  do {
    const j = await get(path, { ...params, limit: 100, cursor });
    const d = j.data || {};
    out = out.concat(d.list || []);
    cursor = j.cursor ?? d.cursor; platformCode = platformCode || d.platformCode;
    if (!(j.hasMore ?? d.hasMore)) break;
  } while (cursor && ++i < max);
  return out;
}

const cents = v => (Number(v) || 0) / 100;
const day = ms => new Date(Number(ms) || ms).toISOString().slice(0, 10);

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST seulement' }); return; }
  const key = req.headers['x-radar-key'];
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  if (!key) { res.status(400).json({ error: 'clé manquante' }); return; }
  let job;
  try { job = await rpc('infloww_job', { p_key: key }); } catch { res.status(401).json({ error: 'refusé' }); return; }
  if (!job?.key) { res.status(200).json({ ok: false, error: 'Pas de clé Infloww' }); return; }
  const get = mk(job);
  const from = String(body.from || '').slice(0, 10), to = String(body.to || '').slice(0, 10);
  try {
    const creators = await all(get, '/v1/creators', { platformCode: 'OnlyFans' }, 20);
    const days = {};
    const slot = (cid, d) => (days[cid + '|' + d] ||= { creator_id: String(cid), date: d, gross: 0, net: 0, subs: 0, ppv: 0, tips: 0, other: 0 });
    for (const c of creators) {
      const cid = c.id;
      // Transactions (montants en cents) : regroupées par jour UTC
      const tx = await all(get, '/v1/transactions', { platformCode: 'OnlyFans', creatorId: cid, startTime: from + 'T00:00:00Z', endTime: to + 'T23:59:59Z' });
      for (const t of tx) {
        if (t.status === 'undo') continue;
        const s = slot(cid, day(t.createdTime)); const g = cents(t.amount), n = cents(t.net);
        s.gross += g; s.net += n;
        const ty = String(t.type || '').toLowerCase();
        if (ty.includes('subscription')) s.subs += g; else if (ty === 'messages') s.ppv += g; else if (ty === 'tips') s.tips += g; else s.other += g;
      }
      // Rapports journaliers : nouveaux abonnés, renouvellements, fans actifs et expirés (on tolère qu'ils manquent)
      try {
        const subs = await all(get, '/v1/creator-report/fans/subscriber-count', { platformCode: 'OnlyFans', creatorIds: [cid], startTime: from, endTime: to }, 10);
        for (const r of subs) { const s = slot(cid, r.date); s.new_subs = r.newSubscribers; s.renewals = r.subscriberRenewals; }
        const fans = await all(get, '/v1/creator-report/fans/count', { platformCode: 'OnlyFans', creatorIds: [cid], startTime: from, endTime: to }, 10);
        for (const r of fans) { const s = slot(cid, r.date); s.active = r.activeFans; s.expired = r.expiredFans; }
      } catch {}
    }
    const rows = Object.values(days).map(r => ({ ...r, gross: +r.gross.toFixed(2), net: +r.net.toFixed(2), subs: +r.subs.toFixed(2), ppv: +r.ppv.toFixed(2), tips: +r.tips.toFixed(2), other: +r.other.toFixed(2) }));
    const out = await rpc('infloww_ingest', { p_key: key, p_creators: creators, p_days: rows, p_error: null });
    res.status(200).json({ ok: true, creators: creators.length, ...out });
  } catch (e) {
    const msg = String(e.message || e).slice(0, 300);
    try { await rpc('infloww_ingest', { p_key: key, p_creators: [], p_days: [], p_error: msg }); } catch {}
    res.status(200).json({ ok: false, error: msg });
  }
}
