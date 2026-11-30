import React, { useMemo, useState } from 'react';
import { fmtDT } from '../lib/sb.js';
import { Icon, Empty, useToast } from '../ui.jsx';
import { useRadar, VCard, Comptes, Balance, erOf, gainOf, Reglages } from './Radar.jsx';

export default function TrendFinder({ models, me, sub }) {
  const [toast, say] = useToast();
  const R = useRadar(say);
  const tab = sub === 'comptes' ? 'comptes' : 'videos';
  const [mid, setMid] = useState(models.length === 1 ? models[0].id : null);
  const [pf, setPf] = useState('instagram');
  const [sort, setSort] = useState('viral');
  const [talk, setTalk] = useState(false);
  const [dur, setDur] = useState('all');
  const [period, setPeriod] = useState(14);
  const [minViews, setMinViews] = useState('');
  const [filters, setFilters] = useState(false);
  const [showSet, setShowSet] = useState(false);
  const { accs, reels, used } = R;

  const counts = useMemo(() => { const c = {}; for (const m of models) c[m.id] = (accs || []).filter(a => a.model_id === m.id && a.platform === pf).length; return c; }, [accs, models, pf]);
  if (!accs) return <div className="skeleton">Chargement…</div>;
  const myAccs = accs.filter(a => a.platform === pf && (mid ? a.model_id === mid : models.some(m => m.id === a.model_id)));
  const ids = new Set(myAccs.map(a => a.id));
  const since = Date.now() - period * 864e5;
  const okDur = r => dur === 'all' || (dur === 'short' ? (r.duration || 0) <= 15 : dur === 'mid' ? (r.duration > 15 && r.duration <= 45) : r.duration > 45);
  const list = reels.filter(r => ids.has(r.ref_account_id) && (!r.posted_at || new Date(r.posted_at).getTime() >= since) && okDur(r) && (!talk || r.original_audio) && (!minViews || (r.views || 0) >= +minViews));
  const viral = r => (r.ratio || 0) >= 3;
  const sorted = [...list].sort((a, b) => sort === 'views' ? (b.views || 0) - (a.views || 0) : sort === 'gain' ? gainOf(b) - gainOf(a) : (viral(b) - viral(a)) || (b.views || 0) - (a.views || 0));
  const last = myAccs.map(a => a.last_read).filter(Boolean).sort().pop();

  return (
    <div className="stack">
      <div className="pagehead">
        <div><a className="small muted" href="#radar">← Radar</a><h1><Icon name="trend" size={22} /> Trend Finder</h1><p className="muted">Les vidéos qui cartonnent chez les comptes que tu suis. {myAccs.length} compte(s) {pf === 'tiktok' ? 'TikTok' : 'Instagram'} suivi(s){last ? ' · dernière lecture le ' + fmtDT(last) : ''}.</p></div>
        <div className="toolbar"><Balance settings={R.settings} /><div className="seg"><button className={pf === 'instagram' ? 'on' : ''} onClick={() => setPf('instagram')}>Instagram</button><button className={pf === 'tiktok' ? 'on' : ''} onClick={() => setPf('tiktok')}>TikTok</button></div><button className="iconbtn" title="Réglages" onClick={() => setShowSet(true)}><Icon name="cog" /></button></div>
      </div>
      <div><div className="eyebrowish">Pour quelle modèle</div>
        <div className="chips">
          {models.length > 1 && <button className={!mid ? 'chip on' : 'chip'} onClick={() => setMid(null)}>Toutes <i>{Object.values(counts).reduce((a, b) => a + b, 0)}</i></button>}
          {models.map(m => <button key={m.id} className={mid === m.id ? 'chip on' : 'chip'} onClick={() => setMid(m.id)}><span className="mini">{m.stage_name[0]}</span>{m.stage_name} <i>{counts[m.id]}</i></button>)}
        </div>
        <p className="muted small">Choisis une modèle pour voir ses comptes et leurs vidéos. Le chiffre dit combien de comptes lui sont rattachés.</p>
      </div>
      <div className="tabs" role="tablist"><button role="tab" aria-selected={tab === 'videos'} className={tab === 'videos' ? 'on' : ''} onClick={() => (location.hash = 'trends')}>Vidéos</button><button role="tab" aria-selected={tab === 'comptes'} className={tab === 'comptes' ? 'on' : ''} onClick={() => (location.hash = 'trends/comptes')}>Comptes suivis <i>{myAccs.length}</i></button></div>
      {tab === 'comptes' ? <Comptes accs={myAccs} models={models} mid={mid} reels={reels} reload={R.load} say={say} refresh={R.refresh} platform={pf} /> : <>
        <p className="muted small">Les vidéos des comptes que tu suis, les virales d'abord, puis les plus vues. {sorted.length} vidéo(s) · {period} jours.</p>
        <div className="toolbar wrap">
          <div className="seg">{[['viral', 'Virales d\'abord'], ['views', 'Vues totales'], ['gain', 'Vues gagnées']].map(([k, l]) => <button key={k} className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>{l}</button>)}</div>
          <button className={'btn sm' + (talk ? ' primary' : ' ghost')} aria-pressed={talk} onClick={() => setTalk(t => !t)} title="Vidéos avec le son d'origine : elle parle ou le son est à elle"><Icon name="chat" size={14} />Parlé</button>
          <select value={dur} onChange={e => setDur(e.target.value)} aria-label="Durée"><option value="all">Toutes durées</option><option value="short">≤ 15 s</option><option value="mid">15 à 45 s</option><option value="long">&gt; 45 s</option></select>
          <button className="btn sm ghost" aria-expanded={filters} onClick={() => setFilters(f => !f)}><Icon name="menu" size={14} />Filtres</button>
        </div>
        {filters && <div className="card toolbar wrap">
          <label className="inline">Période <div className="seg">{[3, 7, 14, 30, 90].map(p => <button key={p} className={period === p ? 'on' : ''} onClick={() => setPeriod(p)}>{p} j</button>)}</div></label>
          <label className="inline" htmlFor="mv">Vues minimum <input id="mv" type="number" min="0" value={minViews} onChange={e => setMinViews(e.target.value)} style={{ width: 110 }} /></label>
        </div>}
        {!myAccs.length ? <Empty title="Aucun compte suivi ici">Ajoute des comptes dans « Comptes suivis ».</Empty> : sorted.length ? <div className="vgrid">{sorted.slice(0, 150).map(r => <VCard key={r.id} r={r} used={used[r.id]} badge={(r.ratio || 0) >= 3 ? Number(r.ratio).toFixed(1).replace('.', ',') + ' fois ses vues' : null} />)}</div> : <Empty title="Aucune vidéo avec ces filtres" />}
      </>}
      {showSet && <Reglages R={R} me={me} say={say} onClose={() => setShowSet(false)} />}
      {toast}
    </div>
  );
}
