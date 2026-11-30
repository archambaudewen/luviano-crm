import React, { useEffect, useState, useCallback } from 'react';
import { sb, rows } from './lib/sb.js';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Creatrices from './pages/Creatrices.jsx';
import Contenu from './pages/Contenu.jsx';
import Radar from './pages/Radar.jsx';
import Edit from './pages/Edit.jsx';
import Acces from './pages/Acces.jsx';
import Journee from './pages/Journee.jsx';
import { Taches, Saisie, Recrutement, Coaching, Equipe, Finance, Protection, Trafic, Calendrier, Admin } from './pages/Modules.jsx';
import { Live, Roadmap, Fiches, Requetes, Customs, Library, Daily, Batches } from './pages/Evo.jsx';
import TrendFinder from './pages/TrendFinder.jsx';
import Agents from './pages/Agents.jsx';
import { ActionsButton } from './lib/actions.jsx';
import { SearchPalette, canSee } from './lib/search.jsx';
import Stats from './pages/Stats.jsx';
import Fans from './pages/Fans.jsx';
import { AgentsProvider, AgentChip, useAgents, Avatar, SECTION_AGENT } from './lib/agents.jsx';
import { Icon } from './ui.jsx';

const OLD_COCKPIT = 'https://claude.ai/artifact/4CxUcV5xE3XsXuc2yfRxqy';

const NAV = [
  { group: null, items: [['journee', 'Ma journée', 'check'], ['dashboard', 'Dashboard', 'grid'], ['live', 'Live', 'pulse'], ['agents', 'Agents IA', 'cog'], ['roadmap', 'Roadmap', 'map'], ['stats', 'Statistiques', 'trend'], ['creatrices', 'Créatrices', 'users'], ['fans', 'Fans', 'heart'], ['fiches', 'Fiches chatting', 'heartchat'], ['requetes', 'Requêtes', 'chat'], ['taches', 'Tâches', 'inbox']] },
  { group: 'Contenu', items: [['contenu', 'Contenu demandé', 'inbox'], ['customs', 'Demandes custom', 'box'], ['library', 'Library', 'images'], ['daily', 'Daily Content', 'cal'], ['batches', 'Batches', 'layers'], ['edit', 'Edit', 'film']] },
  { group: 'Marketing', items: [['radar', 'Radar', 'radar'], ['trends', 'Trend Finder', 'trend'], ['trafic', 'Trafic', 'send'], ['calendrier', 'Calendrier et briefs', 'film']] },
  { group: 'Suivi', items: [['saisie', 'Chiffres', 'trend'], ['protection', 'Protection', 'key']] },
  { group: 'Business', items: [['recrutement', 'Recrutement', 'users'], ['coaching', 'Coaching', 'chat'], ['equipe', 'Équipe', 'users'], ['finance', 'Finance', 'trend']] },
  { group: 'Réglages', items: [['admin', 'Administratif', 'copy'], ['acces', 'Accès équipe', 'key']] }
];

function useHash() {
  const read = () => (location.hash.slice(1) || 'journee').split('/');
  const [h, setH] = useState(read);
  useEffect(() => { const f = () => setH(read()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h;
}

export default function App() {
  const [session, setSession] = useState(undefined);
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);
  if (session === undefined) return <div className="boot">Chargement…</div>;
  if (!session) return <Login />;
  return <AgentsProvider session={session}><Shell session={session} /></AgentsProvider>;
}

function Shell({ session }) {
  const [page, sub] = useHash();
  const [models, setModels] = useState([]);
  const [me, setMe] = useState(null);
  const [err, setErr] = useState('');
  const [badges, setBadges] = useState({});
  const [open, setOpen] = useState(false);
  const [focus, setFocusRaw] = useState(() => { try { return localStorage.getItem('focus') || null; } catch { return null; } });
  const [notifs, setNotifs] = useState([]);
  const [bell, setBell] = useState(false);
  const [tick, setTick] = useState(0);
  const [search, setSearch] = useState(false);
  useEffect(() => { const f = e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(s => !s); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const setFocus = v => { setFocusRaw(v); try { v ? localStorage.setItem('focus', v) : localStorage.removeItem('focus'); } catch {} };

  const loadBase = useCallback(async () => {
    try {
      const [m, u] = await Promise.all([
        rows(sb.from('models').select('*').neq('status', 'ended').order('stage_name')),
        rows(sb.from('app_users').select('*').eq('email', session.user.email.toLowerCase()))
      ]);
      setModels(m); setMe(u[0] || null); setErr('');
      const t = new Date().toISOString().slice(0, 10);
      const soft = q => q.then(r => r.data || [], () => []);
      const [cr, rq, co] = await Promise.all([
        soft(sb.from('content_requests').select('id,title,model_id,status,due_date').in('status', ['todo', 'redo', 'to_check'])),
        soft(sb.from('requetes').select('id,subject,from_name,model_id,priority').neq('status', 'done')),
        soft(sb.from('custom_orders').select('id,fan,model_id,status,deadline').in('status', ['to_confirm', 'to_shoot', 'received']))
      ]);
      const check = cr.filter(r => r.status === 'to_check'), late = cr.filter(r => r.status !== 'to_check' && r.due_date && r.due_date < t);
      const coUrgent = co.filter(r => r.status === 'to_confirm' || (r.deadline && r.deadline <= t));
      setBadges({ contenu: check.length + late.length, requetes: rq.length, customs: coUrgent.length });
      const name = id => m.find(x => x.id === id)?.stage_name || '';
      setNotifs([
        ...rq.map(r => ({ k: 'rq' + r.id, href: '#requetes', t: 'Requête' + (r.from_name ? ' de ' + r.from_name : '') + ' : ' + r.subject, c: r.priority === 'high' ? 'red' : 'blue' })),
        ...check.map(r => ({ k: 'ck' + r.id, href: '#contenu/verifier', t: name(r.model_id) + ' : « ' + r.title + ' » à vérifier', c: 'blue' })),
        ...late.map(r => ({ k: 'lt' + r.id, href: '#contenu/todo', t: name(r.model_id) + ' : « ' + r.title + ' » en retard', c: 'red' })),
        ...coUrgent.map(r => ({ k: 'co' + r.id, href: '#customs', t: 'Custom de ' + r.fan + ' (' + name(r.model_id) + ') ' + (r.status === 'to_confirm' ? 'à confirmer' : 'pour aujourd\'hui'), c: 'amber' }))
      ]);
    } catch (e) { setErr(e.message); }
  }, [session]);
  useEffect(() => { const i = setInterval(loadBase, 60000); return () => clearInterval(i); }, [loadBase]);
  useEffect(() => { loadBase(); }, [loadBase]);
  useEffect(() => { sb.rpc('run_automations').then(() => {}, () => {}); }, []);
  useEffect(() => { setOpen(false); }, [page]);

  if (me === null && !err && models.length === 0) {
    // en attente du premier chargement
  }
  const allowed = me !== null;
  const role = me?.role || 'member';
  const scoped = focus ? models.filter(m => m.id === focus) : models;
  const ctx = { models: scoped.length ? scoped : models, allModels: models, focus, me, reloadBase: loadBase, session };
  const refreshAll = () => { loadBase(); setTick(t => t + 1); };

  return (
    <div className={'shell' + (open ? ' navopen' : '')}>
      <aside className="side">
        <div className="brand"><img src="/logo.svg" alt="" /><div><b>Luviano</b><span>CRM agence</span></div><button className="iconbtn" title="Tout recharger" onClick={refreshAll}><Icon name="refresh" /></button></div>
        <label className="focuspick"><Icon name="users" /><select aria-label="Créatrice affichée" value={focus || ''} onChange={e => setFocus(e.target.value || null)}><option value="">Toutes les créatrices</option>{models.map(m => <option key={m.id} value={m.id}>{m.stage_name}</option>)}</select></label>
        <button className="searchbtn" onClick={() => setSearch(true)}><Icon name="search" size={16} /><span>Rechercher</span><kbd>{/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd></button>
        <nav>
          {NAV.filter(g => g.items.some(([k]) => canSee(role, k))).map(g => (
            <div key={g.group || 'main'} className="navgroup">
              {g.group && <div className="navlabel">{g.group}</div>}
              {g.items.filter(([k]) => (k !== 'acces' || me?.role === 'owner') && canSee(role, k)).map(([k, l, ic]) => (
                <a key={k} href={'#' + k} className={page === k ? 'on' : ''}>
                  <Icon name={ic} /><span>{l}</span>{badges[k] ? <i className="badge">{badges[k]}</i> : null}
                </a>
              ))}
            </div>
          ))}
          <div className="navgroup">
            <div className="navlabel">Le reste</div>
            <a href={OLD_COCKPIT} target="_blank" rel="noopener"><Icon name="external" /><span>Ancien cockpit</span></a>
          </div>
        </nav>
        <div className="me">
          <div className="avatar">{(session.user.email || '?')[0].toUpperCase()}</div>
          <div className="meinfo"><b>{session.user.email}</b><span>{me ? ({ owner: 'Propriétaire', manager: 'Manager', va: 'VA', chatter: 'Chatter', member: 'Membre' }[me.role]) : 'Sans accès'}</span></div>
          <button className="iconbtn bellbtn" title="Notifications" aria-expanded={bell} onClick={() => setBell(b => !b)}><Icon name="bell" />{notifs.length ? <i className="badge">{notifs.length > 99 ? '99+' : notifs.length}</i> : null}</button>
          <button className="iconbtn" title="Se déconnecter" onClick={() => sb.auth.signOut()}><Icon name="logout" /></button>
          {bell && <div className="bellpop" role="dialog" aria-label="Notifications">
            <div className="bellhead"><b>À traiter</b><button className="iconbtn" onClick={() => setBell(false)} aria-label="Fermer"><Icon name="x" /></button></div>
            {notifs.length ? notifs.slice(0, 40).map(n => <a key={n.k} href={n.href} onClick={() => setBell(false)}><i className={'dot ' + n.c} />{n.t}</a>) : <p className="muted small">Rien à traiter. Bravo.</p>}
          </div>}
        </div>
      </aside>
      <div className="mainwrap">
        <header className="topbar">
          <button className="iconbtn menu" onClick={() => setOpen(o => !o)} aria-label="Menu"><Icon name="menu" /></button>
          <div className="crumbs">{(NAV.flatMap(g => g.items).find(i => i[0] === page) || [, 'Luviano'])[1]}{focus && <span className="focustag">{models.find(m => m.id === focus)?.stage_name}<button onClick={() => setFocus(null)} aria-label="Voir toutes les créatrices"><Icon name="x" size={12} /></button></span>}</div>
          {allowed && <ActionsButton page={page} models={ctx.models} focus={focus} session={session} />}
          {allowed && <AgentChip page={page} />}
        </header>
        <main className="content">
          {err && <div className="alert">Connexion à la base impossible : {err}</div>}
          {!allowed && !err ? (
            <div className="card empty-state"><h2>Ton compte n'a pas encore accès</h2><p>Demande au propriétaire de l'agence d'ajouter <b>{session.user.email}</b> dans « Accès équipe ».</p></div>
          ) : (
            <React.Fragment key={(focus || 'all') + '-' + tick}>
              {canSee(role, page) && <>
              {page === 'journee' && <Journee {...ctx} />}
              {page === 'dashboard' && <Dashboard {...ctx} />}
              {page === 'taches' && <Taches {...ctx} sub={sub} />}
              {page === 'saisie' && <Saisie {...ctx} />}
              {page === 'protection' && <Protection {...ctx} sub={sub} />}
              {page === 'calendrier' && <Calendrier {...ctx} sub={sub} />}
              {page === 'trafic' && <Trafic {...ctx} sub={sub} />}
              {page === 'recrutement' && <Recrutement {...ctx} sub={sub} />}
              {page === 'coaching' && <Coaching {...ctx} sub={sub} />}
              {page === 'equipe' && <Equipe {...ctx} sub={sub} />}
              {page === 'finance' && <Finance {...ctx} sub={sub} />}
              {page === 'admin' && <Admin {...ctx} sub={sub} />}
              {page === 'creatrices' && <Creatrices {...ctx} sub={sub} />}
              {page === 'contenu' && <Contenu {...ctx} sub={sub} />}
              {page === 'radar' && <Radar {...ctx} sub={sub} />}
              {page === 'edit' && <Edit {...ctx} />}
              {page === 'live' && <Live {...ctx} />}
              {page === 'roadmap' && <Roadmap {...ctx} sub={sub} />}
              {page === 'fiches' && <Fiches {...ctx} sub={sub} />}
              {page === 'requetes' && <Requetes {...ctx} sub={sub} />}
              {page === 'customs' && <Customs {...ctx} sub={sub} />}
              {page === 'library' && <Library {...ctx} sub={sub} />}
              {page === 'daily' && <Daily {...ctx} />}
              {page === 'batches' && <Batches {...ctx} sub={sub} />}
              {page === 'trends' && <TrendFinder {...ctx} sub={sub} />}
              {page === 'agents' && <Agents {...ctx} />}
              {page === 'stats' && <Stats {...ctx} sub={sub} />}
              {page === 'fans' && <Fans {...ctx} />}

              {page === 'acces' && me?.role === 'owner' && <Acces {...ctx} />}
              </>}
              {!canSee(role, page) && <div className="alert info">Ton compte n'a pas accès à cette page. Demande au propriétaire de changer ton rôle.</div>}
            </React.Fragment>
          )}
        </main>
        {allowed && <ChatFab page={page} />}
        {search && <SearchPalette nav={NAV.flatMap(g => g.items).filter(([k]) => canSee(role, k))} onClose={() => setSearch(false)} />}
      </div>
    </div>
  );
}

function ChatFab({ page }) {
  const { agents, openChat } = useAgents();
  const a = agents.find(x => x.slug === SECTION_AGENT[page]) || agents.find(x => x.slug === 'victor');
  if (!a) return null;
  return <button className="chatfab" onClick={() => openChat(a.slug)} title={'Discuter avec ' + a.name}><Avatar a={a} size={34} /><span>Discuter avec {a.name}</span></button>;
}
