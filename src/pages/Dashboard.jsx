import React, { useEffect, useState } from 'react';
import { sb, rows, fmtMoney, fmtNum, today, isLate, KIND, safeUrl } from '../lib/sb.js';
import { Icon, Pill, Empty } from '../ui.jsx';
import { Health } from '../lib/health.jsx';

export default function Dashboard({ models }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    (async () => {
      try {
        const start = today().slice(0, 8) + '01';
        const since30 = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
        const [stats, reqs, reels, events] = await Promise.all([
          rows(sb.from('daily_stats').select('model_id,stat_date,gross_revenue,net_revenue,new_subs').gte('stat_date', since30)),
          rows(sb.from('content_requests').select('id,model_id,kind,title,status,due_date').in('status', ['todo', 'redo', 'to_check'])),
          rows(sb.from('ref_reels').select('id,handle,url,thumb,views,likes,comments,ratio,posted_at,platform').eq('hidden', false).order('ratio', { ascending: false, nullsFirst: false }).limit(6)),
          rows(sb.from('talent_events').select('model_id,next_action,next_action_date,status').eq('status', 'open').not('next_action', 'is', null).order('next_action_date'))
        ]);
        setD({ stats, reqs, reels, events, start });
      } catch (e) { setErr(e.message); }
    })();
  }, []);

  if (err) return <div className="alert">{err}</div>;
  if (!d) return <div className="skeleton">Chargement du tableau de bord…</div>;
  const month = d.stats.filter(s => s.stat_date >= d.start);
  const gross = month.reduce((a, s) => a + Number(s.gross_revenue || 0), 0);
  const subs = month.reduce((a, s) => a + Number(s.new_subs || 0), 0);
  const target = models.reduce((a, m) => a + Number(m.monthly_target || 0), 0);
  const late = d.reqs.filter(isLate).length, check = d.reqs.filter(r => r.status === 'to_check').length;
  const byDay = {}; for (const s of d.stats) byDay[s.stat_date] = (byDay[s.stat_date] || 0) + Number(s.gross_revenue || 0);
  const days = Array.from({ length: 30 }, (_, i) => new Date(Date.now() - (29 - i) * 864e5).toISOString().slice(0, 10));
  const max = Math.max(1, ...days.map(x => byDay[x] || 0));
  const name = id => models.find(m => m.id === id)?.stage_name || '—';

  const h = new Date().getHours();
  return (
    <div className="stack">
      <div className="pagehead"><div><h1>{h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir'} Archi</h1><p className="muted">{new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} · {models.length} créatrice(s) suivie(s)</p></div><a className="btn ghost" href="#stats"><Icon name="trend" />Statistiques détaillées</a></div>
      <Health models={models} />
      <section className="kpis">
        <div className="kpi hero"><span>Chiffre du mois</span><b>{fmtMoney(gross)}</b><small>{target ? Math.round(gross / target * 100) + ' % de l\'objectif (' + fmtMoney(target) + ')' : 'Pas d\'objectif'}</small>
          <div className="spark" aria-label="Chiffre des 30 derniers jours">{days.map(x => <i key={x} title={x + ' : ' + fmtMoney(byDay[x] || 0)} style={{ height: Math.max(3, (byDay[x] || 0) / max * 100) + '%' }} />)}</div>
        </div>
        <div className="kpi"><span>Nouveaux abonnés</span><b>{fmtNum(subs)}</b><small>ce mois-ci</small></div>
        <div className={'kpi' + (late ? ' bad' : '')}><span>Contenu en retard</span><b>{late}</b><small><a href="#contenu">Voir la to-do</a></small></div>
        <div className={'kpi' + (check ? ' info' : '')}><span>À vérifier</span><b>{check}</b><small><a href="#contenu/verifier">Valider</a></small></div>
      </section>

      <section className="card">
        <div className="cardhead"><h2>Créatrices ce mois-ci</h2><a className="btn ghost sm" href="#creatrices">Toutes les fiches</a></div>
        <div className="table">
          <div className="tr th"><span>Créatrice</span><span>Chiffre</span><span>Objectif</span><span>Progression</span><span>Contenu</span></div>
          {models.map(m => {
            const g = month.filter(s => s.model_id === m.id).reduce((a, s) => a + Number(s.gross_revenue || 0), 0);
            const p = m.monthly_target ? Math.min(100, g / m.monthly_target * 100) : 0;
            const open = d.reqs.filter(r => r.model_id === m.id);
            return (
              <div className="tr" key={m.id}>
                <span className="who"><span className="mini lg">{m.stage_name[0]}</span><b>{m.stage_name}</b><small>{m.niche || ''}</small></span>
                <span className="num">{fmtMoney(g)}</span>
                <span className="num muted">{m.monthly_target ? fmtMoney(m.monthly_target) : '—'}</span>
                <span><div className="bar"><i style={{ width: p + '%' }} className={p >= 70 ? 'ok' : p >= 35 ? 'mid' : 'low'} /></div><small className="muted">{Math.round(p)} %</small></span>
                <span className="pills">{open.filter(isLate).length ? <Pill c="red">{open.filter(isLate).length} en retard</Pill> : null}{open.filter(r => r.status === 'to_check').length ? <Pill c="blue">{open.filter(r => r.status === 'to_check').length} à vérifier</Pill> : null}{open.filter(r => ['todo', 'redo'].includes(r.status) && !isLate(r)).length ? <Pill>{open.filter(r => ['todo', 'redo'].includes(r.status) && !isLate(r)).length} à faire</Pill> : null}{!open.length && <small className="muted">Rien en cours</small>}</span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="two">
        <section className="card">
          <div className="cardhead"><h2>Vidéos qui explosent</h2><a className="btn ghost sm" href="#radar">Radar</a></div>
          {d.reels.length ? <div className="minireels">{d.reels.map(r => (
            <a key={r.id} className="minireel" href={safeUrl(r.url) || '#radar'} target="_blank" rel="noopener">
              {r.thumb ? <img src={r.thumb} alt="" loading="lazy" /> : <div className="thumbph"><Icon name="play" /></div>}
              <span><b>@{r.handle}</b><small>{fmtNum(r.views)} vues{r.ratio ? ' · ×' + Number(r.ratio).toFixed(1) : ''}</small></span>
            </a>))}</div>
            : <Empty title="Le Radar n'a encore rien lu">Ajoute des comptes de référence dans le Radar, puis ta clé Apify dans ses réglages.</Empty>}
        </section>
        <section className="card">
          <div className="cardhead"><h2>Prochaines actions avec les créatrices</h2></div>
          {d.events.length ? <ul className="list">{d.events.slice(0, 8).map((e, i) => (
            <li key={i}><Pill c={e.next_action_date && e.next_action_date < today() ? 'red' : 'gray'}>{e.next_action_date ? new Date(e.next_action_date + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : 'Sans date'}</Pill><b>{name(e.model_id)}</b><span>{e.next_action}</span></li>
          ))}</ul> : <Empty title="Aucune action prévue" />}
        </section>
      </div>
    </div>
  );
}
