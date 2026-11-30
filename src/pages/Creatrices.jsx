import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Collection from '../Collection.jsx';
import { TALENT } from './Modules.jsx';
import { sb, rows, fmtMoney, safeUrl, today } from '../lib/sb.js';
import { Icon, Pill, Empty, useToast } from '../ui.jsx';

export default function Creatrices({ models, sub }) {
  const [data, setData] = useState(null);
  const [toast, say] = useToast();
  const sel = models.find(m => m.id === sub);

  const load = useCallback(async () => {
    try {
      const start = today().slice(0, 8) + '01';
      const [stats, va, accs, team, assign] = await Promise.all([
        rows(sb.from('daily_stats').select('model_id,gross_revenue').gte('stat_date', start)),
        rows(sb.from('va_accounts').select('*').order('handle')),
        rows(sb.from('platform_accounts').select('*')),
        rows(sb.from('team_members').select('id,display_name,role').eq('status', 'active').order('display_name')),
        rows(sb.from('model_assignments').select('model_id,member_id'))
      ]);
      setData({ stats, va, accs, team, assign });
    } catch (e) { say('Erreur : ' + e.message); }
  }, [say]);
  useEffect(() => { load(); }, [load]);

  if (!data) return <div className="skeleton">Chargement…</div>;
  const gross = id => data.stats.filter(s => s.model_id === id).reduce((a, s) => a + Number(s.gross_revenue || 0), 0);

  if (sel) return <Fiche m={sel} data={data} gross={gross(sel.id)} reload={load} say={say} toast={toast} />;
  return (
    <div className="stack">
      <div className="pagehead"><div><h1>Créatrices</h1><p className="muted">{models.length} créatrices actives</p></div></div>
      <div className="mgrid">
        {models.map(m => {
          const g = gross(m.id), p = m.monthly_target ? Math.min(100, g / m.monthly_target * 100) : 0;
          const team = data.assign.filter(a => a.model_id === m.id).map(a => data.team.find(t => t.id === a.member_id)?.display_name).filter(Boolean);
          return (
            <a key={m.id} className="mcard" href={'#creatrices/' + m.id}>
              <div className="mcardtop"><span className="mini xl">{m.stage_name[0]}</span><div><b>{m.stage_name}</b><small>{m.niche || 'Niche à définir'}</small></div><Pill c={m.status === 'active' ? 'green' : 'gray'}>{m.status === 'active' ? 'Active' : m.status}</Pill></div>
              <div className="mstats"><div><span>Ce mois</span><b>{fmtMoney(g)}</b></div><div><span>Objectif</span><b>{m.monthly_target ? fmtMoney(m.monthly_target) : '—'}</b></div><div><span>Part agence</span><b>{m.revenue_share_pct != null ? m.revenue_share_pct + ' %' : '—'}</b></div></div>
              <div className="bar"><i style={{ width: p + '%' }} className={p >= 70 ? 'ok' : p >= 35 ? 'mid' : 'low'} /></div>
              <small className="muted">{team.length ? 'Équipe : ' + team.join(', ') : 'Aucun membre assigné'}</small>
            </a>
          );
        })}
      </div>
      {toast}
    </div>
  );
}

function Fiche({ m, data, gross, reload, say, toast }) {
  const [h, setH] = useState(''); const [pf, setPf] = useState('instagram'); const [mgr, setMgr] = useState('');
  const va = data.va.filter(a => a.model_id === m.id);
  const accs = data.accs.filter(a => a.model_id === m.id);
  const p = m.persona || {};
  const talentCfg = useMemo(() => ({ ...TALENT, where: q => q.eq('model_id', m.id), defaults: () => ({ ...TALENT.defaults(), model_id: m.id }) }), [m.id]);
  async function addVa() {
    const handle = h.trim().replace(/^@/, ''); if (!handle) return;
    const { error } = await sb.from('va_accounts').insert({ model_id: m.id, platform: pf, handle, managed_by: mgr || null });
    if (error) say('Erreur : ' + error.message); else { setH(''); say('Compte ajouté.'); reload(); }
  }
  async function delVa(id) { const { error } = await sb.from('va_accounts').update({ status: 'closed' }).eq('id', id); if (error) say('Erreur : ' + error.message); else reload(); }
  const facts = [['Niche', m.niche], ['Public visé', m.target_audience], ['Ton', m.brand_voice], ['Fuseau', m.timezone], ['Contrat', m.contract_start ? m.contract_start + (m.contract_end ? ' → ' + m.contract_end : '') : null], ['Part agence', m.revenue_share_pct != null ? m.revenue_share_pct + ' %' : null], ['Gestion', m.management_type === 'chatting_only' ? 'Chatting seul' : 'Complète']].filter(x => x[1]);
  return (
    <div className="stack">
      <div className="pagehead"><div><a className="back" href="#creatrices">← Créatrices</a><h1>{m.stage_name}</h1><p className="muted">{m.niche}</p></div>
        <div className="toolbar"><a className="btn" href={'#contenu/todo'}><Icon name="inbox" />Sa to-do</a>{safeUrl(m.contract_url) && <a className="btn ghost" href={m.contract_url} target="_blank" rel="noopener">Contrat</a>}</div></div>
      <section className="kpis">
        <div className="kpi"><span>Chiffre du mois</span><b>{fmtMoney(gross)}</b></div>
        <div className="kpi"><span>Objectif</span><b>{m.monthly_target ? fmtMoney(m.monthly_target) : '—'}</b></div>
        <div className="kpi"><span>Progression</span><b>{m.monthly_target ? Math.round(gross / m.monthly_target * 100) + ' %' : '—'}</b></div>
      </section>
      <div className="two">
        <section className="card"><div className="cardhead"><h2>Profil</h2></div>
          <dl className="facts">{facts.map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>
          {m.hard_limits && <><h3 className="h3">Limites</h3><p className="small">{m.hard_limits}</p></>}
          {m.situation && <><h3 className="h3">Où on en est</h3><p className="small pre">{m.situation}</p></>}
        </section>
        <section className="card"><div className="cardhead"><h2>Comptes gérés par les VA</h2></div>
          <p className="muted small">Elle tourne et vous renvoie, une VA poste. Ces comptes servent au planning « Reels à refaire ».</p>
          {va.filter(a => a.status === 'active').length ? <ul className="list">{va.filter(a => a.status === 'active').map(a => <li key={a.id}><Pill c="dark">{a.platform}</Pill><b>@{a.handle}</b><span className="muted">{data.team.find(t => t.id === a.managed_by)?.display_name || ''}</span><button className="iconbtn" title="Retirer" onClick={() => delVa(a.id)}><Icon name="x" /></button></li>)}</ul> : <Empty title="Aucun compte VA" />}
          <div className="toolbar"><select value={pf} onChange={e => setPf(e.target.value)} aria-label="Plateforme"><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="youtube">YouTube</option><option value="facebook">Facebook</option></select><input className="grow" placeholder="pseudo" value={h} onChange={e => setH(e.target.value)} onKeyDown={e => e.key === 'Enter' && addVa()} /><select value={mgr} onChange={e => setMgr(e.target.value)} aria-label="Géré par"><option value="">Géré par…</option>{data.team.map(t => <option key={t.id} value={t.id}>{t.display_name}</option>)}</select><button className="btn" onClick={addVa}><Icon name="plus" />Ajouter</button></div>
          <h3 className="h3">Ses comptes</h3>
          <ul className="list">{accs.map(a => <li key={a.id}><Pill c="dark">{a.platform}</Pill><b>{a.handle ? '@' + a.handle : 'pseudo à renseigner'}</b><span className="muted">{a.kind === 'monetization' ? 'payant' : 'réseau'}{a.crm && a.crm !== 'none' ? ' · ' + a.crm : ''}</span></li>)}</ul>
          {p.customs_oui && <><h3 className="h3">Customs acceptés</h3><p className="small">{[].concat(p.customs_oui).join(', ')}</p></>}
        </section>
      </div>
      <section className="card"><div className="cardhead"><h2>Historique des points</h2><span className="muted">Chaque point, demande ou problème avec {m.stage_name}, et la prochaine action.</span></div>
        <Collection cfg={talentCfg} models={[m]} />
      </section>
      {toast}
    </div>
  );
}
