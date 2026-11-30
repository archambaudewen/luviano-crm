import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Collection, { RecordEditor } from '../Collection.jsx';
import { TALENT } from './Modules.jsx';
import { sb, rows, fmtMoney, safeUrl, today } from '../lib/sb.js';
import { Icon, Pill, Empty, useToast } from '../ui.jsx';

const S = (...o) => o;
export const MODEL_COLS = [
  { k: 'stage_name', l: 'Nom de scène', required: true },
  { k: 'status', l: 'Statut', type: 'select', required: true, opts: [S('onboarding', 'En onboarding'), S('active', 'Active'), S('paused', 'En pause'), S('ended', 'Terminée')] },
  { k: 'management_type', l: 'Gestion', type: 'select', required: true, opts: [S('full', 'Complète'), S('chatting_only', 'Chatting seul')] },
  { k: 'niche', l: 'Niche' },
  { k: 'monthly_target', l: 'Objectif mensuel ($)', type: 'money' },
  { k: 'revenue_share_pct', l: 'Part de l\'agence (%)', type: 'num' },
  { k: 'timezone', l: 'Fuseau horaire', help: 'ex. America/Los_Angeles, Europe/Paris' },
  { k: 'onboarding_date', l: 'Arrivée', type: 'date' },
  { k: 'contract_start', l: 'Début du contrat', type: 'date' },
  { k: 'contract_end', l: 'Fin du contrat', type: 'date' },
  { k: 'notice_days', l: 'Préavis (jours)', type: 'num' },
  { k: 'contract_url', l: 'Lien du contrat', type: 'url' },
  { k: 'payout_method', l: 'Moyen de paiement' },
  { k: 'target_audience', l: 'Public visé', type: 'textarea', rows: 2 },
  { k: 'brand_voice', l: 'Ton et façon d\'écrire', type: 'textarea', rows: 2 },
  { k: 'sub_niches', l: 'Sous-niches', type: 'list', wide: true },
  { k: 'content_pillars', l: 'Piliers de contenu', type: 'list', wide: true },
  { k: 'hard_limits', l: 'Limites', type: 'textarea', rows: 3 },
  { k: 'situation', l: 'Où on en est', type: 'textarea', rows: 4 },
  { k: 'notes', l: 'Notes', type: 'textarea', rows: 3 },
  { k: 'persona', l: 'Persona (données détaillées)', type: 'json' }
];
const PA_COLS = [
  { k: 'platform', l: 'Plateforme', type: 'select', required: true, opts: ['onlyfans', 'mym', 'fansly', 'fanvue', 'instagram', 'tiktok', 'x', 'reddit', 'threads', 'telegram', 'other'].map(x => S(x, x === 'other' ? 'Autre (YouTube, Facebook…)' : x)) },
  { k: 'kind', l: 'Type', type: 'select', required: true, opts: [S('monetization', 'Payant'), S('social', 'Réseau social')] },
  { k: 'handle', l: 'Pseudo' },
  { k: 'launch_status', l: 'Lancement', type: 'select', opts: [S('planned', 'Prévu'), S('warming', 'En chauffe'), S('active', 'Actif'), S('paused', 'En pause')] },
  { k: 'status', l: 'État du compte', type: 'select', opts: [S('active', 'Actif'), S('warming', 'En chauffe'), S('restricted', 'Restreint'), S('banned', 'Banni'), S('closed', 'Fermé')] },
  { k: 'health', l: 'Santé', type: 'select', opts: [S('ok', 'OK'), S('reduced', 'Portée réduite'), S('restricted', 'Restreint'), S('banned', 'Banni'), S('unknown', 'Inconnue')] },
  { k: 'crm', l: 'Outil de chatting', type: 'select', opts: [S('infloww', 'Infloww'), S('myfeed', 'MyFeed'), S('none', 'Aucun')] },
  { k: 'followers', l: 'Abonnés', type: 'num' },
  { k: 'link_in_bio', l: 'Lien en bio', type: 'url' },
  { k: 'notes', l: 'Notes', type: 'textarea', rows: 2 }
];
const VA_COLS = [
  { k: 'platform', l: 'Plateforme', type: 'select', required: true, opts: [S('instagram', 'Instagram'), S('tiktok', 'TikTok'), S('youtube', 'YouTube'), S('facebook', 'Facebook')] },
  { k: 'handle', l: 'Pseudo', required: true },
  { k: 'managed_by', l: 'Géré par', type: 'member' },
  { k: 'status', l: 'Statut', type: 'select', required: true, opts: [S('active', 'Actif'), S('closed', 'Retiré')] }
];

export default function Creatrices({ models, sub, allModels, reloadBase }) {
  const [rec, setRec] = useState(null);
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
      const soft = q => q.then(r => r.data || [], () => []);
      const [reqs, customs, sheets] = await Promise.all([
        soft(sb.from('content_requests').select('model_id,status,due_date').in('status', ['todo', 'redo', 'to_check'])),
        soft(sb.from('custom_orders').select('model_id,status').in('status', ['to_confirm', 'to_shoot', 'received'])),
        soft(sb.from('chat_sheets').select('model_id,updated_at'))
      ]);
      setData({ stats, va, accs, team, assign, reqs, customs, sheets });
    } catch (e) { say('Erreur : ' + e.message); }
  }, [say]);
  useEffect(() => { load(); }, [load]);

  if (!data) return <div className="skeleton">Chargement…</div>;
  const gross = id => data.stats.filter(s => s.model_id === id).reduce((a, s) => a + Number(s.gross_revenue || 0), 0);

  if (sel) return <Fiche m={sel} data={data} gross={gross(sel.id)} reload={() => { load(); reloadBase && reloadBase(); }} say={say} toast={toast} models={allModels || models} />;
  return (
    <div className="stack">
      <div className="pagehead"><div><h1>Créatrices</h1><p className="muted">{models.length} créatrice(s) suivie(s)</p></div><button className="btn primary" onClick={() => setRec({ status: 'onboarding', management_type: 'full', persona: {} })}><Icon name="plus" />Nouvelle créatrice</button></div>
      <div className="mgrid big">
        {models.map(m => {
          const g = gross(m.id), p = m.monthly_target ? Math.min(100, g / m.monthly_target * 100) : 0;
          const team = data.assign.filter(a => a.model_id === m.id).map(a => data.team.find(t => t.id === a.member_id)?.display_name).filter(Boolean);
          const req = (data.reqs || []).filter(r => r.model_id === m.id), late = req.filter(r => r.status !== 'to_check' && r.due_date && r.due_date < today()).length, check = req.filter(r => r.status === 'to_check').length;
          const accs = data.accs.filter(a => a.model_id === m.id), va = data.va.filter(a => a.model_id === m.id && a.status === 'active');
          const cus = (data.customs || []).filter(c => c.model_id === m.id).length;
          const sheet = (data.sheets || []).some(x => x.model_id === m.id);
          return (
            <a key={m.id} className="mcard" href={'#creatrices/' + m.id}>
              <div className="mcardtop"><span className="mini xl">{m.stage_name[0]}</span><div><b>{m.stage_name}</b><small>{m.niche || 'Niche à définir'}{m.management_type ? ' · ' + m.management_type : ''}</small></div><Pill c={m.status === 'active' ? 'green' : 'gray'}>{m.status === 'active' ? 'Active' : m.status}</Pill></div>
              <div className="mstats">
                <div><span>Ce mois</span><b>{fmtMoney(g)}</b></div>
                <div><span>Objectif</span><b>{m.monthly_target ? fmtMoney(m.monthly_target) : '—'}</b></div>
                <div><span>Part agence</span><b>{m.revenue_share_pct != null ? m.revenue_share_pct + ' %' : '—'}</b></div>
              </div>
              <div><div className="bar big"><i style={{ width: p + '%' }} className={p >= 70 ? 'ok' : p >= 35 ? 'mid' : 'low'} /></div><small className="muted">{m.monthly_target ? Math.round(p) + ' % de l\'objectif' : 'Pas d\'objectif : ajoute-le dans sa fiche'}</small></div>
              <div className="mfacts">
                <span><b>{accs.length}</b> compte(s) plateforme</span>
                <span><b>{va.length}</b> compte(s) VA</span>
                <span className={late ? 'bad' : ''}><b>{req.length}</b> demande(s){late ? ' · ' + late + ' en retard' : ''}{check ? ' · ' + check + ' à vérifier' : ''}</span>
                <span><b>{cus}</b> custom(s) en cours</span>
              </div>
              <div className="mfoot"><small className="muted">{team.length ? 'Équipe : ' + team.join(', ') : 'Aucun membre assigné'}</small>{!sheet && <Pill c="amber">Fiche chatting à faire</Pill>}</div>
            </a>
          );
        })}
      </div>
      {rec && <RecordEditor table="models" cols={MODEL_COLS} row={rec} title="Nouvelle créatrice" onClose={() => setRec(null)} onSaved={m => { say(m); reloadBase && reloadBase(); }} />}
      {toast}
    </div>
  );
}

function Fiche({ m, data, gross, reload, say, toast, models }) {
  const [rec, setRec] = useState(null);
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
        <div className="toolbar"><a className="btn" href={'#contenu/todo'}><Icon name="inbox" />Sa to-do</a><a className="btn ghost" href="#fiches">Fiche chatting</a><a className="btn ghost" href="#roadmap">Roadmap</a><a className="btn ghost" href="#library">Library</a><button className="btn primary" onClick={() => setRec({ t: 'models', cols: MODEL_COLS, row: { ...m, persona: m.persona || {} }, title: 'Modifier ' + m.stage_name, del: 'Supprimer la créatrice', ask: 'Supprimer ' + m.stage_name + ' efface aussi ses comptes, ses demandes et son historique. Pour une fin de contrat, mets plutôt son statut sur « Terminée ».' })}><Icon name="cog" />Modifier sa fiche</button>{safeUrl(m.contract_url) && <a className="btn ghost" href={m.contract_url} target="_blank" rel="noopener">Contrat</a>}</div></div>
      <section className="kpis">
        <div className="kpi"><span>Chiffre du mois</span><b>{fmtMoney(gross)}</b></div>
        <div className="kpi"><span>Objectif</span><b>{m.monthly_target ? fmtMoney(m.monthly_target) : '—'}</b></div>
        <div className="kpi"><span>Progression</span><b>{m.monthly_target ? Math.round(gross / m.monthly_target * 100) + ' %' : '—'}</b></div>
        <div className="kpi"><span>Demandes en cours</span><b>{(data.reqs || []).filter(r => r.model_id === m.id).length}</b><small>{(data.customs || []).filter(c => c.model_id === m.id).length} custom(s) en cours</small></div>
      </section>
      <div className="two">
        <section className="card"><div className="cardhead"><h2>Profil</h2></div>
          <dl className="facts">{facts.map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>
          {m.hard_limits && <><h3 className="h3">Limites</h3><p className="small">{m.hard_limits}</p></>}
          {m.situation && <><h3 className="h3">Où on en est</h3><p className="small pre">{m.situation}</p></>}
        </section>
        <section className="card"><div className="cardhead"><h2>Comptes gérés par les VA</h2></div>
          <p className="muted small">Elle tourne et vous renvoie, une VA poste. Ces comptes servent au planning « Reels à refaire ».</p>
          {va.filter(a => a.status === 'active').length ? <ul className="list">{va.filter(a => a.status === 'active').map(a => <li key={a.id}><Pill c="dark">{a.platform}</Pill><b>@{a.handle}</b><span className="muted">{data.team.find(t => t.id === a.managed_by)?.display_name || ''}</span><button className="iconbtn" title="Modifier" onClick={() => setRec({ t: 'va_accounts', cols: VA_COLS, row: a, title: 'Compte @' + a.handle })}><Icon name="cog" /></button><button className="iconbtn" title="Retirer" onClick={() => delVa(a.id)}><Icon name="x" /></button></li>)}</ul> : <Empty title="Aucun compte VA" />}
          <div className="toolbar"><select value={pf} onChange={e => setPf(e.target.value)} aria-label="Plateforme"><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="youtube">YouTube</option><option value="facebook">Facebook</option></select><input className="grow" placeholder="pseudo" value={h} onChange={e => setH(e.target.value)} onKeyDown={e => e.key === 'Enter' && addVa()} /><select value={mgr} onChange={e => setMgr(e.target.value)} aria-label="Géré par"><option value="">Géré par…</option>{data.team.map(t => <option key={t.id} value={t.id}>{t.display_name}</option>)}</select><button className="btn" onClick={addVa}><Icon name="plus" />Ajouter</button></div>
          <div className="cardhead"><h3 className="h3">Ses comptes</h3><button className="btn sm ghost" onClick={() => setRec({ t: 'platform_accounts', cols: PA_COLS, row: { model_id: m.id, kind: 'social', platform: 'instagram', launch_status: 'planned' }, title: 'Nouveau compte' })}><Icon name="plus" />Ajouter</button></div>
          <ul className="list">{accs.map(a => <li key={a.id} className="click" role="button" tabIndex={0} onClick={() => setRec({ t: 'platform_accounts', cols: PA_COLS, row: a, title: 'Compte ' + a.platform + (a.handle ? ' @' + a.handle : '') })} onKeyDown={e => e.key === 'Enter' && e.currentTarget.click()}><Pill c="dark">{a.platform}</Pill><b>{a.handle ? '@' + a.handle : 'pseudo à renseigner'}</b><span className="muted">{a.kind === 'monetization' ? 'payant' : 'réseau'}{a.crm && a.crm !== 'none' ? ' · ' + a.crm : ''}{a.launch_status && a.launch_status !== 'active' ? ' · ' + ({ planned: 'prévu', warming: 'en chauffe', paused: 'en pause' }[a.launch_status] || a.launch_status) : ''}{a.notes ? ' · ' + a.notes.split('\n')[0].slice(0, 50) : ''}</span><Icon name="cog" size={14} /></li>)}</ul>
          {p.customs_oui && <><h3 className="h3">Customs acceptés</h3><p className="small">{[].concat(p.customs_oui).join(', ')}</p></>}
        </section>
      </div>
      <section className="card"><div className="cardhead"><h2>Historique des points</h2><span className="muted">Chaque point, demande ou problème avec {m.stage_name}, et la prochaine action.</span></div>
        <Collection cfg={talentCfg} models={[m]} />
      </section>
      {rec && <RecordEditor table={rec.t} cols={rec.cols} row={rec.row} models={models} title={rec.title} deleteLabel={rec.del} onDeleteAsk={rec.ask} onClose={() => setRec(null)} onSaved={msg => { say(msg); if (rec.t === 'models' && msg === 'Supprimé.') location.hash = 'creatrices'; reload(); }} />}
      {toast}
    </div>
  );
}
