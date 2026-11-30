import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { sb, rows, fmtNum, safeUrl } from '../lib/sb.js';
import { Icon, Tabs, ModelChips, Pill, Empty, useToast } from '../ui.jsx';

const TABS = [['videos', 'Vidéos'], ['comptes', 'Comptes suivis'], ['reglages', 'Réglages']];

export default function Radar({ models, me, sub }) {
  const tab = TABS.some(t => t[0] === sub) ? sub : 'videos';
  const [accs, setAccs] = useState(null);
  const [reels, setReels] = useState([]);
  const [settings, setSettings] = useState({});
  const [hasToken, setHasToken] = useState(false);
  const [mid, setMid] = useState(null);
  const [toast, say] = useToast();

  const load = useCallback(async () => {
    try {
      const [a, r, s, t] = await Promise.all([
        rows(sb.from('ref_accounts').select('*').order('handle')),
        rows(sb.from('ref_reels').select('id,ref_account_id,platform,handle,url,thumb,caption,posted_at,duration,views,views_prev,likes,comments,ratio,first_seen,last_seen').eq('hidden', false).order('posted_at', { ascending: false }).limit(1500)),
        rows(sb.from('agency_settings').select('value').eq('key', 'radar')),
        sb.rpc('radar_has_token')
      ]);
      setAccs(a); setReels(r); setSettings(s[0]?.value || {}); setHasToken(!!t.data);
    } catch (e) { say('Erreur : ' + e.message); }
  }, [say]);
  useEffect(() => { load(); }, [load]);

  async function refresh(accountId) {
    if (!hasToken) { say('Ajoute d\'abord ta clé Apify dans Réglages.'); return; }
    const { data, error } = await sb.rpc('radar_refresh_now', { p_account: accountId || null });
    if (error) say('Erreur : ' + error.message); else say((data || 0) + ' compte(s) en cours de lecture : reviens dans 1 à 3 minutes.');
  }

  const counts = useMemo(() => { const c = { all: (accs || []).length }; for (const m of models) c[m.id] = (accs || []).filter(a => a.model_id === m.id).length; return c; }, [accs, models]);
  if (!accs) return <div className="skeleton">Chargement du Radar…</div>;
  const myAccs = accs.filter(a => !mid || a.model_id === mid);
  const last = accs.map(a => a.last_read).filter(Boolean).sort().pop();

  return (
    <div className="stack">
      <div className="pagehead">
        <div><h1>Radar</h1><p className="muted">Les vidéos qui cartonnent chez les comptes que tu suis. {accs.length} compte(s) suivi(s){last ? ' · dernière lecture ' + new Date(last).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}.</p></div>
        <div className="toolbar"><button className="btn" onClick={() => refresh(null)}><Icon name="refresh" />Mettre à jour maintenant</button><button className="btn ghost" onClick={load}>Recharger</button></div>
      </div>
      {!hasToken && <div className="alert info">Le Radar a besoin d'une clé Apify pour lire Instagram et TikTok. <a href="#radar/reglages">Ajoute-la dans Réglages</a>.</div>}
      <Tabs tabs={TABS} value={tab} onChange={k => (location.hash = 'radar/' + k)} />
      <ModelChips models={models} value={mid} onChange={setMid} counts={counts} />
      {tab === 'videos' && <Videos reels={reels} accs={myAccs} settings={settings} models={models} />}
      {tab === 'comptes' && <Comptes accs={myAccs} models={models} mid={mid} reels={reels} reload={load} say={say} refresh={refresh} />}
      {tab === 'reglages' && <Reglages settings={settings} hasToken={hasToken} me={me} accs={accs} reload={load} say={say} />}
      {toast}
    </div>
  );
}

function Videos({ reels, accs, settings }) {
  const [period, setPeriod] = useState(14);
  const [sort, setSort] = useState('viral');
  const [dur, setDur] = useState('all');
  const ids = new Set(accs.map(a => a.id));
  const since = Date.now() - period * 864e5;
  const minV = Number(settings.min_views || 0), minL = Number(settings.min_likes || 0), minC = Number(settings.min_comments || 0), minEr = Number(settings.min_er || 0);
  const er = r => r.views ? ((Number(r.likes || 0) + Number(r.comments || 0)) / r.views * 100) : 0;
  const okDur = r => dur === 'all' || (dur === 'short' ? (r.duration || 0) <= 15 : dur === 'mid' ? (r.duration > 15 && r.duration <= 45) : r.duration > 45);
  const mine = reels.filter(r => ids.has(r.ref_account_id));
  const list = mine.filter(r => (!r.posted_at || new Date(r.posted_at).getTime() >= since) && okDur(r));
  const gain = r => r.views_prev != null ? r.views - r.views_prev : 0;
  const sorted = [...list].sort((a, b) => sort === 'views' ? (b.views || 0) - (a.views || 0) : sort === 'gain' ? gain(b) - gain(a) : sort === 'recent' ? String(b.posted_at).localeCompare(String(a.posted_at)) : ((b.ratio || 0) >= 3) - ((a.ratio || 0) >= 3) || (b.ratio || 0) - (a.ratio || 0));
  const growing = mine.filter(r => gain(r) > 0).sort((a, b) => gain(b) - gain(a)).slice(0, 4);
  const winners = {}; for (const r of mine.filter(r => (r.views || 0) >= minV && (r.likes || 0) >= minL && (r.comments || 0) >= minC && er(r) >= minEr).sort((a, b) => b.views - a.views)) { const k = r.ref_account_id; (winners[k] = winners[k] || []).length < 5 && winners[k].push(r); }
  const winList = Object.values(winners).flat().sort((a, b) => b.views - a.views).slice(0, 10);

  if (!accs.length) return <Empty title="Aucun compte suivi">Ajoute 3 à 5 comptes de la même niche que ta créatrice dans « Comptes suivis ».</Empty>;
  if (!mine.length) return <Empty title="Pas encore de vidéos">Clique « Mettre à jour maintenant » : la première lecture prend 1 à 3 minutes par compte.</Empty>;
  return (
    <>
      {growing.length > 0 && <section><h2 className="sect">En forte croissance</h2><div className="vgrid">{growing.map(r => <VCard key={r.id} r={r} er={er(r)} badge={'+' + fmtNum(gain(r)) + ' vues depuis la dernière lecture'} />)}</div></section>}
      {winList.length > 0 && <section><h2 className="sect">Winners <small className="muted">les 5 meilleures par compte, au-dessus de tes seuils</small></h2><div className="vgrid">{winList.map(r => <VCard key={r.id} r={r} er={er(r)} />)}</div></section>}
      <section>
        <div className="toolbar wrap"><h2 className="sect">Toutes les vidéos <small className="muted">{sorted.length}</small></h2><span className="grow" />
          <div className="seg">{[['viral', 'Virales d\'abord'], ['views', 'Vues totales'], ['gain', 'Vues gagnées'], ['recent', 'Récentes']].map(([k, l]) => <button key={k} className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>{l}</button>)}</div>
          <div className="seg">{[7, 14, 30, 90].map(p => <button key={p} className={period === p ? 'on' : ''} onClick={() => setPeriod(p)}>{p} j</button>)}</div>
          <select value={dur} onChange={e => setDur(e.target.value)} aria-label="Durée"><option value="all">Toutes durées</option><option value="short">≤ 15 s</option><option value="mid">15 à 45 s</option><option value="long">&gt; 45 s</option></select>
        </div>
        <div className="vgrid">{sorted.slice(0, 120).map(r => <VCard key={r.id} r={r} er={er(r)} />)}</div>
      </section>
    </>
  );
}

function VCard({ r, er, badge }) {
  const url = safeUrl(r.url);
  function refaire() {
    sessionStorage.setItem('refaire_pick', JSON.stringify({ id: r.id, handle: r.handle, url: r.url, thumb: r.thumb, views: r.views, caption: r.caption }));
    location.hash = 'contenu/refaire';
  }
  return (
    <article className="vcard">
      <div className="vthumb">
        {r.thumb ? <img src={r.thumb} alt="" loading="lazy" /> : <div className="thumbph"><Icon name="play" /></div>}
        {badge ? <span className="vbadge"><Icon name="trend" size={14} />{badge}</span> : r.ratio >= 3 ? <span className="vbadge"><Icon name="trend" size={14} />×{Number(r.ratio).toFixed(1)} ses vues habituelles</span> : null}
        <div className="vstats"><span><Icon name="eye" size={14} />{fmtNum(r.views)}</span><span><Icon name="heart" size={14} />{fmtNum(r.likes)}</span><span><Icon name="chat" size={14} />{fmtNum(r.comments)}</span><span>ER {er.toFixed(2).replace('.', ',')} %</span></div>
      </div>
      <div className="vbody">
        <b>@{r.handle} <Pill c="dark">{r.platform === 'tiktok' ? 'TikTok' : 'IG'}</Pill></b>
        <small className="muted">{r.posted_at ? 'Posté le ' + new Date(r.posted_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : ''}{r.duration ? ' · ' + Math.round(r.duration) + ' s' : ''}{r.ratio ? ' · ×' + Number(r.ratio).toFixed(1) : ''}</small>
        {r.caption && <small className="clip">{r.caption}</small>}
        <div className="acts"><button className="btn sm primary" onClick={refaire}><Icon name="plus" />Faire refaire</button>{url && <a className="btn sm ghost" href={url} target="_blank" rel="noopener">Ouvrir</a>}</div>
      </div>
    </article>
  );
}

function Comptes({ accs, models, mid, reels, reload, say, refresh }) {
  const [h, setH] = useState(''); const [pf, setPf] = useState('instagram'); const [m, setM] = useState(mid || models[0]?.id || '');
  useEffect(() => { if (mid) setM(mid); }, [mid]);
  async function add() {
    const handle = h.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?(instagram|tiktok)\.com\/@?/, '').replace(/\/.*$/, '');
    if (!handle) return;
    const { error } = await sb.from('ref_accounts').insert({ model_id: m || null, platform: pf, handle });
    if (error) say(/duplicate/i.test(error.message) ? 'Ce compte est déjà suivi pour elle.' : 'Erreur : ' + error.message); else { setH(''); say('Compte ajouté : lance « Relire » pour charger ses vidéos.'); reload(); }
  }
  async function del(a) { const { error } = await sb.from('ref_accounts').delete().eq('id', a.id); if (error) say('Erreur : ' + error.message); else { say('Compte retiré.'); reload(); } }
  return (
    <section className="card">
      <div className="cardhead"><h2>Comptes de référence</h2><span className="muted">Même style, même niche, rattachés à la bonne créatrice.</span></div>
      <div className="toolbar wrap"><select value={m} onChange={e => setM(e.target.value)} aria-label="Créatrice">{models.map(x => <option key={x.id} value={x.id}>{x.stage_name}</option>)}</select><select value={pf} onChange={e => setPf(e.target.value)} aria-label="Plateforme"><option value="instagram">Instagram</option><option value="tiktok">TikTok</option></select><input className="grow" placeholder="pseudo ou lien du profil" value={h} onChange={e => setH(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} /><button className="btn primary" onClick={add}><Icon name="plus" />Suivre</button></div>
      {accs.length ? <div className="table">
        <div className="tr th"><span>Compte</span><span>Créatrice</span><span>Vues habituelles</span><span>Dernière lecture</span><span /></div>
        {accs.map(a => <div className="tr" key={a.id}>
          <span><b>@{a.handle}</b> <Pill c="dark">{a.platform === 'tiktok' ? 'TikTok' : 'IG'}</Pill><small className="muted"> {reels.filter(r => r.ref_account_id === a.id).length} vidéos</small>{a.last_error && <small className="warn">Erreur : {a.last_error}</small>}</span>
          <span>{models.find(x => x.id === a.model_id)?.stage_name || '—'}</span>
          <span className="num">{a.avg_views ? fmtNum(a.avg_views) : '—'}</span>
          <span className="muted">{a.last_read ? new Date(a.last_read).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Jamais'}</span>
          <span className="acts"><button className="btn sm ghost" onClick={() => refresh(a.id)}><Icon name="refresh" />Relire</button><button className="iconbtn" title="Ne plus suivre" onClick={() => del(a)}><Icon name="trash" /></button></span>
        </div>)}
      </div> : <Empty title="Aucun compte suivi pour cette créatrice" />}
    </section>
  );
}

function Reglages({ settings, hasToken, me, accs, reload, say }) {
  const [s, setS] = useState({ min_views: 2000, min_likes: 0, min_comments: 0, min_er: 0, per_account: 12, ...settings });
  const [tok, setTok] = useState('');
  useEffect(() => setS(x => ({ ...x, ...settings })), [settings]);
  async function save() {
    const v = { ...settings, min_views: +s.min_views || 0, min_likes: +s.min_likes || 0, min_comments: +s.min_comments || 0, min_er: +s.min_er || 0, per_account: Math.min(50, Math.max(3, +s.per_account || 12)) };
    const { error } = await sb.from('agency_settings').update({ value: v }).eq('key', 'radar');
    if (error) say('Erreur : ' + error.message); else { say('Seuils enregistrés.'); reload(); }
  }
  async function saveTok(clear) {
    const { error } = await sb.rpc('radar_set_token', { p_token: clear ? '' : tok });
    if (error) say('Erreur : ' + error.message); else { setTok(''); say(clear ? 'Clé retirée.' : 'Clé Apify enregistrée.'); reload(); }
  }
  const per = Math.min(50, Math.max(3, +s.per_account || 12));
  const monthly = accs.length * per * 30 * 0.0026;
  return (
    <div className="two">
      <section className="card">
        <div className="cardhead"><h2>Réglages des winners</h2></div>
        <p className="muted small">Les 5 Reels les plus vus par compte, gardés tant qu'aucun ne fait mieux.</p>
        <div className="form4">
          {[['min_views', 'Vues minimum'], ['min_likes', 'Likes minimum'], ['min_comments', 'Commentaires minimum'], ['min_er', 'Engagement minimum en %']].map(([k, l]) => <div key={k}><label htmlFor={k}>{l}</label><input id={k} type="number" min="0" value={s[k]} onChange={e => setS({ ...s, [k]: e.target.value })} /></div>)}
        </div>
        <label htmlFor="pa">Vidéos relues par compte à chaque passage</label><input id="pa" type="number" min="3" max="50" value={s.per_account} onChange={e => setS({ ...s, per_account: e.target.value })} />
        <div className="toolbar end"><button className="btn primary" onClick={save}>Enregistrer les seuils</button></div>
      </section>
      <section className="card">
        <div className="cardhead"><h2>Lecture Instagram et TikTok</h2>{hasToken ? <Pill c="green">Clé Apify active</Pill> : <Pill c="red">Pas de clé</Pill>}</div>
        <p className="small">Chaque matin à 6 h (heure de Saïgon), le Radar relit les {per} dernières vidéos de chaque compte suivi. Coût estimé chez Apify : <b>{monthly.toFixed(2).replace('.', ',')} $ par mois</b> pour {accs.length} compte(s) (environ 2,6 $ pour 1 000 vidéos lues).</p>
        {me?.role === 'owner' ? <>
          <label htmlFor="tok">Ta clé API Apify (Apify → Settings → API &amp; Integrations)</label>
          <input id="tok" type="password" autoComplete="off" value={tok} onChange={e => setTok(e.target.value)} placeholder={hasToken ? 'Une clé est déjà enregistrée : colle-en une nouvelle pour la remplacer' : 'apify_api_…'} />
          <div className="toolbar end">{hasToken && <button className="btn ghost danger" onClick={() => saveTok(true)}>Retirer la clé</button>}<button className="btn primary" disabled={!tok.trim()} onClick={() => saveTok(false)}>Enregistrer la clé</button></div>
          <p className="muted small">La clé reste dans ta base : la page ne peut plus la relire après l'enregistrement.</p>
        </> : <p className="muted">Seul le propriétaire peut changer la clé.</p>}
      </section>
    </div>
  );
}
