// Relit un compte de référence via Apify et enregistre ses vidéos dans Supabase.
// Appelé par la base (pg_net) avec la clé interne du Radar : aucune clé n'est stockée ici.
const SUPA = 'https://frrxlyvojrzphjkyimuk.supabase.co';
const PUB = 'sb_publishable_PfWYm02hxyl97_FipUKTGw_UwZE3J-Z';

async function rpc(name, args) {
  const r = await fetch(`${SUPA}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: PUB, Authorization: `Bearer ${PUB}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${name}: ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : null;
}

async function thumbData(url) {
  if (!url || !/^https:\/\//.test(url)) return null;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!r.ok) return null;
    const type = r.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 180000) return null; // trop lourde pour être gardée
    return `data:${type.split(';')[0]};base64,${buf.toString('base64')}`;
  } catch { return null; }
}

async function apify(actor, token, input) {
  const r = await fetch(`https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items?timeout=240&clean=true`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(input)
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`Apify ${r.status}: ${t.slice(0, 200)}`);
  return JSON.parse(t);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST seulement' }); return; }
  const key = req.headers['x-radar-key'];
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const account = body.account;
  if (key && body.balance) {
    // Solde Apify : lu ici avec la clé gardée dans la base, jamais envoyée au navigateur
    try {
      const anyAcc = await rpc('radar_any_job', { p_key: key });
      if (!anyAcc?.token) { res.status(200).json({ ok: false }); return; }
      const r = await fetch('https://api.apify.com/v2/users/me/limits', { headers: { Authorization: `Bearer ${anyAcc.token}` } });
      const j = await r.json();
      const used = Number(j?.data?.current?.monthlyUsageUsd ?? 0), max = Number(j?.data?.limits?.maxMonthlyUsageUsd ?? 0);
      await rpc('radar_set_balance', { p_key: key, p_value: { used, max, left: Math.max(0, max - used) } });
      res.status(200).json({ ok: true });
    } catch (e) { res.status(200).json({ ok: false, error: String(e.message || e).slice(0, 200) }); }
    return;
  }
  const mapProfile = (x, term) => {
    const posts = (x.latestPosts || []).map(p => p.timestamp).filter(Boolean).sort();
    return {
      handle: x.username, followers: x.followersCount ?? null, following: x.followsCount ?? null, posts: x.postsCount ?? null,
      bio: x.biography || '', external_url: x.externalUrl || (x.externalUrls && x.externalUrls[0] && x.externalUrls[0].url) || null,
      verified: !!x.verified, private: !!x.private, business: !!x.isBusinessAccount, last_post_at: posts.length ? posts[posts.length - 1] : null, term: term || null
    };
  };
  if (key && body.eventType && body.resource && body.resource.defaultDatasetId) {
    // Retour d'Apify quand une recherche Instagram est terminée : on lit les résultats et on les enregistre
    try {
      const anyAcc = await rpc('radar_any_job', { p_key: key });
      const r = await fetch(`https://api.apify.com/v2/datasets/${body.resource.defaultDatasetId}/items?clean=true`, { headers: { Authorization: `Bearer ${anyAcc.token}` } });
      const out = await r.json();
      const term = (req.query && req.query.term) || 'recherche';
      const items = (Array.isArray(out) ? out : []).filter(x => x && x.username && !x.error).map(x => mapProfile(x, term));
      const saved = await rpc('radar_profiles_ingest', { p_key: key, p_items: items, p_asked: [] });
      res.status(200).json({ ok: true, saved });
    } catch (e) { res.status(200).json({ ok: false, error: String(e.message || e).slice(0, 200) }); }
    return;
  }
  if (key && Array.isArray(body.search)) {
    // Recherche de comptes Instagram par mot-clé (pour Léa) : lancée chez Apify, qui nous rappelle quand c'est fini
    const terms = body.search.map(t => String(t).slice(0, 60)).filter(Boolean).slice(0, 5);
    try {
      const anyAcc = await rpc('radar_any_job', { p_key: key });
      if (!anyAcc?.token || !terms.length) { res.status(200).json({ ok: false }); return; }
      const base = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host);
      const runs = [];
      for (const term of terms) {
        const hook = [{ eventTypes: ['ACTOR.RUN.SUCCEEDED'], requestUrl: `${base}/api/radar?term=${encodeURIComponent(term)}`, headersTemplate: JSON.stringify({ 'x-radar-key': key }) }];
        const r = await fetch(`https://api.apify.com/v2/acts/apify~instagram-search-scraper/runs?webhooks=${Buffer.from(JSON.stringify(hook)).toString('base64')}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anyAcc.token}` },
          body: JSON.stringify({ search: term, searchType: 'user', searchLimit: 30 })
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(`Apify ${r.status}: ${JSON.stringify(j).slice(0, 150)}`);
        runs.push(j.data && j.data.id);
      }
      res.status(200).json({ ok: true, started: runs.length });
    } catch (e) { res.status(200).json({ ok: false, error: String(e.message || e).slice(0, 200) }); }
    return;
  }
  if (key && Array.isArray(body.profiles)) {
    // Vérification de profils Instagram pour Léa (recrutement) : abonnés, bio, lien, dernière publication
    const asked = body.profiles.map(h => String(h).toLowerCase().replace(/^@/, '')).filter(h => /^[a-z0-9._]{1,30}$/.test(h)).slice(0, 30);
    try {
      const anyAcc = await rpc('radar_any_job', { p_key: key });
      if (!anyAcc?.token || !asked.length) { res.status(200).json({ ok: false }); return; }
      const out = await apify('apify~instagram-profile-scraper', anyAcc.token, { usernames: asked });
      const items = out.filter(x => x && x.username && !x.error).map(x => {
        const posts = (x.latestPosts || []).map(p => p.timestamp).filter(Boolean).sort();
        return {
          handle: x.username, followers: x.followersCount ?? null, following: x.followsCount ?? null, posts: x.postsCount ?? null,
          bio: x.biography || '', external_url: x.externalUrl || (x.externalUrls && x.externalUrls[0] && x.externalUrls[0].url) || null,
          verified: !!x.verified, private: !!x.private, business: !!x.isBusinessAccount, last_post_at: posts.length ? posts[posts.length - 1] : null
        };
      });
      // Profils « similaires » proposés par Instagram : de nouvelles candidates pour Léa, à vérifier ensuite
      const known = new Set(items.map(i => i.handle.toLowerCase()));
      const related = [];
      for (const x of out) {
        if (!x || !x.username || x.error) continue;
        for (const r of (x.relatedProfiles || [])) {
          const h = String(r.username || '').toLowerCase();
          if (!h || known.has(h) || r.is_verified) continue;
          known.add(h);
          related.push({ handle: h, private: !!r.is_private, verified: false, term: 'related:' + x.username.toLowerCase() });
        }
      }
      const saved = await rpc('radar_profiles_ingest', { p_key: key, p_items: items.concat(related), p_asked: asked });
      res.status(200).json({ ok: true, saved, related: related.length });
    } catch (e) { res.status(200).json({ ok: false, error: String(e.message || e).slice(0, 200) }); }
    return;
  }
  if (!key || !account) { res.status(400).json({ error: 'clé ou compte manquant' }); return; }
  let job;
  try { job = await rpc('radar_get_job', { p_key: key, p_account: account }); }
  catch (e) { res.status(401).json({ error: 'refusé' }); return; }
  const acc = job && job.account;
  if (!acc) { res.status(404).json({ error: 'compte introuvable' }); return; }
  if (!job.token) { await rpc('radar_ingest', { p_key: key, p_account: account, p_items: [], p_error: 'Pas de clé Apify enregistrée' }); res.status(200).json({ ok: false }); return; }
  const n = Math.min(50, Math.max(3, Number(job.settings?.per_account || 12)));
  try {
    let items = [];
    if (body.winners) {
      // Relecture des anciennes vidéos les plus vues : on suit leur croissance
      const urls = (job.winners || []).filter(u => /^https:\/\//.test(u)).slice(0, 8);
      if (!urls.length) { res.status(200).json({ ok: true, saved: 0 }); return; }
      if (acc.platform === 'tiktok') {
        const out = await apify('clockworks~tiktok-scraper', job.token, { postURLs: urls, shouldDownloadVideos: false, shouldDownloadCovers: false });
        items = out.filter(x => x.webVideoUrl).map(x => ({ url: x.webVideoUrl, views: x.playCount ?? null, likes: x.diggCount ?? null, comments: x.commentCount ?? null }));
      } else {
        const out = await apify('apify~instagram-scraper', job.token, { directUrls: urls, resultsType: 'posts', resultsLimit: urls.length });
        items = out.filter(x => x.url || x.shortCode).map(x => ({ url: urls.find(u => x.shortCode && u.includes(x.shortCode)) || x.url, views: x.videoPlayCount ?? x.videoViewCount ?? null, likes: x.likesCount >= 0 ? x.likesCount : null, comments: x.commentsCount ?? null }));
      }
      const saved = await rpc('radar_ingest', { p_key: key, p_account: account, p_items: items });
      res.status(200).json({ ok: true, saved }); return;
    }
    if (acc.platform === 'tiktok') {
      const out = await apify('clockworks~tiktok-scraper', job.token, { profiles: [acc.handle], resultsPerPage: n, shouldDownloadVideos: false, shouldDownloadCovers: false, shouldDownloadSubtitles: false });
      items = out.filter(x => x.webVideoUrl).map(x => ({ url: x.webVideoUrl, caption: x.text || '', posted_at: x.createTimeISO || null, duration: x.videoMeta?.duration ?? null, views: x.playCount ?? null, likes: x.diggCount ?? null, comments: x.commentCount ?? null, original_audio: x.musicMeta ? !!x.musicMeta.musicOriginal : null, cover: x.videoMeta?.coverUrl || x.videoMeta?.originalCoverUrl }));
    } else {
      const out = await apify('apify~instagram-reel-scraper', job.token, { username: [acc.handle], resultsLimit: n });
      if (out[0] && out[0].error) throw new Error(out[0].errorDescription || out[0].error);
      items = out.filter(x => x.url || x.shortCode).map(x => ({ url: x.url || `https://www.instagram.com/reel/${x.shortCode}/`, caption: x.caption || '', posted_at: x.timestamp || null, duration: x.videoDuration ?? null, views: x.videoPlayCount ?? x.videoViewCount ?? null, likes: x.likesCount >= 0 ? x.likesCount : null, comments: x.commentsCount ?? null, original_audio: x.musicInfo ? !!x.musicInfo.uses_original_audio : null, cover: x.displayUrl }));
    }
    for (const it of items) { it.thumb = await thumbData(it.cover); delete it.cover; }
    const saved = await rpc('radar_ingest', { p_key: key, p_account: account, p_items: items });
    res.status(200).json({ ok: true, saved });
  } catch (e) {
    try { await rpc('radar_ingest', { p_key: key, p_account: account, p_items: [], p_error: String(e.message || e) }); } catch {}
    res.status(200).json({ ok: false, error: String(e.message || e).slice(0, 200) });
  }
}
