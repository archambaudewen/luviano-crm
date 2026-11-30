import React, { useEffect, useRef, useState } from 'react';
import { sb } from './sb.js';
import { Icon } from '../ui.jsx';

/* Recherche globale (Cmd + K ou Ctrl + K) : pages, créatrices, demandes, tâches, fans, recrues, équipe… */
const SOURCES = [
  ['models', 'stage_name', 'Créatrice', r => '#creatrices/' + r.id, 'stage_name'],
  ['content_requests', 'title', 'Demande de contenu', () => '#contenu/todo', 'title'],
  ['tasks', 'title', 'Tâche', () => '#taches', 'title'],
  ['fans', 'username', 'Fan', () => '#fans', 'username'],
  ['recruits', 'handle', 'Recrue', () => '#recrutement', 'handle'],
  ['team_members', 'display_name', 'Équipe', () => '#equipe', 'display_name'],
  ['coaching_leads', 'handle', 'Prospect coaching', () => '#coaching/leads', 'handle'],
  ['custom_orders', 'fan', 'Custom', () => '#customs', 'fan'],
  ['requetes', 'subject', 'Requête', () => '#requetes', 'subject'],
  ['legal_docs', 'title', 'Document', () => '#admin', 'title'],
  ['knowledge', 'title', 'Règle ou savoir', () => '#admin/regles', 'title'],
  ['script_templates', 'title', 'Modèle de script', () => '#contenu/modeles', 'title']
];

export function SearchPalette({ nav, onClose }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState([]);
  const [i, setI] = useState(0);
  const input = useRef(null);
  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => {
    const t = q.trim();
    const pages = nav.filter(([, l]) => !t || l.toLowerCase().includes(t.toLowerCase())).map(([k, l, ic]) => ({ k: 'p' + k, t: l, sub: 'Page', href: '#' + k, ic }));
    if (t.length < 2) { setRes(pages.slice(0, 12)); setI(0); return; }
    let off = false;
    const term = t.replace(/[%,()]/g, ' ');
    const h = setTimeout(async () => {
      const out = await Promise.all(SOURCES.map(([tb, col, label, href, show]) => sb.from(tb).select('id,' + show).ilike(col, '%' + term + '%').limit(5).then(({ data }) => (data || []).map(r => ({ k: tb + r.id, t: r[show], sub: label, href: href(r), ic: 'inbox' })), () => [])));
      if (!off) { setRes([...pages.slice(0, 5), ...out.flat()]); setI(0); }
    }, 180);
    return () => { off = true; clearTimeout(h); };
  }, [q, nav]);
  function go(r) { if (!r) return; location.hash = r.href.slice(1); onClose(); }
  return (
    <div className="modalbg" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-label="Recherche">
        <div className="palin"><Icon name="search" /><input ref={input} value={q} placeholder="Chercher une page, une créatrice, un fan, une tâche…" aria-label="Rechercher dans le CRM"
          onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(res.length - 1, x + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(0, x - 1)); } if (e.key === 'Enter') go(res[i]); }} /><kbd>Échap</kbd></div>
        <ul className="palres" role="listbox">{res.map((r, k) => <li key={r.k} role="option" aria-selected={k === i} className={k === i ? 'on' : ''} onMouseEnter={() => setI(k)} onClick={() => go(r)}><Icon name={r.ic || 'inbox'} size={16} /><span className="grow">{r.t}</span><small className="muted">{r.sub}</small></li>)}
          {!res.length && <li className="muted small">Aucun résultat.</li>}</ul>
      </div>
    </div>
  );
}

/* Pages visibles selon le rôle du compte */
export const ROLE_PAGES = {
  owner: null,
  manager: p => !['acces', 'finance'].includes(p),
  member: p => !['acces', 'finance', 'admin'].includes(p),
  chatter: p => ['journee', 'live', 'fiches', 'fans', 'customs', 'requetes', 'taches', 'stats'].includes(p),
  va: p => ['journee', 'live', 'contenu', 'library', 'daily', 'batches', 'edit', 'radar', 'trends', 'trafic', 'calendrier', 'requetes', 'taches'].includes(p)
};
export const canSee = (role, page) => { const f = ROLE_PAGES[role || 'member']; return !f || f(page); };
