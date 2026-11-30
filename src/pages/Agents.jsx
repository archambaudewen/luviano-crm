import React, { useEffect, useState } from 'react';
import { sb, rows, ago, fmtDT } from '../lib/sb.js';
import { Icon, Pill, Empty, useToast } from '../ui.jsx';
import { RecordEditor } from '../Collection.jsx';
const AGENT_COLS = [
  { k: 'name', l: 'Prénom', required: true }, { k: 'role', l: 'Rôle', required: true },
  { k: 'status', l: 'Statut', type: 'select', required: true, opts: [['active', 'En service'], ['paused', 'En pause']] },
  { k: 'color', l: 'Couleur (ex. #6b1a2b)' },
  { k: 'mission', l: 'Mission', type: 'textarea', rows: 4 },
  { k: 'auto_jobs', l: 'Ce qu\'il fait tout seul', type: 'list', wide: true },
  { k: 'aliases', l: 'Autres noms', type: 'list', wide: true }
];
import { useAgents, Avatar, agentFor, lastOf, outText, SECTION_AGENT } from '../lib/agents.jsx';

const HOME = Object.entries(SECTION_AGENT).reduce((o, [page, slug]) => (o[slug] ||= page, o), { adrien: 'admin' });

export default function Agents({ models }) {
  const { agents, log, openChat, reload } = useAgents();
  const [tasks, setTasks] = useState([]);
  const [tab, setTab] = useState('equipe');
  const [open, setOpen] = useState(null);
  const [ed, setEd] = useState(null);
  const [toast, say] = useToast();
  const loadTasks = () => rows(sb.from('tasks').select('id,title,priority,status,created_by,created_at,model_id').in('status', ['todo', 'doing']).or('created_by.ilike.Auto%,created_by.ilike.agent:%').order('priority').order('created_at', { ascending: false }).limit(200)).then(setTasks).catch(() => {});
  useEffect(() => { loadTasks(); }, []);
  async function done(t) { const { error } = await sb.from('tasks').update({ status: 'done', done_at: new Date().toISOString() }).eq('id', t.id); if (error) say('Erreur : ' + error.message); else { say('Tâche faite.'); loadTasks(); } }
  async function toggle(a) {
    const st = a.status === 'paused' ? 'active' : 'paused';
    const { error } = await sb.from('ai_agents').update({ status: st }).eq('slug', a.slug);
    if (error) say('Erreur : ' + error.message); else { say(a.name + (st === 'paused' ? ' est en pause.' : ' est de retour en service.')); reload(); }
  }
  const wk = Date.now() - 7 * 864e5;
  const mine = a => tasks.filter(t => agentFor(t.created_by, agents)?.slug === a.slug);
  return (
    <div className="stack">
      <div className="pagehead"><div><h1>Agents IA</h1><p className="muted">Ton équipe d'agents : ce que chacun fait tout seul, ce qu'il a fait, et ce qu'il te demande. Ils proposent, tu valides et tu envoies.</p></div><button className="btn primary" onClick={() => openChat('victor')}><Icon name="chat" />Discuter</button></div>
      <div className="tabs" role="tablist">{[['equipe', 'L\'équipe', agents.length], ['journal', 'Journal', log.length], ['taches', 'Tâches des agents', tasks.length]].map(([k, l, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}{n ? <i>{n}</i> : null}</button>)}</div>
      {tab === 'equipe' && (agents.length ? <div className="roster">{agents.map(a => {
        const last = lastOf(a, log, agents), tk = mine(a), n7 = log.filter(l => agentFor(l.agent, agents)?.slug === a.slug && new Date(l.created_at) > wk).length;
        return (
          <article key={a.slug} className={'card prof' + (a.status === 'paused' ? ' paused' : '')} style={{ '--ac': a.color }}>
            <div className="profhead"><Avatar a={a} size={64} /><div className="grow"><h3>{a.name}</h3><small className="muted">{a.role}</small><div>{a.status === 'paused' ? <Pill>En pause</Pill> : <Pill c="green">En service</Pill>} <small className="muted">{n7} action(s) en 7 jours</small></div></div></div>
            <p className="small">{a.mission}</p>
            <div className="jobs">{(a.auto_jobs || []).map(j => <span key={j} className="chip static">⟳ {j}</span>)}</div>
            <p className="muted small">{last ? 'Dernière action ' + ago(last.created_at) + ' : ' + last.action : 'Pas encore d\'action.'}</p>
            {last && outText(last.output) && <details><summary className="small">Lire son dernier compte rendu</summary><p className="small agdetail">{outText(last.output)}</p></details>}
            <div className="small"><b>{tk.length}</b> tâche(s) en cours{tk.slice(0, 3).map(t => <div key={t.id} className="tkrow"><span className="grow">{t.priority === 1 && <Pill c="red">Haute</Pill>} {t.title}</span><button className="btn sm ghost" onClick={() => done(t)}>Fait</button></div>)}</div>
            <div className="toolbar"><button className="btn sm primary" onClick={() => openChat(a.slug)}><Icon name="chat" size={14} />Discuter avec {a.name}</button>{HOME[a.slug] && <a className="btn sm ghost" href={'#' + HOME[a.slug]}>Sa section</a>}<button className="btn sm ghost" onClick={() => setEd(a)}>Modifier</button><button className="btn sm ghost" onClick={() => toggle(a)}>{a.status === 'paused' ? 'Remettre en service' : 'Mettre en pause'}</button></div>
          </article>);
      })}</div> : <Empty title="Chargement des agents…" />)}
      {tab === 'journal' && <section className="card">{log.length ? <ul className="feed">{log.map(l => { const a = agentFor(l.agent, agents); const o = outText(l.output); return (
        <li key={l.id}><span className="fic">{a ? <Avatar a={a} size={28} /> : <Icon name="cog" size={16} />}</span><span className="ftxt"><b>{a ? a.name : l.agent}</b> · {l.action}{o && <button className="linkbtn small" onClick={() => setOpen(open === l.id ? null : l.id)}>{open === l.id ? ' masquer' : ' détails'}</button>}{open === l.id && <small className="agdetail">{o}</small>}</span><small className="muted" title={fmtDT(l.created_at)}>{ago(l.created_at)}</small></li>); })}</ul> : <Empty title="Rien dans le journal" />}</section>}
      {tab === 'taches' && <section className="card">{tasks.length ? <ul className="feed">{tasks.map(t => { const a = agentFor(t.created_by, agents); return (
        <li key={t.id}><span className="fic">{a ? <Avatar a={a} size={28} /> : <Icon name="check" size={16} />}</span><span className="ftxt">{t.priority === 1 && <Pill c="red">Haute</Pill>} {t.title}{t.model_id && <small className="muted"> · {models.find(m => m.id === t.model_id)?.stage_name || ''}</small>}<small className="muted"> · {a ? a.name : t.created_by}</small></span><button className="btn sm ok" onClick={() => done(t)}><Icon name="check" size={14} />Fait</button></li>); })}</ul> : <Empty title="Aucune tâche en attente de tes agents" />}</section>}
      {ed && <RecordEditor table="ai_agents" pk="slug" cols={AGENT_COLS} row={ed} title={'Modifier ' + ed.name} canDelete={false} onClose={() => setEd(null)} onSaved={m => { say(m); reload(); }} />}
      {toast}
    </div>
  );
}
