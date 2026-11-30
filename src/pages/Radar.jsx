import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { sb, rows, fmtNum, safeUrl, fmtDT, addDays, today } from '../lib/sb.js';
import { Icon, Modal, ModelChips, Pill, Empty, useToast } from '../ui.jsx';
import { RecordEditor } from '../Collection.jsx';

export const erOf = r => r.views ? ((Number(r.likes || 0) + Number(r.comments || 0)) / r.views * 100) : 0;
export const gainOf = r => r.views_prev != null ? Math.max(0, (r.views || 0) - r.views_prev) : 0;
const PRICE = 0.0026; // estimation Apify par vidéo lue, à vérifier sur ta facture

export function useRadar(say) {
  const [accs, setAccs] = useState(null);
  const [reels, setReels] = useState([]);
  const [settings, setSettings] = useState({});
  const [hasToken, setHasToken] = useState(false);
  const [used, setUsed] = useState({});
  const load = useCallback(async () => {
    try {
      const [a, r, s, t, u] = await Promise.all([
        rows(sb.from('ref_accounts').select('*').order('handle')),
        rows(sb.from('ref_reels').select('id,ref_account_id,platform,handle,url,thumb,caption,posted_at,duration,views,views_prev,likes,comments,ratio,original_audio,first_seen,last_seen').eq('hidden', false).order('posted_at', { ascending: false }).limit(2000)),
        rows(sb.from('agency_settings').select('value').eq('key', 'radar')),
        sb.rpc('radar_has_token'),
        rows(sb.from('content_requests').select('ref_reel_id').not('ref_reel_id', 'is', null).neq('status', 'cancelled'))
      ]);
      const c = {}; for (const x of u) c[x.ref_reel_id] = (c[x.ref_reel_id] || 0) + 1;
      setAccs(a); setReels(r); setSettings(s[0]?.value || {}); setHasToken(!!t.data); setUsed(c);
    } catch (e) { say('Erreur : ' + e.message); }
  }, [say]);
  useEffect(() => { load(); }, [load]);
  async function refresh(accountId) {
    if (!hasToken) { say('Ajoute d\'abord ta clé Apify dans les réglages du Radar.'); return; }
    const { data, error } = await sb.rpc('radar_refresh_now', { p_account: accountId || null });
    if (error) say('Erreur : ' + error.message); else say((data || 0) + ' compte(s) en cours de lecture : reviens dans 1 à 3 minutes.');
    sb.rpc('radar_balance_refresh').then(() => {}, () => {});
  }
  return { accs, reels, settings, hasToken, used, load, refresh };
}

export function Balance({ settings }) {
  const b = settings.balance;
  if (!b || b.max == null) return null;
  return <span className={'pill ' + (b.left < 1 ? 'red' : 'dark')} title={'Utilisé ce mois-ci : ' + Number(b.used).toFixed(2) + ' $ sur ' + Number(b.max).toFixed(2) + ' $' + (settings.balance_at ? ' · ' + fmtDT(settings.balance_at) : '')}>Solde Apify {Number(b.left).toFixed(2).replace('.', ',')} $</span>;
}

export function pickReel(r) {
  sessionStorage.setItem('refaire_pick', JSON.stringify({ id: r.id, handle: r.handle, url: r.url, thumb: r.thumb, views: r.views, caption: r.caption }));
  location.hash = 'contenu/refaire';
}

function growthBadge(r) {
  const h = r.posted_at ? (Date.now() - new Date(r.posted_at).getTime()) / 36e5 : null;
  if (h != null && h <= 72 && r.views) return fmtNum(r.views) + ' vues en ' + Math.max(1, Math.round(h)) + ' h';
  const g = gainOf(r); return g ? '+' + fmtNum(g) + ' vues depuis la dernière lecture' : null;
}

export function VCard({ r, badge, used, models, onEdit, onMass }) {
  const [mode, setMode] = useState('classique');
  const url = safeUrl(r.url);
  return (
    <article className="vcard">
      <div className="vthumb">
        {r.thumb ? <img src={r.thumb} alt="" loading="lazy" /> : <div className="thumbph"><Icon name="play" /></div>}
        {badge ? <span className="vbadge green"><Icon name="trend" size={14} />{badge}</span> : null}
        {used ? <span className="vused">Ajouté {used} fois</span> : null}
        <div className="vstats"><span><Icon name="heart" size={14} />{fmtNum(r.likes)}</span><span><Icon name="chat" size={14} />{fmtNum(r.comments)}</span>{r.posted_at && <span><Icon name="cal" size={14} />{r.posted_at.slice(0, 10)}</span>}<span><Icon name="eye" size={14} />{fmtNum(r.views)}</span><span>ER {erOf(r).toFixed(2).replace('.', ',')} %</span></div>
      </div>
      <div className="vbody">
        <b>@{r.handle} <Pill c="dark">{r.platform === 'tiktok' ? 'TikTok' : 'IG'}</Pill>{r.original_audio ? <Pill c="dark">Parlé</Pill> : null}</b>
        <small className="muted">{r.posted_at ? 'Posté le ' + new Date(r.posted_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : ''}{r.views ? ' · ' + fmtNum(r.views) + ' vues' : ''}{r.ratio ? ' · ' + Number(r.ratio).toFixed(1).replace('.', ',') + ' fois ses vues habituelles' : ''}{r.duration ? ' · ' + Math.round(r.duration) + ' s' : ''}</small>
        {r.caption && <small className="clip">{r.caption}</small>}
        {onEdit && <div className="seg two"><button className={mode === 'classique' ? 'on' : ''} onClick={() => setMode('classique')} title="Une copie de sa vidéo">Classique</button><button className={mode === 'masse' ? 'on masse' : 'masse'} onClick={() => setMode('masse')} title="Plusieurs copies pour plusieurs comptes">Masse</button></div>}
        <div className="acts">
          {onEdit && <button className="btn sm" onClick={() => onEdit(r, mode)}><Icon name="film" />Éditer</button>}
          <button className="btn sm primary" onClick={() => (mode === 'masse' && onMass ? onMass(r) : pickReel(r))}><Icon name="plus" />Faire refaire</button>
          {url && <a className="btn sm ghost" href={url} target="_blank" rel="noopener" title="Ouvrir sur la plateforme"><Icon name="external" /></a>}
        </div>
      </div>
    </article>
  );
}

/* Éditer : retrouve la vidéo que la créatrice a tournée pour ce Reel */
function EditPick({ r, mode, models, onClose }) {
  const [list, setList] = useState(null);
  useEffect(() => {
    (async () => {
      const reqs = await rows(sb.from('content_requests').select('id,model_id,title,status').eq('ref_reel_id', r.id));
      const ids = reqs.map(x => x.id);
      const media = ids.length ? await rows(sb.from('media_items').select('*').in('request_id', ids)) : [];
      const { data } = media.length ? await sb.storage.from('media').createSignedUrls(media.map(m => m.path), 3600) : { data: [] };
      setList(media.map(m => ({ ...m, url: (data || []).find(d => d.path === m.path)?.signedUrl, req: reqs.find(q => q.id === m.request_id) })));
    })().catch(() => setList([]));
  }, [r.id]);
  function go(m) { sessionStorage.setItem('edit_src', JSON.stringify({ url: m.url, name: m.file_name, copies: mode === 'masse' ? 5 : 1 })); location.hash = 'edit'; }
  return <Modal title={'Éditer · Reel de @' + r.handle} onClose={onClose}>
    {!list ? <div className="skeleton">Recherche des vidéos reçues…</div> : list.length ? <ul className="checklist">{list.map(m => <li key={m.id}><span className="grow"><b>{models.find(x => x.id === m.model_id)?.stage_name}</b> · {m.file_name}</span><button className="btn sm primary" disabled={!m.url} onClick={() => go(m)}><Icon name="film" />{mode === 'masse' ? 'Faire 5 copies' : 'Faire une copie'}</button></li>)}</ul>
      : <Empty title="Aucune vidéo reçue pour ce Reel">Fais-le d'abord refaire par une créatrice. Quand tu reçois sa vidéo, ajoute-la dans la Library depuis sa demande (« Reçu » → joindre la vidéo) : elle apparaîtra ici.</Empty>}
    <div className="modalfoot"><button className="btn ghost" onClick={onClose}>Fermer</button><button className="btn primary" onClick={() => pickReel(r)}><Icon name="plus" />Faire refaire</button></div>
  </Modal>;
}

/* Masse : le même Reel pour plusieurs créatrices d'un coup */
function MassModal({ r, models, onClose, say, reload }) {
  const [sel, setSel] = useState(() => new Set(models.map(m => m.id)));
  const [due, setDue] = useState(addDays(today(), 2));
  const [note, setNote] = useState('');
  async function send() {
    const list = [...sel].map(mid => ({ model_id: mid, kind: 'reel', title: 'Refaire le Reel de @' + r.handle, instructions: note.trim() || null, ref_url: safeUrl(r.url), ref_reel_id: r.id, due_date: due, status: 'todo', source: 'radar' }));
    const { error } = await sb.from('content_requests').insert(list);
    if (error) say('Erreur : ' + error.message); else { say('Envoyé dans la to-do de ' + list.length + ' créatrice(s).'); onClose(); reload(); }
  }
  return <Modal title={'Faire refaire en masse · @' + r.handle} onClose={onClose}>
    <p className="muted small">Le même Reel part dans la to-do de chaque créatrice cochée.</p>
    <ul className="checklist">{models.map(m => <li key={m.id}><label><input type="checkbox" checked={sel.has(m.id)} onChange={e => setSel(s => { const n = new Set(s); e.target.checked ? n.add(m.id) : n.delete(m.id); return n; })} /> {m.stage_name}</label></li>)}</ul>
    <div className="form2"><div><label htmlFor="md">Pour le</label><input id="md" type="date" value={due} onChange={e => setDue(e.target.value)} /></div></div>
    <label htmlFor="mn">Consigne (facultatif)</label><textarea id="mn" rows="2" value={note} onChange={e => setNote(e.target.value)} placeholder="ex. Même cadrage que l'exemple, 10 secondes, face caméra" />
    <div className="modalfoot"><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" disabled={!sel.size} onClick={send}><Icon name="send" />Envoyer à {sel.size}</button></div>
  </Modal>;
}

export default function Radar({ models, me }) {
  const [toast, say] = useToast();
  const R = useRadar(say);
  const [mid, setMid] = useState(models.length === 1 ? models[0].id : null);
  const [showSet, setShowSet] = useState(false);
  const [editR, setEditR] = useState(null);
  const [massR, setMassR] = useState(null);
  const { accs, reels, settings, used } = R;
  const counts = useMemo(() => { const c = { all: (accs || []).filter(a => models.some(m => m.id === a.model_id)).length }; for (const m of models) c[m.id] = (accs || []).filter(a => a.model_id === m.id).length; return c; }, [accs, models]);
  if (!accs) return <div className="skeleton">Chargement du Radar…</div>;
  const myAccs = accs.filter(a => mid ? a.model_id === mid : models.some(m => m.id === a.model_id));
  const ids = new Set(myAccs.map(a => a.id));
  const mine = reels.filter(r => ids.has(r.ref_account_id));
  const minV = Number(settings.min_views || 0), minL = Number(settings.min_likes || 0), minC = Number(settings.min_comments || 0), minEr = Number(settings.min_er || 0);
  const ok = r => (r.views || 0) >= minV && (r.likes || 0) >= minL && (r.comments || 0) >= minC && erOf(r) >= minEr;
  // Winners : les 5 plus vues par créatrice, gardées tant qu'aucune ne fait mieux
  const accModel = Object.fromEntries(accs.map(a => [a.id, a.model_id]));
  const winBy = {};
  for (const r of mine.filter(ok).sort((a, b) => (b.views || 0) - (a.views || 0))) { const k = accModel[r.ref_account_id] || 'x'; (winBy[k] ||= []).length < 5 && winBy[k].push(r); }
  const growing = mine.filter(r => { const h = r.posted_at ? (Date.now() - new Date(r.posted_at).getTime()) / 36e5 : 999; return (h <= 72 && (r.ratio || 0) >= 1.5) || gainOf(r) > 0; })
    .sort((a, b) => (b.ratio || 0) * 1 + gainOf(b) / 1e5 - ((a.ratio || 0) + gainOf(a) / 1e5)).slice(0, 8);
  const last = settings.last_request || accs.map(a => a.last_read).filter(Boolean).sort().pop();
  const cardProps = { models, onEdit: (r, mode) => setEditR({ r, mode }), onMass: r => setMassR(r) };

  return (
    <div className="stack">
      <div className="pagehead">
        <div><h1>Radar</h1><p className="muted">Les winners de tes comptes de référence et ce qui décolle en ce moment. {myAccs.length} compte(s) suivi(s){last ? ' · dernière lecture ' + fmtDT(last) : ''}.</p></div>
        <div className="toolbar"><Balance settings={settings} /><a className="btn ghost" href="#trends"><Icon name="trend" />Trend Finder</a><button className="btn" onClick={() => R.refresh(null)}><Icon name="refresh" />Mettre à jour</button><button className="iconbtn" title="Réglages du Radar" onClick={() => setShowSet(true)}><Icon name="cog" /></button></div>
      </div>
      {!R.hasToken && <div className="alert info">Le Radar a besoin d'une clé Apify pour lire Instagram et TikTok. <button className="linkbtn" onClick={() => setShowSet(true)}>Ouvre les réglages</button>.</div>}
      <ModelChips models={models} value={mid} onChange={setMid} counts={counts} />
      {!myAccs.length ? <Empty title="Aucun compte suivi">Ajoute 3 à 5 comptes de la même niche que ta créatrice dans <a href="#trends/comptes">Trend Finder → Comptes suivis</a>.</Empty>
        : !mine.length ? <Empty title="Pas encore de vidéos">Clique « Mettre à jour » : la première lecture prend 1 à 3 minutes par compte.</Empty> : <>
          <section><h2 className="sect">En forte croissance <span className="muted small" title="Les vidéos récentes qui font bien plus que d'habitude, ou qui gagnent le plus de vues depuis la dernière lecture.">ⓘ</span></h2>
            {growing.length ? <div className="vgrid">{growing.map(r => <VCard key={r.id} r={r} badge={growthBadge(r)} used={used[r.id]} {...cardProps} />)}</div> : <p className="muted">Rien ne décolle pour l'instant.</p>}</section>
          {Object.entries(winBy).map(([k, list]) => (
            <section key={k}><h2 className="sect">Winners · {models.find(m => m.id === k)?.stage_name || 'Sans créatrice'} <small className="muted">les 5 plus vues au-dessus de tes seuils</small></h2>
              <div className="vgrid">{list.map(r => <VCard key={r.id} r={r} used={used[r.id]} {...cardProps} />)}</div></section>))}
          {!Object.keys(winBy).length && <p className="muted">Aucune vidéo au-dessus de tes seuils. Baisse « Vues minimum » dans les réglages si besoin.</p>}
        </>}
      {showSet && <Reglages R={R} me={me} say={say} onClose={() => setShowSet(false)} />}
      {editR && <EditPick r={editR.r} mode={editR.mode} models={models} onClose={() => setEditR(null)} />}
      {massR && <MassModal r={massR} models={models} say={say} reload={R.load} onClose={() => setMassR(null)} />}
      {toast}
    </div>
  );
}

export function Reglages({ R, me, say, onClose }) {
  const { settings, hasToken, accs } = R;
  const [s, setS] = useState({ min_views: 2000, min_likes: 0, min_comments: 0, min_er: 0, per_account: 12, daily: true, reread: 'week', ...settings });
  const [tok, setTok] = useState('');
  async function saveS(patch, msg) {
    const v = { ...settings, ...patch };
    const { error } = await sb.from('agency_settings').update({ value: v }).eq('key', 'radar');
    if (error) say('Erreur : ' + error.message); else { say(msg); R.load(); }
  }
  async function saveTok(clear) {
    const { error } = await sb.rpc('radar_set_token', { p_token: clear ? '' : tok });
    if (error) say('Erreur : ' + error.message); else { setTok(''); say(clear ? 'Clé retirée.' : 'Clé Apify enregistrée.'); R.load(); }
  }
  const per = Math.min(50, Math.max(3, +s.per_account || 12));
  const n = accs.length || 1;
  const daily = per * 30 * PRICE;
  const rr = { week: 5 * 4.3 * PRICE, '3d': 5 * 10 * PRICE, day: 5 * 30 * PRICE };
  const total = (s.daily ? daily : 0) + rr[s.reread || 'week'];
  const money = v => v.toFixed(2).replace('.', ',') + ' $';
  return (
    <Modal title="Réglages du Radar" onClose={onClose} wide>
      <section className="setbox">
        <h3>Réglages des winners</h3>
        <p className="muted small">Les 5 Reels les plus vus par créatrice, gardés tant qu'aucun ne fait mieux.</p>
        <div className="form4">
          {[['min_views', 'Vues minimum'], ['min_likes', 'Likes minimum'], ['min_comments', 'Commentaires minimum'], ['min_er', 'Engagement minimum en %']].map(([k, l]) => <div key={k}><label htmlFor={k}>{l}</label><input id={k} type="number" min="0" value={s[k]} onChange={e => setS({ ...s, [k]: e.target.value })} /></div>)}
        </div>
        <div className="toolbar"><button className="btn primary" onClick={() => saveS({ min_views: +s.min_views || 0, min_likes: +s.min_likes || 0, min_comments: +s.min_comments || 0, min_er: +s.min_er || 0 }, 'Seuils enregistrés.')}>Enregistrer les seuils</button></div>
      </section>
      <section className="setbox">
        <h3>Comptage des vues</h3>
        <p className="muted small">{settings.last_request ? 'Dernier comptage le ' + fmtDT(settings.last_request) + ' : ' + accs.length + ' compte(s) relu(s).' : 'Pas encore de comptage.'}</p>
        <div className="toolbar">
          <label className="switch"><input type="checkbox" checked={!!s.daily} onChange={e => { setS({ ...s, daily: e.target.checked }); saveS({ daily: e.target.checked }, e.target.checked ? 'Relecture chaque matin activée.' : 'Relecture du matin coupée.'); }} /><span />Chaque matin à 6 h</label>
          <button className="btn" onClick={() => R.refresh(null)}><Icon name="refresh" />Mettre à jour maintenant</button>
        </div>
        <div className="toolbar"><label htmlFor="pa">Vidéos relues par compte</label><input id="pa" type="number" min="3" max="50" value={s.per_account} onChange={e => setS({ ...s, per_account: e.target.value })} style={{ width: 90 }} /><button className="btn sm ghost" onClick={() => saveS({ per_account: per }, 'Enregistré.')}>Enregistrer</button></div>
        <p className="costchip">Environ {money(daily)} par mois et par compte suivi (estimation, à vérifier sur ta facture Apify)</p>
      </section>
      <section className="setbox">
        <h3>Relecture des winners</h3>
        <p className="muted small">Chaque matin, les {per} dernières vidéos de chaque compte sont relues : c'est ce qui trouve les croissances. Les anciens winners, eux, sont relus au rythme choisi ici. Plus souvent, un vieux winner qui repart se voit plus vite.</p>
        <div className="cadence">{[['week', 'Toutes les semaines', '(conseillé)'], ['3d', 'Tous les 3 jours', ''], ['day', 'Tous les jours', '']].map(([k, l, h]) => (
          <button key={k} className={(s.reread || 'week') === k ? 'on' : ''} onClick={() => { setS({ ...s, reread: k }); saveS({ reread: k }, 'Rythme enregistré.'); }}><b>{l} {h}</b><small>≈ {money(rr[k])} par mois et par compte</small></button>))}</div>
        <p className="small">Pour tes {accs.length} compte(s) suivi(s) : ≈ <b>{money(total * n)}</b> par mois au plus.</p>
        <div className="toolbar"><button className="btn sm ghost" onClick={async () => { const { error } = await sb.rpc('radar_reread_winners'); say(error ? 'Erreur : ' + error.message : 'Relecture des winners lancée.'); }}><Icon name="refresh" />Relire les winners maintenant</button></div>
      </section>
      <section className="setbox">
        <h3>Clé Apify {hasToken ? <Pill c="green">Active</Pill> : <Pill c="red">Pas de clé</Pill>} <Balance settings={settings} /></h3>
        {me?.role === 'owner' ? <>
          <label htmlFor="tok">Ta clé API Apify (Apify → Settings → API &amp; Integrations)</label>
          <input id="tok" type="password" autoComplete="off" value={tok} onChange={e => setTok(e.target.value)} placeholder={hasToken ? 'Une clé est déjà enregistrée : colle-en une nouvelle pour la remplacer' : 'apify_api_…'} />
          <div className="toolbar end">{hasToken && <button className="btn ghost danger" onClick={() => saveTok(true)}>Retirer la clé</button>}<button className="btn primary" disabled={!tok.trim()} onClick={() => saveTok(false)}>Enregistrer la clé</button></div>
          <p className="muted small">La clé reste dans ta base : la page ne peut plus la relire après l'enregistrement.</p>
        </> : <p className="muted">Seul le propriétaire peut changer la clé.</p>}
      </section>
    </Modal>
  );
}

export function Comptes({ accs, models, mid, reels, reload, say, refresh, platform }) {
  const [ed, setEd] = useState(null);
  const [h, setH] = useState(''); const [pf, setPf] = useState(platform || 'instagram'); const [m, setM] = useState(mid || models[0]?.id || '');
  useEffect(() => { if (mid) setM(mid); }, [mid]);
  useEffect(() => { if (platform) setPf(platform); }, [platform]);
  async function add() {
    const handle = h.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?(instagram|tiktok)\.com\/@?/, '').replace(/\/.*$/, '').replace(/\?.*$/, '');
    if (!handle) return;
    const { error } = await sb.from('ref_accounts').insert({ model_id: m || null, platform: pf, handle });
    if (error) say(/duplicate/i.test(error.message) ? 'Ce compte est déjà suivi pour elle.' : 'Erreur : ' + error.message); else { setH(''); say('Compte ajouté : lance « Relire » pour charger ses vidéos.'); reload(); }
  }
  async function del(a) { if (!confirm('Ne plus suivre @' + a.handle + ' ?')) return; const { error } = await sb.from('ref_accounts').delete().eq('id', a.id); if (error) say('Erreur : ' + error.message); else { say('Compte retiré.'); reload(); } }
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
          <span className="muted">{a.last_read ? fmtDT(a.last_read) : 'Jamais'}</span>
          <span className="acts"><button className="btn sm ghost" onClick={() => refresh(a.id)}><Icon name="refresh" />Relire</button><button className="iconbtn" title="Modifier" onClick={() => setEd(a)}><Icon name="cog" /></button><button className="iconbtn" title="Ne plus suivre" onClick={() => del(a)}><Icon name="trash" /></button></span>
        </div>)}
      </div> : <Empty title="Aucun compte suivi ici" />}
      {ed && <RecordEditor table="ref_accounts" cols={[{ k: 'handle', l: 'Pseudo', required: true }, { k: 'platform', l: 'Plateforme', type: 'select', required: true, opts: [['instagram', 'Instagram'], ['tiktok', 'TikTok']] }, { k: 'model_id', l: 'Créatrice', type: 'model' }]} row={ed} models={models} title={'@' + ed.handle} onClose={() => setEd(null)} onSaved={m => { say(m); reload(); }} />}
    </section>
  );
}
