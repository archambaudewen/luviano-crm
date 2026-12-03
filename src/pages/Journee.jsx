import React, { useEffect, useState, useCallback } from 'react';
import { sb, rows, today, addDays, dayLabel, safeUrl } from '../lib/sb.js';
import { Icon, Pill, Modal, Empty, useToast } from '../ui.jsx';
import { RecordEditor } from '../Collection.jsx';
const PLAN_COLS = [
  { k: 'title', l: 'Tâche', required: true, wide: true },
  { k: 'day', l: 'Jour', type: 'date', required: true },
  { k: 'category', l: 'Catégorie', type: 'select', required: true, opts: [['agence', 'Agence'], ['marketing', 'Marketing'], ['coaching', 'Coaching'], ['admin', 'Admin'], ['perso', 'Perso']] },
  { k: 'priority', l: 'Priorité', type: 'select', required: true, opts: [['1', 'Haute'], ['2', 'Normale'], ['3', 'Basse']] },
  { k: 'est_minutes', l: 'Durée estimée (min)', type: 'num' },
  { k: 'done', l: 'Fait', type: 'bool' },
  { k: 'help_title', l: 'Titre de l\'aide' },
  { k: 'help_url', l: 'Lien utile', type: 'url' },
  { k: 'help_body', l: 'Aide ou texte prêt à copier', type: 'textarea', rows: 5 },
  { k: 'note', l: 'Note', type: 'textarea', rows: 2 }
];

const SRC = { lea: 'Léa', eva: 'Eva', theo: 'Théo', max: 'Max', sasha: 'Sasha', jarvis: 'Jarvis', archi: 'toi', report: 'reportée', routine: 'routine' };
const CAT = { agence: ['Agence', 'blue'], marketing: ['Marketing', 'gold'], coaching: ['Coaching', 'green'], admin: ['Admin', 'dark'], perso: ['Perso', 'gray'] };

export default function Journee() {
  const [editT, setEditT] = useState(null);
  const [day, setDay] = useState(today());
  const [plan, setPlan] = useState(null);
  const [hist, setHist] = useState([]);
  const [check, setCheck] = useState(null);
  const [goal, setGoal] = useState(15);
  const [add, setAdd] = useState(null);
  const [help, setHelp] = useState(null);
  const [pool, setPool] = useState([]);
  const [agency, setAgency] = useState([]);
  const [ptab, setPtab] = useState('sugg');
  const [quick, setQuick] = useState('');
  const [toast, say] = useToast();

  const load = useCallback(async () => {
    try {
      if (day === today()) { await sb.rpc('plan_rollover', { p_day: day }); }
      const [p, h, c, g, pl, tk] = await Promise.all([
        rows(sb.from('daily_plan').select('*').eq('day', day).eq('in_day', true).order('done').order('priority').order('sort')),
        rows(sb.from('daily_plan').select('day,done').eq('in_day', true).gte('day', addDays(today(), -27))),
        rows(sb.from('daily_checkins').select('*').eq('day', day)),
        rows(sb.from('agency_settings').select('value').eq('key', 'daily_task_goal')),
        rows(sb.from('daily_plan').select('*').eq('in_day', false).eq('done', false).gte('day', addDays(today(), -7)).order('day', { ascending: false }).order('priority')),
        rows(sb.from('tasks').select('id,title,description,pole,priority,due_date,status,created_by').in('status', ['todo', 'doing']).order('priority').order('due_date', { nullsFirst: false }))
      ]);
      const seen = new Set(); setPool(pl.filter(t => { const k = t.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }));
      const inDay = new Set(p.map(t => t.task_id).filter(Boolean)); setAgency(tk.filter(t => !inDay.has(t.id)));
      setPlan(p); setCheck(c[0] || { day }); setGoal(Number(g[0]?.value) || 15);
      const by = {}; for (const r of h) { by[r.day] = by[r.day] || { t: 0, d: 0 }; by[r.day].t++; if (r.done) by[r.day].d++; }
      setHist(Array.from({ length: 28 }, (_, i) => { const d = addDays(today(), i - 27); return { day: d, ...(by[d] || { t: 0, d: 0 }) }; }));
    } catch (e) { say('Erreur : ' + e.message); }
  }, [day, say]);
  useEffect(() => { load(); }, [load]);

  async function toggle(t) {
    const { error } = await sb.from('daily_plan').update({ done: !t.done, done_at: t.done ? null : new Date().toISOString() }).eq('id', t.id);
    if (!error && t.task_id) await sb.from('tasks').update({ status: t.done ? 'todo' : 'done', done_at: t.done ? null : new Date().toISOString() }).eq('id', t.task_id);
    if (error) say('Erreur : ' + error.message); else load();
  }
  // Mettre une suggestion ou une tâche de l'agence dans la journée affichée
  async function pick(t) {
    const { error } = await sb.from('daily_plan').update({ in_day: true, day }).eq('id', t.id);
    if (error) say('Erreur : ' + error.message); else { say('Ajoutée à ta journée.'); load(); }
  }
  async function pickTask(t) {
    const { error } = await sb.from('daily_plan').insert({ day, title: t.title, category: 'agence', priority: t.priority === 1 ? 1 : 2, source: 'archi', task_id: t.id, note: t.description || null, sort: 40, in_day: true });
    if (error) say('Erreur : ' + error.message); else { say('Ajoutée à ta journée.'); load(); }
  }
  async function unpick(t) {
    const { error } = t.task_id && t.source === 'archi' ? await sb.from('daily_plan').delete().eq('id', t.id) : await sb.from('daily_plan').update({ in_day: false }).eq('id', t.id);
    if (error) say('Erreur : ' + error.message); else { say('Remise dans la liste.'); setHelp(null); load(); }
  }
  async function dismiss(t) {
    const { error } = await sb.from('daily_plan').delete().eq('id', t.id);
    if (error) say('Erreur : ' + error.message); else load();
  }
  async function quickAdd(toDay) {
    const title = quick.trim(); if (!title) return;
    const { error } = await sb.from('daily_plan').insert({ day, title, category: 'agence', priority: 2, source: 'archi', sort: 50, in_day: toDay });
    if (error) say('Erreur : ' + error.message); else { setQuick(''); say(toDay ? 'Ajoutée à ta journée.' : 'Ajoutée à la liste.'); load(); }
  }
  async function remove(t) { const { error } = await sb.from('daily_plan').delete().eq('id', t.id); if (error) say('Erreur : ' + error.message); else { setHelp(null); load(); } }
  async function move(t, d) { const { error } = await sb.from('daily_plan').update({ day: d, carried_from: t.day }).eq('id', t.id); if (error) say('Erreur : ' + error.message); else { say('Décalée à ' + dayLabel(d).toLowerCase() + '.'); setHelp(null); load(); } }
  async function saveNew() {
    const body = { day, title: add.title.trim(), category: add.category, priority: +add.priority, est_minutes: +add.est_minutes || null, source: 'archi', sort: 50, note: add.note || null, in_day: true };
    const { error } = await sb.from('daily_plan').insert(body);
    if (error) say('Erreur : ' + error.message); else { setAdd(null); load(); }
  }
  async function saveCheck(patch) {
    const body = { ...check, ...patch, day }; setCheck(body);
    const { error } = await sb.from('daily_checkins').upsert(body);
    if (error) say('Erreur : ' + error.message);
  }

  if (!plan) return <div className="skeleton">Chargement de ta journée…</div>;
  const done = plan.filter(t => t.done).length, total = plan.length, mins = plan.filter(t => !t.done).reduce((a, t) => a + (t.est_minutes || 0), 0);
  const pct = Math.min(100, done / Math.max(goal, 1) * 100);
  const best = [...hist].sort((a, b) => b.d - a.d)[0];
  const maxH = Math.max(goal, ...hist.map(h => h.t));

  return (
    <div className="stack">
      <div className="pagehead">
        <div><h1>{day === today() ? 'Ma journée' : dayLabel(day)}</h1><p className="muted">{done} tâche(s) faite(s) sur {total} · objectif {goal} par jour{mins ? ' · reste environ ' + Math.round(mins / 6) / 10 + ' h' : ''}</p></div>
        <div className="toolbar"><button className="btn ghost" onClick={() => setDay(addDays(day, -1))} aria-label="Jour précédent">←</button><input type="date" value={day} onChange={e => e.target.value && setDay(e.target.value)} aria-label="Jour" /><button className="btn ghost" onClick={() => setDay(addDays(day, 1))} aria-label="Jour suivant">→</button>{day !== today() && <button className="btn" onClick={() => setDay(today())}>Aujourd'hui</button>}</div>
      </div>
      <section className="kpis">
        <div className="kpi hero"><span>Progression du jour</span><b>{done} / {goal}</b><div className="bar big"><i className={pct >= 100 ? 'ok' : pct >= 50 ? 'mid' : 'low'} style={{ width: pct + '%' }} /></div><small>{done >= goal ? 'Objectif atteint, continue.' : 'Encore ' + (goal - done) + ' pour atteindre ton objectif.'}</small></div>
        <div className="kpi"><span>Zéro scroll</span><b>{check?.scroll_slips == null ? '—' : check.scroll_slips === 0 ? 'Oui' : check.scroll_slips + ' écart(s)'}</b><div className="toolbar"><button className="btn sm" onClick={() => saveCheck({ scroll_slips: 0 })}>Zéro</button><button className="btn sm ghost" onClick={() => saveCheck({ scroll_slips: (check?.scroll_slips || 0) + 1 })}>+1 écart</button></div></div>
        <div className="kpi"><span>Blocs de concentration</span><b>{check?.focus_blocks || 0}</b><div className="toolbar"><button className="btn sm" onClick={() => saveCheck({ focus_blocks: (check?.focus_blocks || 0) + 1 })}>+1 bloc</button></div></div>
        <div className="kpi"><span>Meilleur jour (28 j)</span><b>{best?.d || 0}</b><small>{best?.d ? dayLabel(best.day) : '—'}</small></div>
      </section>

      <section className="card">
        <div className="cardhead"><h2>Tâches</h2><button className="btn primary" onClick={() => setAdd({ title: '', category: 'agence', priority: 2, est_minutes: 30 })}><Icon name="plus" />Ajouter</button></div>
        {plan.length ? <ul className="plan-list">{plan.map(t => (
          <li key={t.id} className={t.done ? 'done' : ''}>
            <button className={'checkbox' + (t.done ? ' on' : '')} onClick={() => toggle(t)} aria-label={t.done ? 'Remettre à faire' : 'Marquer comme fait'}>{t.done && <Icon name="check" size={14} />}</button>
            <button className="ptitle" onClick={() => setHelp(t)}>
              <b>{t.title}</b>
              <span className="pmeta">{t.priority === 1 && !t.done && <Pill c="red">Priorité</Pill>}<Pill c={(CAT[t.category] || CAT.agence)[1]}>{(CAT[t.category] || CAT.agence)[0]}</Pill>{t.est_minutes ? <small className="muted">{t.est_minutes} min</small> : null}{t.carried_from && <small className="muted">reportée</small>}{(t.help_body || t.note) && <small className="muted">· En savoir plus</small>}</span>
            </button>
          </li>))}</ul> : <Empty title="Ta journée est vide">Choisis tes tâches dans « Toutes les tâches » juste en dessous, ou écris-en une.</Empty>}
      </section>

      <section className="card">
        <div className="cardhead"><h2>Toutes les tâches</h2><small className="muted">Choisis ce que tu fais {day === today() ? "aujourd'hui" : 'ce jour-là'}</small></div>
        <div className="quickadd">
          <input value={quick} onChange={e => setQuick(e.target.value)} onKeyDown={e => e.key === 'Enter' && quickAdd(true)} placeholder="Écris une tâche…" aria-label="Nouvelle tâche" />
          <button className="btn primary" disabled={!quick.trim()} onClick={() => quickAdd(true)}>Dans ma journée</button>
          <button className="btn" disabled={!quick.trim()} onClick={() => quickAdd(false)}>Dans la liste</button>
        </div>
        <div className="tabs sm">
          <button className={ptab === 'sugg' ? 'on' : ''} onClick={() => setPtab('sugg')}>Suggestions ({pool.length})</button>
          <button className={ptab === 'agence' ? 'on' : ''} onClick={() => setPtab('agence')}>Tâches de l'agence ({agency.length})</button>
        </div>
        {ptab === 'sugg' && (pool.length ? <ul className="pool-list">{pool.map(t => (
          <li key={t.id}>
            <button className="ptitle" onClick={() => setHelp({ ...t, _pool: true })}>
              <b>{t.title}</b>
              <span className="pmeta">{t.priority === 1 && <Pill c="red">Priorité</Pill>}<Pill c={(CAT[t.category] || CAT.agence)[1]}>{(CAT[t.category] || CAT.agence)[0]}</Pill>{t.est_minutes ? <small className="muted">{t.est_minutes} min</small> : null}<small className="muted">par {SRC[t.source] || t.source}</small>{(t.help_body || t.note) && <small className="muted">· En savoir plus</small>}</span>
            </button>
            <button className="btn sm primary" onClick={() => pick(t)}><Icon name="plus" />Ma journée</button>
            <button className="btn sm ghost" onClick={() => dismiss(t)} aria-label="Écarter" title="Écarter"><Icon name="x" /></button>
          </li>))}</ul> : <Empty title="Aucune suggestion">Les agents et toi ajoutez ici des tâches à faire un jour ou l'autre.</Empty>)}
        {ptab === 'agence' && (agency.length ? <ul className="pool-list">{agency.map(t => (
          <li key={t.id}>
            <div className="ptitle"><b>{t.title}</b><span className="pmeta">{t.priority === 1 && <Pill c="red">Priorité</Pill>}{t.pole && <Pill c="gray">{t.pole}</Pill>}{t.due_date && <small className="muted">pour le {dayLabel(t.due_date).toLowerCase()}</small>}</span></div>
            <button className="btn sm primary" onClick={() => pickTask(t)}><Icon name="plus" />Ma journée</button>
          </li>))}</ul> : <Empty title="Aucune tâche ouverte" />)}
      </section>

      <div className="two">
        <section className="card"><div className="cardhead"><h2>Bilan du jour</h2></div>
          {[['intention', 'Mon intention du jour'], ['win', 'Ma victoire'], ['lesson', 'Ce que je retiens']].map(([k, l]) => <div key={k}><label htmlFor={'ck' + k}>{l}</label><textarea id={'ck' + k} rows="2" defaultValue={check?.[k] || ''} onBlur={e => e.target.value !== (check?.[k] || '') && saveCheck({ [k]: e.target.value })} /></div>)}
          <label htmlFor="cken">Énergie (1 à 5)</label><input id="cken" type="range" min="1" max="5" value={check?.energy || 3} onChange={e => saveCheck({ energy: +e.target.value })} />
        </section>
        <section className="card"><div className="cardhead"><h2>4 dernières semaines</h2></div>
          <div className="histo">{hist.map(h => <div key={h.day} title={dayLabel(h.day) + ' : ' + h.d + '/' + h.t}><i style={{ height: (h.t / maxH * 100) + '%' }} className="tot" /><i style={{ height: (h.d / maxH * 100) + '%' }} className={'dn' + (h.d >= goal ? ' ok' : '')} /></div>)}<span className="goalline" style={{ bottom: (goal / maxH * 100) + '%' }} /></div>
          <p className="muted small">Barre pleine : tâches faites. Ligne : ton objectif de {goal} par jour.</p>
        </section>
      </div>

      {add && <Modal title="Nouvelle tâche" onClose={() => setAdd(null)}>
        <label htmlFor="nt">Tâche</label><input id="nt" value={add.title} onChange={e => setAdd({ ...add, title: e.target.value })} autoFocus />
        <div className="form2"><div><label htmlFor="nc">Catégorie</label><select id="nc" value={add.category} onChange={e => setAdd({ ...add, category: e.target.value })}>{Object.entries(CAT).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></div>
          <div><label htmlFor="np">Priorité</label><select id="np" value={add.priority} onChange={e => setAdd({ ...add, priority: e.target.value })}><option value="1">Haute</option><option value="2">Normale</option><option value="3">Basse</option></select></div></div>
        <label htmlFor="nm">Durée estimée (min)</label><input id="nm" type="number" value={add.est_minutes} onChange={e => setAdd({ ...add, est_minutes: e.target.value })} />
        <label htmlFor="nn">Note</label><textarea id="nn" rows="2" value={add.note || ''} onChange={e => setAdd({ ...add, note: e.target.value })} />
        <div className="modalfoot"><button className="btn ghost" onClick={() => setAdd(null)}>Annuler</button><button className="btn primary" disabled={!add.title.trim()} onClick={saveNew}>Ajouter</button></div>
      </Modal>}
      {help && <Modal title={help.title} onClose={() => setHelp(null)}>
        {help.help_title && <h3 className="h3">{help.help_title}</h3>}
        {help.help_body && <p className="pre">{help.help_body}</p>}
        {help.note && <p className="pre muted">{help.note}</p>}
        {safeUrl(help.help_url) && <p><a href={help.help_url} target="_blank" rel="noopener">Ouvrir le lien</a></p>}
        {!help.help_body && !help.note && <p className="muted">Pas de détail pour cette tâche.</p>}
        {help._pool ? <div className="modalfoot"><button className="btn ghost danger" onClick={() => remove(help)}><Icon name="trash" />Supprimer</button><span className="grow" /><button className="btn primary" onClick={() => { pick(help); setHelp(null); }}><Icon name="plus" />Ajouter à ma journée</button></div> : <div className="modalfoot"><button className="btn ghost danger" onClick={() => remove(help)}><Icon name="trash" />Supprimer</button><button className="btn ghost" onClick={() => unpick(help)}>Retirer de ma journée</button><button className="btn ghost" onClick={() => { setEditT({ ...help, priority: String(help.priority) }); setHelp(null); }}><Icon name="cog" />Modifier</button><span className="grow" /><button className="btn ghost" onClick={() => move(help, addDays(help.day, 1))}>Décaler à demain</button><button className="btn primary" onClick={() => { toggle(help); setHelp(null); }}>{help.done ? 'Remettre à faire' : 'Fait'}</button></div>}
      </Modal>}
      {editT && <RecordEditor table="daily_plan" cols={PLAN_COLS} row={editT} title="Modifier la tâche" beforeSave={b => { b.priority = Number(b.priority) || 2; }} onClose={() => setEditT(null)} onSaved={m => { say(m); load(); }} />}
      {toast}
    </div>
  );
}
