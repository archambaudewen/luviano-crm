import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Collection, { SubPage } from '../Collection.jsx';
import { sb, rows, today, addDays, dayLabel, fmtMoney, fmtDT, ago, copyText, isEnglish, safeUrl, STATUS, KIND, isLate } from '../lib/sb.js';
import { Icon, Modal, ModelChips, ModelSelect, Pill, Empty, useToast } from '../ui.jsx';
import { Avatar } from '../lib/agents.jsx';

const S = (...o) => o;
const pick = (tabs, sub) => (tabs.some(t => t[0] === sub) ? sub : tabs[0][0]);
const nameOf = (models, id) => models.find(m => m.id === id)?.stage_name || '';
const inModels = (models, id) => !id || models.some(m => m.id === id);

/* ================= LIVE ================= */
const KIND_IC = { demande: 'inbox', statut: 'check', requete: 'chat', custom: 'box', upload: 'upload', post: 'send', tache: 'check' };

export function Live({ models, allModels }) {
  const [feed, setFeed] = useState(null);
  const [team, setTeam] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [posts, setPosts] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [agents, setAgents] = useState([]);
  const [alog, setAlog] = useState([]);
  const [atasks, setAtasks] = useState([]);
  const [stats, setStats] = useState(null);
  const [sel, setSel] = useState(null);
  const [err, setErr] = useState('');
  const t = today();
  const load = useCallback(async () => {
    try {
      const since = new Date(t + 'T00:00:00').toISOString();
      const [a, tm, sh, dp, tk, co] = await Promise.all([
        rows(sb.from('activity').select('*').order('at', { ascending: false }).limit(200)),
        rows(sb.from('team_members').select('id,display_name,role,status').neq('role', 'owner').order('role').order('display_name')),
        rows(sb.from('shifts').select('*').gte('ends_at', since).order('starts_at')),
        rows(sb.from('daily_posts').select('*').eq('day', t)),
        rows(sb.from('tasks').select('id,title,assigned_to,model_id,done_at,status').gte('done_at', since)),
        rows(sb.from('custom_orders').select('model_id,created_at').gte('created_at', since))
      ]);
      const soft = q => q.then(r => r.data || [], () => []);
      const [ag, al, at] = await Promise.all([
        soft(sb.from('ai_agents').select('slug,name,role,color,status,aliases,sort').order('sort')),
        soft(sb.from('agent_log').select('id,agent,action,output,created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(200)),
        soft(sb.from('tasks').select('id,title,created_by,created_at').gte('created_at', since).or('created_by.ilike.Auto%,created_by.ilike.agent:%'))
      ]);
      setAgents(ag); setAlog(al); setAtasks(at);
      const mine = r => inModels(models, r.model_id);
      setFeed(a.filter(mine)); setTeam(tm.filter(x => !['ended', 'inactive', 'left'].includes(x.status))); setShifts(sh); setPosts(dp.filter(mine)); setTasks(tk);
      const now = Date.now();
      setStats({
        shift: new Set(sh.filter(x => new Date(x.starts_at).getTime() <= now && new Date(x.ends_at).getTime() >= now).map(x => x.member_id)).size,
        received: a.filter(r => mine(r) && r.at >= since && /reçu/.test(r.text || '')).length,
        customs: co.filter(mine).length
      });
      setErr('');
    } catch (e) { setErr(e.message); }
  }, [models, t]);
  useEffect(() => { load(); const i = setInterval(load, 15000); return () => clearInterval(i); }, [load]);
  useEffect(() => {
    const ch = sb.channel('live-activity').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity' }, p => {
      if (inModels(models, p.new.model_id)) setFeed(f => [p.new, ...(f || [])].slice(0, 200));
    }).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [models]);

  const since = new Date(t + 'T00:00:00').toISOString();
  const hm = d => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const agentMatch = (ag, name) => { const n = String(name || '').toLowerCase().replace(/^auto · |^agent:/, ''); return [ag.name, ag.role, ag.slug, ...(ag.aliases || [])].some(x => x && String(x).toLowerCase() === n); };
  const outText = o => !o ? '' : typeof o === 'string' ? o : o.text || o.message || o.reason || '';
  const actionsOf = node => {
    if (node.kind === 'agent') {
      const ag = node.ag;
      return [
        ...alog.filter(l => agentMatch(ag, l.agent)).map(l => ({ at: l.created_at, text: l.action, detail: outText(l.output) })),
        ...atasks.filter(k => agentMatch(ag, k.created_by)).map(k => ({ at: k.created_at, text: 'Tâche créée : ' + k.title }))
      ].sort((a, b) => String(b.at).localeCompare(String(a.at)));
    }
    if (node.kind === 'model') return (feed || []).filter(a => a.model_id === node.id && a.at >= since).map(a => ({ at: a.at, text: a.text }));
    const out = [];
    for (const x of shifts.filter(x => x.member_id === node.id)) out.push({ at: x.starts_at, text: 'Shift ' + hm(x.starts_at) + ' → ' + hm(x.ends_at) + (x.model_id ? ' sur ' + nameOf(allModels, x.model_id) : '') + (x.revenue ? ' · ' + fmtMoney(x.revenue) : '') });
    for (const p of posts.filter(p => p.status === 'posted' && p.posted_by && p.posted_by.toLowerCase() === node.name.toLowerCase())) out.push({ at: p.created_at, text: 'A posté sur @' + p.account_handle });
    for (const k of tasks.filter(k => k.assigned_to === node.id)) out.push({ at: k.done_at, text: 'Tâche faite : ' + k.title });
    return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  };
  const now = Date.now();
  const left = team.map(m => ({ kind: 'team', id: m.id, name: m.display_name, role: { va: 'VA', chatter: 'Chatter', manager: 'Manager' }[m.role] || m.role, onShift: shifts.some(x => x.member_id === m.id && new Date(x.starts_at).getTime() <= now && new Date(x.ends_at).getTime() >= now) }));
  const right = models.map(m => ({ kind: 'model', id: m.id, name: m.stage_name, role: 'Créatrice' }));
  const bottom = agents.map(ag => ({ kind: 'agent', id: 'ag-' + ag.slug, name: ag.name, role: ag.role, color: ag.color, paused: ag.status !== 'active', ag }));
  for (const n of [...left, ...right, ...bottom]) n.count = actionsOf(n).length;
  const agentsActive = bottom.filter(n => n.count).length;

  return (
    <SubPage title="Live" intro="Toutes les actions de l'agence, en direct, avec l'heure.">
      {err && <div className="alert">{err}</div>}
      <div className="livechips"><span><span className="livedot" />En direct</span><span><b>{stats?.shift ?? 0}</b> en shift</span><span><b>{stats?.received ?? 0}</b> contenus reçus</span><span><b>{stats?.customs ?? 0}</b> customs demandées</span>{bottom.length > 0 && <span><b>{agentsActive}</b> agent(s) IA actif(s)</span>}<span className="muted small">Mise à jour toutes les 15 s</span></div>
      <section className="card livemap">
        {(() => { const act = n => n.count > 0 || n.onShift; const L = left.filter(act), R = right.filter(act), B = bottom.filter(act); return L.length + R.length + B.length ? <LiveGraph left={L} right={R} bottom={B} sel={sel} onSel={setSel} /> : <Empty title="Personne n'est actif pour l'instant">Dès qu'un membre de l'équipe commence un shift ou poste, qu'une créatrice envoie du contenu ou qu'un agent IA travaille, il apparaît ici. La page se met à jour toute seule.</Empty>; })()}
        {sel && (() => { const n = [...left, ...right, ...bottom].find(x => x.id === sel); if (!n) return null; const acts = actionsOf(n); return (
          <div className="livepanel" role="region" aria-label={'Actions de ' + n.name}>
            <div className="cardhead"><div><b>{n.name}</b> <small className="muted">{n.kind === 'agent' ? 'Agent IA · ' : ''}{n.role}{n.onShift ? ' · en shift' : ''}{n.paused ? ' · en pause' : ''}</small></div><button className="iconbtn" onClick={() => setSel(null)} aria-label="Fermer"><Icon name="x" /></button></div>
            {acts.length ? <ul className="feed">{acts.map((a, i) => <li key={i}><small className="muted">{hm(a.at)}</small><span className="ftxt"><b>{a.text}</b>{a.detail && <small className="agdetail">{a.detail}</small>}</span></li>)}</ul> : <p className="muted small">Aucune action aujourd'hui.</p>}
          </div>); })()}
      </section>
      <section className="card">
        <div className="cardhead"><h2>Fil de l'agence</h2><span className="muted small">Se met à jour tout seul</span></div>
        {!feed ? <div className="skeleton">Chargement…</div> : feed.length || alog.length ? <ul className="feed">{[...feed.map(a => ({ ...a, k: 'a' + a.id })), ...alog.map(l => ({ k: 'l' + l.id, at: l.created_at, kind: 'agent', agent: l.agent, text: l.action }))].sort((x, y) => String(y.at).localeCompare(String(x.at))).slice(0, 60).map(a => (
          <li key={a.k}><span className="fic"><Icon name={a.kind === 'agent' ? 'cog' : (KIND_IC[a.kind] || 'pulse')} size={16} /></span><span className="ftxt">{a.kind === 'agent' ? <b>{(agents.find(g => agentMatch(g, a.agent)) || {}).name || a.agent} (IA) · </b> : a.model_id && <b>{nameOf(allModels, a.model_id)} · </b>}{a.text}</span><small className="muted" title={fmtDT(a.at)}>{ago(a.at)}</small></li>
        ))}</ul> : <Empty title="Rien pour l'instant">Dès qu'une demande, un fichier, un custom ou une requête bouge, ça s'affiche ici.</Empty>}
      </section>
    </SubPage>
  );
}

const NODE_COLORS = { VA: '#e7b6f2', Chatter: '#f5b3d4', Manager: '#9fb8ff', Créatrice: ['#67d3f0', '#f5b3d4', '#f3a9c8', '#d9b8f5', '#9ea3ff', '#b6a6ff'] };
const initials = n => n.split(/[\s&]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();

function LiveGraph({ left, right, bottom = [], sel, onSel }) {
  const W = 1000, rows_ = Math.max(left.length, right.length, 1), H0 = Math.max(240, rows_ * 86 + 50), cx = W / 2, cy = H0 / 2;
  const perRow = 8, aRows = Math.ceil(bottom.length / perRow), H = H0 + (aRows ? 70 + aRows * 112 : 0);
  const B = bottom.map((n, i) => { const r = Math.floor(i / perRow), inRow = Math.min(perRow, bottom.length - r * perRow), c = i % perRow; return { ...n, x: (W / inRow) * (c + 0.5), y: H0 + 70 + r * 112 }; });
  const acurve = n => `M${n.x},${n.y - 26} C${n.x},${(n.y + cy) / 2} ${cx},${cy + 120} ${cx},${cy + 68}`;
  const anode = n => {
    const on = sel === n.id;
    return (
      <g key={n.id} className={'lnode' + (on ? ' on' : '') + (n.paused ? ' paused' : '')} role="button" tabIndex={0} aria-label={'Agent IA ' + n.name + ', ' + n.role + ', ' + (n.count ? n.count + ' action(s) aujourd\'hui' : 'aucune action aujourd\'hui')} onClick={() => onSel(on ? null : n.id)} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && onSel(on ? null : n.id)}>
        <title>{n.role + (n.count ? ' · ' + n.count + ' action(s) aujourd\'hui' : ' · aucune action aujourd\'hui')}</title>
        <circle cx={n.x} cy={n.y} r="27" fill={n.color || '#6a4c93'} stroke={on ? '#fff' : 'none'} strokeWidth="3" />
        <Avatar a={n.ag} size={50} x={n.x - 25} y={n.y - 25} />
        {n.count > 0 && <><circle cx={n.x + 22} cy={n.y - 22} r="10" fill="#4cc38a" /><text x={n.x + 22} y={n.y - 18} textAnchor="middle" className="lbadge">{n.count}</text></>}
        <text x={n.x} y={n.y + 44} textAnchor="middle" className="lname sm">{n.name}</text>
        <text x={n.x} y={n.y + 62} textAnchor="middle" className="lrole sm">{n.role.length > 20 ? n.role.slice(0, 19) + '…' : n.role}</text>
      </g>);
  };
  const place = (list, x) => list.map((n, i) => ({ ...n, x, y: list.length === 1 ? cy : 50 + i * ((H0 - 100) / (list.length - 1)) }));
  const L = place(left, 90), R = place(right, 910);
  const curve = (n, side) => { const x1 = side === 'L' ? n.x + 205 : n.x - 205, x2 = side === 'L' ? cx - 70 : cx + 70; const mx = (x1 + x2) / 2; return `M${x1},${n.y} C${mx},${n.y} ${mx},${cy} ${x2},${cy}`; };
  const node = (n, side, i) => {
    const col = n.kind === 'model' ? NODE_COLORS.Créatrice[i % 6] : (NODE_COLORS[n.role] || '#c9b8d8');
    const on = sel === n.id, tx = side === 'L' ? n.x + 46 : n.x - 46, anchor = side === 'L' ? 'start' : 'end';
    return (
      <g key={n.id} className={'lnode' + (on ? ' on' : '')} role="button" tabIndex={0} aria-label={n.name + ', ' + n.role + ', ' + (n.count ? n.count + ' action(s) aujourd\'hui' : 'aucune action aujourd\'hui')} onClick={() => onSel(on ? null : n.id)} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && onSel(on ? null : n.id)}>
        <title>{n.count ? n.count + ' action(s) aujourd\'hui' : 'Aucune action aujourd\'hui'}</title>
        <circle cx={n.x} cy={n.y} r="30" fill={col} stroke={on ? '#fff' : 'none'} strokeWidth="3" />
        {n.onShift && <circle cx={n.x + (side === 'L' ? -22 : 22)} cy={n.y - 22} r="7" fill="#4cc38a" stroke="#120d14" strokeWidth="2" />}
        <text x={n.x} y={n.y + 6} textAnchor="middle" className="lini">{initials(n.name)}</text>
        <text x={tx} y={n.y - 3} textAnchor={anchor} className="lname">{n.name.length > 18 ? n.name.slice(0, 17) + '…' : n.name}</text>
        <text x={tx} y={n.y + 19} textAnchor={anchor} className="lrole">{n.role}{n.count ? ' · ' + n.count + ' aujourd\'hui' : ''}</text>
      </g>);
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="lgraph" role="img" aria-label="Carte de l'agence en direct">
      <defs><radialGradient id="lglow"><stop offset="0%" stopColor="#8b7bff" stopOpacity=".55" /><stop offset="100%" stopColor="#8b7bff" stopOpacity="0" /></radialGradient></defs>
      {B.length > 0 && <text x="24" y={H0 + 22} className="lsect">AGENTS IA</text>}
      {B.map(n => <path key={'b' + n.id} d={acurve(n)} className={'lline ai' + (n.count ? ' act' : '') + (sel === n.id ? ' on' : '')} />)}
      {L.map(n => <path key={'l' + n.id} d={curve(n, 'L')} className={'lline' + (n.count || n.onShift ? ' act' : '') + (sel === n.id ? ' on' : '')} />)}
      {R.map(n => <path key={'r' + n.id} d={curve(n, 'R')} className={'lline' + (n.count ? ' act' : '') + (sel === n.id ? ' on' : '')} />)}
      <circle cx={cx} cy={cy} r="110" fill="url(#lglow)" />
      <circle cx={cx} cy={cy} r="68" className="lcenter" />
      <text x={cx} y={cy - 2} textAnchor="middle" className="lctitle">Agence</text>
      <text x={cx} y={cy + 22} textAnchor="middle" className="lcsub">en direct</text>
      {L.map((n, i) => node(n, 'L', i))}
      {R.map((n, i) => node(n, 'R', i))}
      {B.map(anode)}
      {!left.length && <text x="190" y={cy} textAnchor="middle" className="lrole">Ajoute l'équipe dans Équipe</text>}
    </svg>
  );
}

/* ================= ROADMAP ================= */
const PHASES = [['idea', 'Idées'], ['todo', 'À lancer'], ['doing', 'En cours'], ['done', 'Fait']];
const LAUNCH_PLAN = [
  'Onboarding signé et fiche personnelle remplie', 'Positionnement validé (niche, persona, voix)', 'Fiche chatting complète (prix, limites, histoire)',
  'Compte OnlyFans prêt et branché sur Infloww', '3 comptes de référence ajoutés dans le Radar', 'Comptes Instagram VA créés et chauffés',
  'Premier batch de contenu tourné (scripts + Reels)', 'Lancement Reddit', 'Lancement Twitter / X', 'Lancement TikTok',
  'Liens de suivi en place sur chaque compte', 'Premier mois : objectif de revenu atteint'
];

export function Roadmap({ models }) {
  const [items, setItems] = useState(null);
  const [mid, setMid] = useState(models.length === 1 ? models[0].id : null);
  const [edit, setEdit] = useState(null);
  const [toast, say] = useToast();
  const load = useCallback(async () => { try { setItems(await rows(sb.from('roadmap_items').select('*').order('sort').order('due_date', { nullsFirst: false }))); } catch (e) { say('Erreur : ' + e.message); } }, [say]);
  useEffect(() => { load(); }, [load]);
  const list = (items || []).filter(r => (mid === 'agence' ? !r.model_id : mid ? r.model_id === mid : inModels(models, r.model_id)));
  async function save(r) {
    const body = { title: r.title.trim(), model_id: r.model_id || null, phase: r.phase, due_date: r.due_date || null, owner: r.owner || null, notes: r.notes || null, done_at: r.phase === 'done' ? (r.done_at || new Date().toISOString()) : null };
    const { error } = r.id ? await sb.from('roadmap_items').update(body).eq('id', r.id) : await sb.from('roadmap_items').insert(body);
    if (error) say('Erreur : ' + error.message); else { setEdit(null); load(); }
  }
  async function move(r, dir) {
    const i = PHASES.findIndex(p => p[0] === r.phase) + dir; if (i < 0 || i >= PHASES.length) return;
    await save({ ...r, phase: PHASES[i][0] });
  }
  async function remove(r) { const { error } = await sb.from('roadmap_items').delete().eq('id', r.id); if (error) say('Erreur : ' + error.message); else { setEdit(null); load(); } }
  async function seed() {
    if (!mid || mid === 'agence') { say('Choisis d\'abord une créatrice.'); return; }
    const have = new Set((items || []).filter(r => r.model_id === mid).map(r => r.title));
    const add = LAUNCH_PLAN.filter(t => !have.has(t)).map((t, i) => ({ model_id: mid, title: t, phase: 'todo', sort: i }));
    if (!add.length) { say('Son plan de lancement est déjà là.'); return; }
    const { error } = await sb.from('roadmap_items').insert(add);
    if (error) say('Erreur : ' + error.message); else { say(add.length + ' étapes ajoutées.'); load(); }
  }
  const pct = list.length ? Math.round(list.filter(r => r.phase === 'done').length / list.length * 100) : 0;
  return (
    <SubPage title="Roadmap" intro="Le plan de chaque créatrice et de l'agence, étape par étape." actions={<div className="toolbar"><button className="btn" onClick={seed}><Icon name="map" />Ajouter le plan de lancement type</button><button className="btn primary" onClick={() => setEdit({ title: '', phase: 'todo', model_id: mid && mid !== 'agence' ? mid : '' })}><Icon name="plus" />Nouvelle étape</button></div>}>
      <div className="chips">
        {models.length > 1 && <button className={!mid ? 'chip on' : 'chip'} onClick={() => setMid(null)}>Tout</button>}
        <button className={mid === 'agence' ? 'chip on' : 'chip'} onClick={() => setMid('agence')}>Agence</button>
        {models.map(m => <button key={m.id} className={mid === m.id ? 'chip on' : 'chip'} onClick={() => setMid(m.id)}><span className="mini">{m.stage_name[0]}</span>{m.stage_name}</button>)}
      </div>
      {list.length > 0 && <div className="progress" aria-label={'Avancement ' + pct + ' %'}><i style={{ width: pct + '%' }} /><span>{pct} % fait</span></div>}
      {!items ? <div className="skeleton">Chargement…</div> : (
        <div className="kanban">
          {PHASES.map(([k, l], pi) => {
            const col = list.filter(r => r.phase === k);
            return (
              <section key={k} className="kcol">
                <div className="kcolhead"><b>{l}</b><i>{col.length}</i></div>
                {col.map(r => (
                  <article key={r.id} className={'kcard' + (r.due_date && r.due_date < today() && k !== 'done' ? ' late' : '')}>
                    <button className="kmain" onClick={() => setEdit({ ...r })}><b>{r.title}</b>
                      <small className="muted">{r.model_id ? nameOf(models, r.model_id) || 'Créatrice' : 'Agence'}{r.due_date ? ' · ' + dayLabel(r.due_date) : ''}{r.owner ? ' · ' + r.owner : ''}</small></button>
                    <span className="kmove">{pi > 0 && <button className="iconbtn" title="Reculer" onClick={() => move(r, -1)}>‹</button>}{pi < PHASES.length - 1 && <button className="iconbtn" title="Avancer" onClick={() => move(r, 1)}>›</button>}</span>
                  </article>
                ))}
                {!col.length && <p className="muted small kempty">Vide</p>}
              </section>
            );
          })}
        </div>
      )}
      {edit && <Modal title={edit.id ? 'Étape' : 'Nouvelle étape'} onClose={() => setEdit(null)}>
        <label htmlFor="rt">Étape</label><input id="rt" value={edit.title} onChange={e => setEdit({ ...edit, title: e.target.value })} />
        <div className="form2">
          <div><label htmlFor="rm">Pour</label><select id="rm" value={edit.model_id || ''} onChange={e => setEdit({ ...edit, model_id: e.target.value })}><option value="">L'agence</option>{models.map(m => <option key={m.id} value={m.id}>{m.stage_name}</option>)}</select></div>
          <div><label htmlFor="rp">Colonne</label><select id="rp" value={edit.phase} onChange={e => setEdit({ ...edit, phase: e.target.value })}>{PHASES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div><label htmlFor="rd">Pour le</label><input id="rd" type="date" value={edit.due_date || ''} onChange={e => setEdit({ ...edit, due_date: e.target.value })} /></div>
          <div><label htmlFor="ro">Qui s'en occupe</label><input id="ro" value={edit.owner || ''} onChange={e => setEdit({ ...edit, owner: e.target.value })} placeholder="ex. Archi, Gab, VA 1" /></div>
        </div>
        <label htmlFor="rn">Notes</label><textarea id="rn" rows="3" value={edit.notes || ''} onChange={e => setEdit({ ...edit, notes: e.target.value })} />
        <div className="modalfoot">{edit.id && <button className="btn ghost danger" onClick={() => remove(edit)}><Icon name="trash" />Supprimer</button>}<span className="grow" /><button className="btn ghost" onClick={() => setEdit(null)}>Annuler</button><button className="btn primary" disabled={!edit.title.trim()} onClick={() => save(edit)}>Enregistrer</button></div>
      </Modal>}
      {toast}
    </SubPage>
  );
}

/* ================= FICHES CHATTING ================= */
const SHEET_FIELDS = [
  ['persona', 'Persona', 'Qui elle est pour les fans : âge affiché, ville affichée, style, vibe. Rien de réel qui permette de la retrouver.'],
  ['story', 'Son histoire', 'Ce que les fans savent d\'elle : études, job, passions, anecdotes à réutiliser.'],
  ['personality', 'Personnalité et façon d\'écrire', 'Ton, emojis, expressions, longueur des messages, petits mots.'],
  ['fan_profile', 'Ses fans', 'Qui achète, ce qui les fait craquer, les gros payeurs à connaître.'],
  ['openers', 'Messages d\'ouverture', 'Messages qui marchent pour relancer, un par ligne.'],
  ['upsell', 'Comment vendre', 'Escalade des PPV, bundles, offres, relances.'],
  ['dos', 'À faire', 'Règles à suivre absolument.'],
  ['donts', 'À ne jamais faire', 'Sujets interdits, mots à éviter.'],
  ['limits_ok', 'Ce qu\'elle fait', 'Types de contenu qu\'elle accepte.'],
  ['limits_no', 'Ce qu\'elle ne fait pas', 'Ses limites, à ne jamais promettre.']
];

export function Fiches({ models }) {
  const [mid, setMid] = useState(models[0]?.id);
  const [f, setF] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [toast, say] = useToast();
  const m = models.find(x => x.id === mid);
  useEffect(() => {
    if (!mid) return;
    setF(null); setDirty(false);
    sb.from('chat_sheets').select('*').eq('model_id', mid).maybeSingle().then(({ data, error }) => {
      if (error) { say('Erreur : ' + error.message); return; }
      const mm = models.find(x => x.id === mid) || {};
      const p = mm.persona || {};
      setF(data || {
        model_id: mid, language: isEnglish(mm) ? 'en' : 'fr', prices: [{ item: 'Photo seule', price: '' }, { item: 'Set de photos', price: '' }, { item: 'Vidéo courte', price: '' }, { item: 'Vidéo longue', price: '' }, { item: 'Custom', price: '' }],
        persona: typeof p === 'object' ? Object.entries(p).map(([k, v]) => k + ' : ' + (typeof v === 'string' ? v : JSON.stringify(v))).join('\n') : '',
        personality: mm.brand_voice || '', limits_no: mm.hard_limits || ''
      });
    });
  }, [mid]); // eslint-disable-line
  const set = (k, v) => { setF(x => ({ ...x, [k]: v })); setDirty(true); };
  async function save() {
    const body = { ...f, model_id: mid, prices: (f.prices || []).filter(p => p.item?.trim()), updated_at: new Date().toISOString() };
    const { error } = await sb.from('chat_sheets').upsert(body);
    if (error) say('Erreur : ' + error.message); else { say('Fiche enregistrée.'); setDirty(false); }
  }
  async function copy() {
    const en = f.language === 'en';
    const L = en ? { persona: 'PERSONA', story: 'HER STORY', personality: 'HOW SHE TEXTS', fan_profile: 'HER FANS', openers: 'OPENERS', upsell: 'HOW TO SELL', dos: 'ALWAYS', donts: 'NEVER', limits_ok: 'SHE DOES', limits_no: 'SHE DOES NOT DO', prices: 'PRICES' } : { persona: 'PERSONA', story: 'SON HISTOIRE', personality: 'SA FAÇON D\'ÉCRIRE', fan_profile: 'SES FANS', openers: 'OUVERTURES', upsell: 'COMMENT VENDRE', dos: 'TOUJOURS', donts: 'JAMAIS', limits_ok: 'ELLE FAIT', limits_no: 'ELLE NE FAIT PAS', prices: 'PRIX' };
    const parts = [(en ? 'CHATTING SHEET · ' : 'FICHE CHATTING · ') + m.stage_name];
    for (const [k] of SHEET_FIELDS) if (f[k]?.trim()) parts.push(L[k] + '\n' + f[k].trim());
    const pr = (f.prices || []).filter(p => p.item && p.price !== '');
    if (pr.length) parts.push(L.prices + '\n' + pr.map(p => '• ' + p.item + ' : ' + p.price + ' $').join('\n'));
    say((await copyText(parts.join('\n\n'))) ? 'Fiche copiée : colle-la aux chatteurs.' : 'Copie impossible.');
  }
  if (!models.length) return <SubPage title="Fiches chatting"><Empty title="Aucune créatrice" /></SubPage>;
  return (
    <SubPage title="Fiches chatting" intro="Tout ce qu'un chatteur doit savoir pour parler comme elle et vendre au bon prix." actions={f && <div className="toolbar">{f.updated_at && <button className="btn ghost danger" onClick={async () => { if (!confirm('Supprimer la fiche chatting de ' + m.stage_name + ' ?')) return; const { error } = await sb.from('chat_sheets').delete().eq('model_id', mid); if (error) say('Erreur : ' + error.message); else { say('Fiche supprimée.'); setMid(null); setTimeout(() => setMid(mid), 0); } }}><Icon name="trash" />Supprimer</button>}<button className="btn" onClick={copy}><Icon name="copy" />Copier pour les chatteurs</button><button className="btn primary" disabled={!dirty} onClick={save}>Enregistrer</button></div>}>
      <ModelChips models={models} value={mid} onChange={v => { if (dirty && !confirm('Des changements ne sont pas enregistrés. Changer quand même ?')) return; setMid(v); }} all={false} />
      <div className="alert info">Ne jamais écrire ici de vraie information personnelle : vraie adresse, vrai âge, famille, enfants, vrai nom. Les chatteurs n'en ont pas besoin.</div>
      {!f ? <div className="skeleton">Chargement…</div> : (
        <div className="sheet">
          <section className="card">
            <div className="cardhead"><h2>{m?.stage_name}</h2><label className="inline">Langue des chatteurs <select value={f.language || 'en'} onChange={e => set('language', e.target.value)}><option value="en">Anglais</option><option value="fr">Français</option></select></label></div>
            <div className="form2">{SHEET_FIELDS.map(([k, l, h]) => <div key={k}><label htmlFor={'s_' + k}>{l}</label><textarea id={'s_' + k} rows="4" value={f[k] || ''} onChange={e => set(k, e.target.value)} placeholder={h} /></div>)}</div>
          </section>
          <section className="card">
            <div className="cardhead"><h2>Grille de prix</h2><span className="muted small">En dollars</span></div>
            <div className="pricegrid">{(f.prices || []).map((p, i) => (
              <div key={i} className="pricerow">
                <input aria-label="Contenu" value={p.item} onChange={e => set('prices', f.prices.map((x, j) => j === i ? { ...x, item: e.target.value } : x))} placeholder="ex. Vidéo douche 3 min" />
                <input aria-label="Prix" type="number" min="0" value={p.price} onChange={e => set('prices', f.prices.map((x, j) => j === i ? { ...x, price: e.target.value } : x))} placeholder="$" />
                <button className="iconbtn" title="Retirer" onClick={() => set('prices', f.prices.filter((_, j) => j !== i))}><Icon name="x" /></button>
              </div>))}</div>
            <button className="btn sm ghost" onClick={() => set('prices', [...(f.prices || []), { item: '', price: '' }])}><Icon name="plus" />Ajouter une ligne</button>
            {f.updated_at && <p className="muted small">Mise à jour {ago(f.updated_at)}.</p>}
          </section>
        </div>
      )}
      {toast}
    </SubPage>
  );
}

/* ================= REQUÊTES ================= */
const ROLES = [S('creatrice', 'Créatrice'), S('chatter', 'Chatteur'), S('va', 'VA'), S('manager', 'Manager'), S('equipe', 'Équipe')];
const REQ = {
  table: 'requetes', order: [['created_at', 'desc']], addLabel: 'Nouvelle requête',
  defaults: () => ({ status: 'open', priority: 'normal', from_role: 'equipe' }),
  tabs: [['open', 'Ouvertes', r => r.status === 'open'], ['doing', 'En cours', r => r.status === 'in_progress'], ['done', 'Réglées', r => r.status === 'done'], ['all', 'Toutes']],
  cols: [
    { k: 'subject', l: 'Requête', list: true, w: '2.4fr', required: true, wide: true, render: r => <span><b>{r.subject}</b>{r.body && <small className="clip muted">{r.body}</small>}</span> },
    { k: 'from_name', l: 'De', list: true, render: r => <span>{r.from_name || '—'} <small className="muted">{(ROLES.find(x => x[0] === r.from_role) || [])[1]}</small></span> },
    { k: 'from_role', l: 'Rôle', type: 'select', opts: ROLES },
    { k: 'model_id', l: 'Créatrice', type: 'model', list: true },
    { k: 'priority', l: 'Urgence', type: 'select', opts: [S('high', 'Urgente', 'red'), S('normal', 'Normale'), S('low', 'Basse')], list: true, required: true },
    { k: 'created_at', l: 'Reçue', type: 'datetime', list: true, readonly: true },
    { k: 'status', l: 'Statut', type: 'select', opts: [S('open', 'Ouverte', 'amber'), S('in_progress', 'En cours', 'blue'), S('done', 'Réglée', 'green')], list: true, required: true },
    { k: 'assigned_to', l: 'Qui s\'en occupe' },
    { k: 'body', l: 'Détails', type: 'textarea' },
    { k: 'answer', l: 'Réponse ou solution', type: 'textarea' }
  ],
  beforeSave: b => { b.done_at = b.status === 'done' ? new Date().toISOString() : null; }
};
export function Requetes({ models, reloadBase }) {
  return <SubPage title="Requêtes" intro="Tout ce que l'équipe et les créatrices te demandent : une question, un problème, un besoin. Rien ne se perd.">
    <Collection cfg={REQ} models={models} onChange={reloadBase} extraActions={(r, patch) => <>
      {r.status === 'open' && <button className="btn sm" onClick={() => patch(r, { status: 'in_progress' }, 'Prise en charge.')}>Je m'en occupe</button>}
      {r.status !== 'done' && <button className="btn sm ok" onClick={() => patch(r, { status: 'done', done_at: new Date().toISOString() }, 'Réglée.')}><Icon name="check" />Réglée</button>}
      {r.status === 'done' && <button className="btn sm ghost" onClick={() => patch(r, { status: 'open', done_at: null }, 'Rouverte.')}>Rouvrir</button>}
    </>} />
  </SubPage>;
}

/* ================= DEMANDES CUSTOM ================= */
const CST = [S('to_confirm', 'À confirmer', 'amber'), S('to_shoot', 'À tourner', 'blue'), S('received', 'Reçu, à livrer', 'gold'), S('delivered', 'Livré', 'green'), S('refused', 'Refusé', 'red')];
const CUSTOM = {
  table: 'custom_orders', order: [['deadline', 'asc'], ['created_at', 'desc']], addLabel: 'Nouveau custom', sum: 'price',
  defaults: () => ({ status: 'to_confirm', platform: 'onlyfans', paid: false, deadline: addDays(today(), 3) }),
  tabs: [['open', 'En cours', r => ['to_confirm', 'to_shoot', 'received'].includes(r.status)], ['to_confirm', 'À confirmer', r => r.status === 'to_confirm'], ['to_shoot', 'À tourner', r => r.status === 'to_shoot'], ['received', 'À livrer', r => r.status === 'received'], ['delivered', 'Livrés', r => r.status === 'delivered'], ['all', 'Tous']],
  cols: [
    { k: 'fan', l: 'Fan', list: true, required: true },
    { k: 'model_id', l: 'Créatrice', type: 'model', list: true },
    { k: 'description', l: 'Ce qu\'il veut', type: 'textarea', list: true, w: '2.2fr', clip: true },
    { k: 'price', l: 'Prix', type: 'money', list: true },
    { k: 'paid', l: 'Payé', type: 'bool', list: true },
    { k: 'deadline', l: 'Pour le', type: 'date', list: true, render: r => r.deadline ? <span className={r.deadline < today() && ['to_confirm', 'to_shoot', 'received'].includes(r.status) ? 'late' : ''}>{dayLabel(r.deadline)}</span> : '—' },
    { k: 'status', l: 'Statut', type: 'select', opts: CST, list: true, required: true },
    { k: 'platform', l: 'Plateforme', type: 'select', opts: [S('onlyfans', 'OnlyFans'), S('mym', 'MYM'), S('fansly', 'Fansly'), S('autre', 'Autre')] },
    { k: 'chatter', l: 'Chatteur' },
    { k: 'notes', l: 'Notes', type: 'textarea' }
  ],
  beforeSave: b => { if (b.status === 'delivered') b.delivered_at = new Date().toISOString(); }
};
export function Customs({ models, reloadBase }) {
  async function toTodo(r, patch, say) {
    const { error } = await sb.from('content_requests').insert({ model_id: r.model_id, kind: 'custom', title: 'Custom pour ' + r.fan, instructions: r.description, due_date: r.deadline || addDays(today(), 2), status: 'todo', source: 'custom' });
    if (error) { say('Erreur : ' + error.message); return; }
    await patch(r, { status: 'to_shoot' }, 'Ajouté à sa to-do de contenu.');
  }
  return <SubPage title="Demandes custom" intro="Les contenus sur mesure demandés par les fans : prix, délai, et où en est chaque commande. Rien n'est promis au fan avant son accord.">
    <Collection cfg={CUSTOM} models={models} onChange={reloadBase} actionsW="290px" extraActions={(r, patch, say) => <>
      {r.status === 'to_confirm' && <><button className="btn sm ok" onClick={() => toTodo(r, patch, say)}>Elle accepte</button><button className="btn sm ghost" onClick={() => patch(r, { status: 'refused' }, 'Refusé.')}>Refus</button></>}
      {r.status === 'to_shoot' && <button className="btn sm" onClick={() => patch(r, { status: 'received' }, 'Reçu.')}><Icon name="inbox" />Reçu</button>}
      {r.status === 'received' && <button className="btn sm ok" onClick={() => patch(r, { status: 'delivered', delivered_at: new Date().toISOString() }, 'Livré au fan.')}><Icon name="send" />Livré</button>}
      {!r.paid && r.status !== 'refused' && <button className="btn sm ghost" onClick={() => patch(r, { paid: true }, 'Marqué payé.')}>Payé</button>}
    </>} />
  </SubPage>;
}

/* ================= LIBRARY ================= */
const Bare = ({ children }) => <div className="stack">{children}</div>;
const MST = [['inbox', 'À trier'], ['ready', 'Prêts'], ['used', 'Utilisés'], ['rejected', 'Écartés'], ['all', 'Tout']];

export function Library({ models, sub, embedded }) {
  const [ltab, setLtab] = useState('inbox');
  const tab = embedded ? ltab : (MST.some(t => t[0] === sub) ? sub : 'inbox');
  const goTab = k => (embedded ? setLtab(k) : (location.hash = 'library/' + k));
  const Wrap = embedded ? Bare : SubPage;
  const [items, setItems] = useState(null);
  const [urls, setUrls] = useState({});
  const [mid, setMid] = useState(models.length === 1 ? models[0].id : null);
  const [kind, setKind] = useState('all');
  const [upMid, setUpMid] = useState(models[0]?.id || '');
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState(null);
  const [toast, say] = useToast();
  const load = useCallback(async () => {
    try {
      const l = await rows(sb.from('media_items').select('*').order('created_at', { ascending: false }).limit(600));
      setItems(l);
      const paths = l.slice(0, 300).map(x => x.path);
      if (paths.length) {
        const { data } = await sb.storage.from('media').createSignedUrls(paths, 3600);
        setUrls(Object.fromEntries((data || []).filter(d => d.signedUrl).map(d => [d.path, d.signedUrl])));
      }
    } catch (e) { say('Erreur : ' + e.message); }
  }, [say]);
  useEffect(() => { load(); }, [load]);
  const list = (items || []).filter(x => (tab === 'all' || x.status === tab) && (mid ? x.model_id === mid : inModels(models, x.model_id)) && (kind === 'all' || x.kind === kind));
  const counts = Object.fromEntries(MST.map(([k]) => [k, (items || []).filter(x => (k === 'all' || x.status === k) && (mid ? x.model_id === mid : inModels(models, x.model_id))).length]));

  async function upload(files) {
    if (!upMid) { say('Choisis la créatrice.'); return; }
    const arr = [...files]; let ok = 0;
    for (let i = 0; i < arr.length; i++) {
      const f = arr[i];
      setBusy(`Envoi ${i + 1} sur ${arr.length} : ${f.name}`);
      const safe = f.name.replace(/[^\w.\-]+/g, '_').slice(-80);
      const path = `${upMid}/${Date.now()}-${safe}`;
      const { error } = await sb.storage.from('media').upload(path, f, { contentType: f.type || undefined });
      if (error) { say('Erreur sur ' + f.name + ' : ' + error.message); continue; }
      const { error: e2 } = await sb.from('media_items').insert({ model_id: upMid, path, file_name: f.name, mime: f.type, size: f.size, kind: f.type.startsWith('image') ? 'photo' : 'video', status: 'inbox' });
      if (e2) say('Erreur : ' + e2.message); else ok++;
    }
    setBusy(''); say(ok + ' fichier(s) ajouté(s) dans « À trier ».'); load();
  }
  async function patch(x, body, msg) { const { error } = await sb.from('media_items').update(body).eq('id', x.id); if (error) say('Erreur : ' + error.message); else { if (msg) say(msg); setOpen(o => o && o.id === x.id ? { ...o, ...body } : o); load(); } }
  async function remove(x) {
    await sb.storage.from('media').remove([x.path]);
    const { error } = await sb.from('media_items').delete().eq('id', x.id);
    if (error) say('Erreur : ' + error.message); else { say('Fichier supprimé.'); setOpen(null); load(); }
  }
  function toEdit(x) { const u = urls[x.path]; if (!u) return; sessionStorage.setItem('edit_src', JSON.stringify({ url: u, name: x.file_name })); location.hash = 'edit'; }

  return (
    <Wrap title="Library" intro="Tous les fichiers des créatrices au même endroit : ce qui arrive est « à trier », ce qui est bon passe en « prêt », puis « utilisé » une fois posté.">
      <section className="card upl">
        <div className="toolbar wrap">
          <label htmlFor="um" className="inline">Pour</label><ModelSelect id="um" models={models} value={upMid} onChange={setUpMid} all={null} />
          <label className={'btn primary' + (busy ? ' disabled' : '')}><input type="file" multiple accept="image/*,video/*" hidden disabled={!!busy} onChange={e => { upload(e.target.files); e.target.value = ''; }} /><Icon name="upload" />Envoyer des fichiers</label>
          {busy && <span className="muted" role="status">{busy}</span>}
        </div>
      </section>
      <div className="tabs" role="tablist">{MST.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => goTab(k)}>{l}{counts[k] ? <i>{counts[k]}</i> : null}</button>)}</div>
      <div className="toolbar wrap">{models.length > 1 && <ModelChips models={models} value={mid} onChange={setMid} />}<span className="grow" /><div className="seg">{[['all', 'Tout'], ['video', 'Vidéos'], ['photo', 'Photos']].map(([k, l]) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{l}</button>)}</div></div>
      {!items ? <div className="skeleton">Chargement…</div> : list.length ? (
        <div className="libgrid">{list.map(x => (
          <button key={x.id} className="mtile" onClick={() => setOpen(x)}>
            {urls[x.path] ? (x.kind === 'photo' ? <img src={urls[x.path]} alt={x.file_name || ''} loading="lazy" /> : <video src={urls[x.path] + '#t=0.5'} muted preload="metadata" />) : <div className="thumbph"><Icon name={x.kind === 'photo' ? 'images' : 'play'} /></div>}
            {x.kind === 'video' && <span className="mplay"><Icon name="play" size={14} /></span>}
            <small><b>{nameOf(models, x.model_id)}</b> · {x.file_name}</small>
          </button>))}</div>
      ) : <Empty title={tab === 'inbox' ? 'Rien à trier' : 'Aucun fichier ici'}>{tab === 'inbox' ? 'Envoie les vidéos et photos reçues des créatrices avec le bouton ci-dessus.' : null}</Empty>}
      {open && <Modal title={open.file_name || 'Fichier'} onClose={() => setOpen(null)} wide>
        <div className="mview">
          <div className="mmedia">{urls[open.path] ? (open.kind === 'photo' ? <img src={urls[open.path]} alt="" /> : <video src={urls[open.path]} controls playsInline />) : <div className="thumbph"><Icon name="play" /></div>}</div>
          <div className="stack">
            <div><Pill c="dark">{nameOf(models, open.model_id) || '—'}</Pill> <Pill c={open.status === 'ready' ? 'green' : open.status === 'used' ? 'blue' : open.status === 'rejected' ? 'red' : 'amber'}>{(MST.find(s => s[0] === open.status) || [])[1]}</Pill> <small className="muted">{open.size ? (open.size / 1e6).toFixed(1).replace('.', ',') + ' Mo · ' : ''}ajouté {ago(open.created_at)}</small></div>
            <label htmlFor="mm">Créatrice</label><ModelSelect id="mm" models={models} value={open.model_id} onChange={v => patch(open, { model_id: v }, 'Créatrice changée.')} all={null} />
            <label htmlFor="mt">Étiquettes</label><input id="mt" defaultValue={(open.tags || []).join(', ')} placeholder="ex. douche, lingerie, face caméra" onBlur={e => patch(open, { tags: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })} />
            <label htmlFor="mn">Note</label><textarea id="mn" rows="2" defaultValue={open.note || ''} onBlur={e => patch(open, { note: e.target.value || null })} />
            {open.status === 'used' && <p className="small">Utilisé sur : <b>{open.used_on || '—'}</b></p>}
            <div className="toolbar">
              {open.status !== 'ready' && <button className="btn ok" onClick={() => patch(open, { status: 'ready' }, 'Prêt à poster.')}><Icon name="check" />Prêt</button>}
              {open.status !== 'used' && <button className="btn" onClick={() => { const w = prompt('Posté où ? (ex. @compte_va, OnlyFans Vault)'); if (w !== null) patch(open, { status: 'used', used_on: w || null }, 'Marqué utilisé.'); }}><Icon name="send" />Utilisé</button>}
              {open.status !== 'rejected' && <button className="btn ghost" onClick={() => patch(open, { status: 'rejected' }, 'Écarté.')}>Écarter</button>}
              {open.kind === 'video' && <button className="btn" onClick={() => toEdit(open)}><Icon name="film" />Éditer des copies</button>}
              {urls[open.path] && <a className="btn ghost" href={urls[open.path]} download={open.file_name} target="_blank" rel="noopener"><Icon name="download" />Télécharger</a>}
              <button className="btn ghost danger" onClick={() => confirm('Supprimer ce fichier pour de bon ?') && remove(open)}><Icon name="trash" />Supprimer</button>
            </div>
          </div>
        </div>
      </Modal>}
      {toast}
    </Wrap>
  );
}

/* ================= DAILY CONTENT ================= */
const SLOTS = [['reel1', 'Reel 1', 'reel'], ['reel2', 'Reel 2', 'reel'], ['story', 'Stories', 'story'], ['post', 'Post', 'photo']];
const DST = { planned: ['Prévu', 'amber'], posted: ['Posté', 'green'], skipped: ['Sauté', 'red'] };

export function Daily({ models }) {
  const [day, setDay] = useState(today());
  const [accs, setAccs] = useState(null);
  const [posts, setPosts] = useState([]);
  const [ready, setReady] = useState([]);
  const [cell, setCell] = useState(null);
  const [toast, say] = useToast();
  const load = useCallback(async () => {
    try {
      const [a, p, r] = await Promise.all([
        rows(sb.from('va_accounts').select('*').eq('status', 'active').order('handle')),
        rows(sb.from('daily_posts').select('*').eq('day', day)),
        rows(sb.from('media_items').select('id,model_id,file_name,kind,path').eq('status', 'ready').order('created_at', { ascending: false }).limit(300))
      ]);
      setAccs(a.filter(x => inModels(models, x.model_id))); setPosts(p); setReady(r);
    } catch (e) { say('Erreur : ' + e.message); }
  }, [day, models, say]);
  useEffect(() => { load(); }, [load]);
  const get = (h, s) => posts.find(p => p.account_handle === h && p.slot === s);
  async function saveCell(c) {
    const body = { day, model_id: c.acc.model_id, account_handle: c.acc.handle, platform: c.acc.platform || 'instagram', slot: c.slot, kind: c.kind, media_id: c.media_id || null, status: c.status, post_url: safeUrl(c.post_url) || null, posted_by: c.posted_by || null, note: c.note || null };
    const { error } = await sb.from('daily_posts').upsert(body, { onConflict: 'day,account_handle,slot' });
    if (error) { say('Erreur : ' + error.message); return; }
    if (c.status === 'posted' && c.media_id) await sb.from('media_items').update({ status: 'used', used_on: '@' + c.acc.handle + ' le ' + day }).eq('id', c.media_id);
    setCell(null); load();
  }
  async function quick(acc, s) {
    const p = get(acc.handle, s[0]);
    if (!p) { setCell({ acc, slot: s[0], kind: s[2], status: 'planned' }); return; }
    const next = p.status === 'planned' ? 'posted' : p.status === 'posted' ? 'skipped' : 'planned';
    await saveCell({ acc, slot: s[0], kind: p.kind, media_id: p.media_id, status: next, post_url: p.post_url, posted_by: p.posted_by, note: p.note });
  }
  async function fillAll() {
    const add = [];
    for (const a of accs) for (const s of SLOTS.slice(0, 3)) if (!get(a.handle, s[0])) add.push({ day, model_id: a.model_id, account_handle: a.handle, platform: a.platform || 'instagram', slot: s[0], kind: s[2], status: 'planned' });
    if (!add.length) { say('Tout est déjà prévu.'); return; }
    const { error } = await sb.from('daily_posts').insert(add);
    if (error) say('Erreur : ' + error.message); else { say(add.length + ' posts prévus.'); load(); }
  }
  async function copyPlan() {
    const lines = accs.map(a => '@' + a.handle + ' (' + nameOf(models, a.model_id) + ') : ' + SLOTS.map(s => { const p = get(a.handle, s[0]); return p && p.status !== 'skipped' ? s[1] + (p.status === 'posted' ? ' ✅' : '') : null; }).filter(Boolean).join(', '));
    say((await copyText('Plan du ' + dayLabel(day).toLowerCase() + ' 👇\n\n' + lines.join('\n') + '\n\nCoche chaque post quand c\'est fait 🙏')) ? 'Plan copié pour les VA.' : 'Copie impossible.');
  }
  const total = posts.filter(p => accs?.some(a => a.handle === p.account_handle));
  const done = total.filter(p => p.status === 'posted').length;
  return (
    <SubPage title="Daily Content" intro="Ce qui doit être posté aujourd'hui sur chaque compte géré par les VA, et ce qui l'est déjà. Clique une case pour passer de prévu à posté." actions={<div className="toolbar"><button className="btn" onClick={fillAll}><Icon name="cal" />Tout prévoir</button><button className="btn" onClick={copyPlan}><Icon name="copy" />Copier le plan pour les VA</button></div>}>
      <div className="toolbar"><button className="iconbtn" aria-label="Jour précédent" onClick={() => setDay(addDays(day, -1))}>‹</button><input type="date" value={day} onChange={e => e.target.value && setDay(e.target.value)} aria-label="Jour" /><button className="iconbtn" aria-label="Jour suivant" onClick={() => setDay(addDays(day, 1))}>›</button><b>{dayLabel(day)}</b>{day !== today() && <button className="btn sm ghost" onClick={() => setDay(today())}>Aujourd'hui</button>}<span className="grow" />{total.length ? <Pill c={done === total.length ? 'green' : 'amber'}>{done} / {total.length} postés</Pill> : null}</div>
      {!accs ? <div className="skeleton">Chargement…</div> : accs.length ? (
        <div className="table daily">
          <div className="tr th"><span>Compte</span>{SLOTS.map(s => <span key={s[0]}>{s[1]}</span>)}</div>
          {accs.map(a => <div className="tr" key={a.id}>
            <span><b>@{a.handle}</b><small className="muted"> {nameOf(models, a.model_id)} · {a.platform === 'tiktok' ? 'TikTok' : 'IG'}</small></span>
            {SLOTS.map(s => { const p = get(a.handle, s[0]); return (
              <span key={s[0]} className="dcell">
                <button className={'dbtn ' + (p ? p.status : 'empty')} onClick={() => quick(a, s)} title={p ? DST[p.status][0] + ' · clic pour changer' : 'Prévoir'}>{p ? DST[p.status][0] : '+'}</button>
                {p && <button className="iconbtn" title="Détails" onClick={() => setCell({ acc: a, slot: s[0], ...p })}><Icon name="doc" size={14} /></button>}
              </span>); })}
          </div>)}
        </div>
      ) : <Empty title="Aucun compte géré par les VA">Ajoute-les dans la fiche de chaque créatrice (Créatrices → fiche → comptes gérés par les VA).</Empty>}
      {cell && <Modal title={'@' + cell.acc.handle + ' · ' + (SLOTS.find(s => s[0] === cell.slot) || [])[1]} onClose={() => setCell(null)}>
        <div className="form2">
          <div><label htmlFor="ds">Statut</label><select id="ds" value={cell.status} onChange={e => setCell({ ...cell, status: e.target.value })}>{Object.entries(DST).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div><label htmlFor="dk">Type</label><select id="dk" value={cell.kind} onChange={e => setCell({ ...cell, kind: e.target.value })}>{['reel', 'story', 'photo'].map(k => <option key={k} value={k}>{KIND[k]}</option>)}</select></div>
        </div>
        <label htmlFor="dm">Fichier de la Library (prêts)</label>
        <select id="dm" value={cell.media_id || ''} onChange={e => setCell({ ...cell, media_id: e.target.value })}><option value="">—</option>{ready.filter(r => r.model_id === cell.acc.model_id).map(r => <option key={r.id} value={r.id}>{r.file_name}</option>)}</select>
        <div className="form2"><div><label htmlFor="du">Lien du post</label><input id="du" value={cell.post_url || ''} onChange={e => setCell({ ...cell, post_url: e.target.value })} placeholder="https://www.instagram.com/reel/…" /></div><div><label htmlFor="db">Posté par</label><input id="db" value={cell.posted_by || ''} onChange={e => setCell({ ...cell, posted_by: e.target.value })} placeholder="ex. VA 2" /></div></div>
        <label htmlFor="dn">Note</label><input id="dn" value={cell.note || ''} onChange={e => setCell({ ...cell, note: e.target.value })} />
        <div className="modalfoot">{cell.id && <button className="btn ghost danger" onClick={async () => { const { error } = await sb.from('daily_posts').delete().eq('id', cell.id); if (error) say('Erreur : ' + error.message); else { setCell(null); load(); } }}><Icon name="trash" />Retirer du plan</button>}<span className="grow" /><button className="btn ghost" onClick={() => setCell(null)}>Annuler</button><button className="btn primary" onClick={() => saveCell(cell)}>Enregistrer</button></div>
      </Modal>}
      {toast}
    </SubPage>
  );
}

/* ================= BATCHES ================= */
const BST = { planned: ['À préparer', 'amber'], sent: ['Envoyé, à tourner', 'blue'], received: ['Reçu', 'gold'], done: ['Terminé', 'green'] };

export function Batches({ models, reloadBase }) {
  const [batches, setBatches] = useState(null);
  const [reqs, setReqs] = useState([]);
  const [edit, setEdit] = useState(null);
  const [adding, setAdding] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const [toast, say] = useToast();
  const load = useCallback(async () => {
    try {
      const [b, r] = await Promise.all([
        rows(sb.from('batches').select('*').order('shoot_date', { nullsFirst: false }).order('created_at', { ascending: false })),
        rows(sb.from('content_requests').select('id,model_id,kind,title,instructions,ref_url,due_date,status,batch_id,review_note').not('status', 'in', '(cancelled)'))
      ]);
      setBatches(b.filter(x => inModels(models, x.model_id))); setReqs(r);
    } catch (e) { say('Erreur : ' + e.message); }
  }, [models, say]);
  useEffect(() => { load(); }, [load]);
  async function saveBatch(b) {
    const body = { title: b.title.trim(), model_id: b.model_id, shoot_date: b.shoot_date || null, notes: b.notes || null, status: b.status || 'planned' };
    const { error } = b.id ? await sb.from('batches').update(body).eq('id', b.id) : await sb.from('batches').insert(body);
    if (error) say('Erreur : ' + error.message); else { setEdit(null); load(); }
  }
  async function setStatus(b, st) {
    const { error } = await sb.from('batches').update({ status: st }).eq('id', b.id);
    if (error) { say('Erreur : ' + error.message); return; }
    if (st === 'received') await sb.from('content_requests').update({ status: 'to_check' }).eq('batch_id', b.id).in('status', ['todo', 'redo']);
    say(BST[st][0] + '.'); load(); reloadBase();
  }
  async function attach(b, ids) {
    if (!ids.length) { setAdding(null); return; }
    const { error } = await sb.from('content_requests').update({ batch_id: b.id }).in('id', ids);
    if (error) say('Erreur : ' + error.message); else { say(ids.length + ' demande(s) ajoutée(s) au batch.'); setAdding(null); load(); }
  }
  async function detach(r) { const { error } = await sb.from('content_requests').update({ batch_id: null }).eq('id', r.id); if (error) say('Erreur : ' + error.message); else load(); }
  async function copy(b) {
    const m = models.find(x => x.id === b.model_id); const en = isEnglish(m);
    const items = reqs.filter(r => r.batch_id === b.id);
    const txt = (en ? `Hey ${m?.stage_name}! Here's your shoot list${b.shoot_date ? ' for ' + new Date(b.shoot_date + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) : ''} 🎬\n\n` : `Coucou ${m?.stage_name} ! Voici ta liste de tournage${b.shoot_date ? ' pour ' + dayLabel(b.shoot_date).toLowerCase() : ''} 🎬\n\n`) +
      items.map((r, i) => `${i + 1}. ${r.title}${r.instructions ? '\n   ' + r.instructions.split('\n').slice(0, 3).join('\n   ') : ''}${safeUrl(r.ref_url) ? '\n   ' + r.ref_url : ''}`).join('\n') +
      (en ? '\n\nSend everything in one go when it\'s done 🙏' : '\n\nEnvoie-moi tout d\'un coup quand c\'est fait 🙏');
    say((await copyText(txt)) ? 'Liste copiée : colle-la dans WhatsApp.' : 'Copie impossible.');
  }
  const shown = (batches || []).filter(b => showDone || b.status !== 'done');
  return (
    <SubPage title="Batches" intro="Regroupe les demandes d'une créatrice en une seule session de tournage : elle tourne tout d'un coup, tu reçois tout d'un coup." actions={<button className="btn primary" onClick={() => setEdit({ title: 'Tournage du ' + dayLabel(addDays(today(), 2)).toLowerCase(), model_id: models[0]?.id, shoot_date: addDays(today(), 2) })}><Icon name="plus" />Nouveau batch</button>}>
      <label className="inline"><input type="checkbox" checked={showDone} onChange={e => setShowDone(e.target.checked)} /> Afficher les batches terminés</label>
      {!batches ? <div className="skeleton">Chargement…</div> : shown.length ? <div className="rowsx">{shown.map(b => {
        const items = reqs.filter(r => r.batch_id === b.id);
        const st = BST[b.status] || BST.planned;
        const rec = items.filter(r => ['to_check', 'approved', 'posted', 'vault'].includes(r.status)).length;
        return (
          <section key={b.id} className="card">
            <div className="cardhead"><div><h2>{b.title}</h2><small className="muted">{nameOf(models, b.model_id)}{b.shoot_date ? ' · tournage ' + dayLabel(b.shoot_date).toLowerCase() : ''} · {items.length} contenu(s) · {rec} reçu(s)</small></div><Pill c={st[1]}>{st[0]}</Pill></div>
            {b.notes && <p className="small muted">{b.notes}</p>}
            {items.length ? <ul className="blist">{items.map(r => <li key={r.id}><Pill c="dark">{KIND[r.kind] || r.kind}</Pill><span className="grow">{r.title}</span><Pill c={(STATUS[r.status] || STATUS.todo).c}>{(STATUS[r.status] || STATUS.todo).l}</Pill>{b.status === 'planned' && <button className="iconbtn" title="Retirer du batch" onClick={() => detach(r)}><Icon name="x" size={14} /></button>}</li>)}</ul> : <p className="muted small">Aucune demande dedans pour l'instant.</p>}
            <div className="toolbar">
              <button className="btn sm" onClick={() => setAdding(b)}><Icon name="plus" />Ajouter des demandes</button>
              <button className="btn sm" disabled={!items.length} onClick={() => copy(b)}><Icon name="copy" />Copier pour WhatsApp</button>
              {b.status === 'planned' && <button className="btn sm primary" disabled={!items.length} onClick={() => setStatus(b, 'sent')}><Icon name="send" />Envoyé</button>}
              {b.status === 'sent' && <button className="btn sm ok" onClick={() => setStatus(b, 'received')}><Icon name="inbox" />Tout reçu</button>}
              {b.status === 'received' && <button className="btn sm ok" onClick={() => setStatus(b, 'done')}><Icon name="check" />Terminé</button>}
              <span className="grow" /><button className="btn sm ghost" onClick={() => setEdit({ ...b })}>Modifier</button>
            </div>
          </section>);
      })}</div> : <Empty title="Aucun batch en cours">Crée un batch, ajoute ses demandes (scripts, Reels à refaire, customs), copie la liste et envoie-la.</Empty>}
      {edit && <Modal title={edit.id ? 'Modifier le batch' : 'Nouveau batch'} onClose={() => setEdit(null)}>
        <label htmlFor="bt">Nom</label><input id="bt" value={edit.title} onChange={e => setEdit({ ...edit, title: e.target.value })} />
        <div className="form2"><div><label htmlFor="bm">Créatrice</label><ModelSelect id="bm" models={models} value={edit.model_id} onChange={v => setEdit({ ...edit, model_id: v })} all={null} /></div><div><label htmlFor="bd">Jour du tournage</label><input id="bd" type="date" value={edit.shoot_date || ''} onChange={e => setEdit({ ...edit, shoot_date: e.target.value })} /></div></div>
        <label htmlFor="bn">Notes</label><textarea id="bn" rows="2" value={edit.notes || ''} onChange={e => setEdit({ ...edit, notes: e.target.value })} placeholder="ex. Lumière du jour, tenue noire, 3 changements" />
        <div className="modalfoot">{edit.id && <button className="btn ghost danger" onClick={async () => { if (!confirm('Supprimer ce batch ? Les demandes restent dans sa to-do.')) return; await sb.from('batches').delete().eq('id', edit.id); setEdit(null); load(); }}><Icon name="trash" />Supprimer</button>}<span className="grow" /><button className="btn ghost" onClick={() => setEdit(null)}>Annuler</button><button className="btn primary" disabled={!edit.title.trim() || !edit.model_id} onClick={() => saveBatch(edit)}>Enregistrer</button></div>
      </Modal>}
      {adding && <AddToBatch b={adding} reqs={reqs.filter(r => r.model_id === adding.model_id && !r.batch_id && ['todo', 'redo'].includes(r.status))} onClose={() => setAdding(null)} onAdd={ids => attach(adding, ids)} />}
      {toast}
    </SubPage>
  );
}
function AddToBatch({ b, reqs, onClose, onAdd }) {
  const [sel, setSel] = useState(() => new Set(reqs.map(r => r.id)));
  return <Modal title={'Ajouter au batch « ' + b.title + ' »'} onClose={onClose}>
    {reqs.length ? <ul className="checklist">{reqs.map(r => <li key={r.id}><label><input type="checkbox" checked={sel.has(r.id)} onChange={e => setSel(s => { const n = new Set(s); e.target.checked ? n.add(r.id) : n.delete(r.id); return n; })} /> <Pill c="dark">{KIND[r.kind] || r.kind}</Pill> {r.title} <small className="muted">{r.due_date ? dayLabel(r.due_date) : ''}</small></label></li>)}</ul>
      : <Empty title="Aucune demande libre pour elle">Envoie d'abord des scripts, des Reels à refaire ou des customs dans sa to-do.</Empty>}
    <div className="modalfoot"><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" disabled={!sel.size} onClick={() => onAdd([...sel])}>Ajouter {sel.size}</button></div>
  </Modal>;
}
