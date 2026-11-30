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
import { Icon } from './ui.jsx';

const OLD_COCKPIT = 'https://claude.ai/artifact/4CxUcV5xE3XsXuc2yfRxqy';

const NAV = [
  { group: null, items: [['journee', 'Ma journée', 'check'], ['dashboard', 'Dashboard', 'grid'], ['taches', 'Tâches', 'inbox']] },
  { group: 'Créatrices', items: [['creatrices', 'Créatrices', 'users'], ['saisie', 'Chiffres', 'trend'], ['protection', 'Protection', 'key']] },
  { group: 'Contenu', items: [['contenu', 'Contenu demandé', 'inbox'], ['calendrier', 'Calendrier et briefs', 'film'], ['edit', 'Edit', 'film']] },
  { group: 'Marketing', items: [['radar', 'Radar', 'radar'], ['trafic', 'Trafic', 'send']] },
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
  return <Shell session={session} />;
}

function Shell({ session }) {
  const [page, sub] = useHash();
  const [models, setModels] = useState([]);
  const [me, setMe] = useState(null);
  const [err, setErr] = useState('');
  const [badges, setBadges] = useState({});
  const [open, setOpen] = useState(false);

  const loadBase = useCallback(async () => {
    try {
      const [m, u, cr] = await Promise.all([
        rows(sb.from('models').select('*').neq('status', 'ended').order('stage_name')),
        rows(sb.from('app_users').select('*').eq('email', session.user.email.toLowerCase())),
        rows(sb.from('content_requests').select('status,due_date').in('status', ['todo', 'redo', 'to_check']))
      ]);
      setModels(m); setMe(u[0] || null); setErr('');
      const t = new Date().toISOString().slice(0, 10);
      setBadges({ contenu: cr.filter(r => r.status === 'to_check' || (r.due_date && r.due_date < t && r.status !== 'to_check')).length });
    } catch (e) { setErr(e.message); }
  }, [session]);
  useEffect(() => { loadBase(); }, [loadBase]);
  useEffect(() => { sb.rpc('run_automations').then(() => {}, () => {}); }, []);
  useEffect(() => { setOpen(false); }, [page]);

  if (me === null && !err && models.length === 0) {
    // en attente du premier chargement
  }
  const allowed = me !== null;
  const ctx = { models, me, reloadBase: loadBase, session };

  return (
    <div className={'shell' + (open ? ' navopen' : '')}>
      <aside className="side">
        <div className="brand"><img src="/logo.svg" alt="" /><div><b>Luviano</b><span>CRM agence</span></div></div>
        <nav>
          {NAV.map(g => (
            <div key={g.group || 'main'} className="navgroup">
              {g.group && <div className="navlabel">{g.group}</div>}
              {g.items.filter(([k]) => k !== 'acces' || me?.role === 'owner').map(([k, l, ic]) => (
                <a key={k} href={'#' + k} className={page === k ? 'on' : ''}>
                  <Icon name={ic} /><span>{l}</span>{badges[k] ? <i className="badge">{badges[k]}</i> : null}
                </a>
              ))}
            </div>
          ))}
          <div className="navgroup">
            <div className="navlabel">Le reste</div>
            <a href={OLD_COCKPIT} target="_blank" rel="noopener"><Icon name="external" /><span>Agents IA (ancien cockpit)</span></a>
          </div>
        </nav>
        <div className="me">
          <div className="avatar">{(session.user.email || '?')[0].toUpperCase()}</div>
          <div className="meinfo"><b>{session.user.email}</b><span>{me ? ({ owner: 'Propriétaire', manager: 'Manager', va: 'VA', chatter: 'Chatter', member: 'Membre' }[me.role]) : 'Sans accès'}</span></div>
          <button className="iconbtn" title="Se déconnecter" onClick={() => sb.auth.signOut()}><Icon name="logout" /></button>
        </div>
      </aside>
      <div className="mainwrap">
        <header className="topbar">
          <button className="iconbtn menu" onClick={() => setOpen(o => !o)} aria-label="Menu"><Icon name="menu" /></button>
          <div className="crumbs">{(NAV.flatMap(g => g.items).find(i => i[0] === page) || [, 'Luviano'])[1]}</div>
        </header>
        <main className="content">
          {err && <div className="alert">Connexion à la base impossible : {err}</div>}
          {!allowed && !err ? (
            <div className="card empty-state"><h2>Ton compte n'a pas encore accès</h2><p>Demande au propriétaire de l'agence d'ajouter <b>{session.user.email}</b> dans « Accès équipe ».</p></div>
          ) : (
            <>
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
              {page === 'acces' && me?.role === 'owner' && <Acces {...ctx} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
