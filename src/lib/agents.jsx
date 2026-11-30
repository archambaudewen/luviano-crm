import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { sb, rows, ago, copyText, today } from './sb.js';
import { Icon } from '../ui.jsx';

/* Agent de chaque page du CRM */
export const SECTION_AGENT = {
  journee: 'theo', dashboard: 'victor', live: 'victor', roadmap: 'victor', taches: 'victor', requetes: 'victor',
  creatrices: 'clara', fiches: 'leo', saisie: 'eva', protection: 'sasha',
  contenu: 'maya', customs: 'eva', library: 'maya', daily: 'hugo', batches: 'maya', edit: 'maya', calendrier: 'maya',
  radar: 'iris', trends: 'iris', trafic: 'hugo',
  recrutement: 'lea', fans: 'eva', stats: 'max', agents: 'victor', coaching: 'sacha', equipe: 'nora', finance: 'max', admin: 'ines'
};
const ALIAS = { directeur: 'victor', direction: 'victor', trafic: 'hugo', contenu: 'maya', veille: 'iris', prospection: 'lea', recrutement: 'lea', fans: 'eva', stats: 'max', agents: 'victor', equipe: 'nora', finance: 'max', talent: 'clara', protection: 'sasha', juridique: 'ines', fiscalite: 'adrien' };

export function agentFor(label, agents) {
  const t = String(label || '').trim(), low = t.toLowerCase(); if (!t) return null;
  const m = t.match(/^Auto · (.+)$/); if (m) return agents.find(a => a.name.toLowerCase() === m[1].toLowerCase()) || null;
  const k = t.match(/^agent:(\w+)/); if (k) { const slug = ALIAS[k[1]] || k[1]; return agents.find(a => a.slug === slug) || null; }
  return agents.find(a => a.name.toLowerCase() === low || (a.role || '').toLowerCase() === low || (a.aliases || []).some(x => x.toLowerCase() === low || low.startsWith(x.toLowerCase() + ' '))) || null;
}

const SKINS = ['#f6d7c3', '#e8b896', '#c98e66', '#9a6542', '#6b4430'];
const col = c => (/^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? c : '#6b1a2b');

export function Avatar({ a, size = 32, x, y }) {
  if (!a) return null;
  if (a.image_url && /^https:\/\//.test(a.image_url)) return <img className="av" src={a.image_url} alt={a.name} width={size} height={size} />;
  const p = a.avatar || {}, sk = SKINS[Math.max(0, Math.min(4, parseInt(p.skin, 10) || 0))], hc = col(p.hc), sh = col(p.shirt || a.color), bg = col(p.bg || '#e9e2dc'), h = parseInt(p.hair, 10) || 0, acc = String(p.acc || 'none');
  const id = 'avc-' + String(a.slug).replace(/[^a-z]/g, '') + '-' + size;
  const back = { 1: <path d="M29 46C27 24 39 17 50 17C62 17 73 24 71 46L73 76C65 72 61 67 61 60H39C39 67 35 72 27 76Z" fill={hc} />, 5: <path d="M29 47C27 25 39 18 50 18C61 18 73 25 71 47V60H63V41C58 34 42 34 37 41V60H29Z" fill={hc} /> }[h] || null;
  const tops = [
    <path d="M32 42C31 26 41 19 51 19C62 19 70 26 68 42C65 33 58 29 50 29C42 29 36 33 32 42Z" fill={hc} />,
    <path d="M33 40C34 27 42 21 50 21C60 21 67 27 67 40C60 31 52 29 44 30C39 31 35 35 33 40Z" fill={hc} />,
    <g><circle cx="50" cy="17" r="8" fill={hc} /><path d="M33 40C34 27 42 22 50 22C59 22 66 27 67 40C61 32 39 32 33 40Z" fill={hc} /></g>,
    <g fill={hc}><circle cx="36" cy="33" r="6" /><circle cx="43" cy="26" r="7" /><circle cx="52" cy="24" r="7" /><circle cx="61" cy="28" r="7" /><circle cx="66" cy="36" r="5" /><circle cx="34" cy="40" r="4" /></g>,
    <path d="M33.5 40C34 28 41 22 50 22C59 22 66 28 66.5 40C62 33 56 31 50 31C44 31 38 33 33.5 40Z" fill={hc} opacity=".9" />,
    <path d="M33 41C34 27 42 21 50 21C60 21 67 27 67 41C63 33 56 30 49 30C43 30 37 34 33 41Z" fill={hc} />
  ];
  const accs = {
    glasses: <g fill="none" stroke="#1d1416" strokeWidth="1.6"><circle cx="43" cy="45" r="5" /><circle cx="57" cy="45" r="5" /><path d="M48 45h4" /></g>,
    headset: <g><path d="M31 46C31 30 39 22 50 22C61 22 69 30 69 46" fill="none" stroke="#1d1416" strokeWidth="2.4" /><rect x="28" y="42" width="6" height="10" rx="3" fill="#1d1416" /><rect x="66" y="42" width="6" height="10" rx="3" fill="#1d1416" /></g>,
    earrings: <g><circle cx="33" cy="53" r="2.2" fill="#d9a441" /><circle cx="67" cy="53" r="2.2" fill="#d9a441" /></g>,
    cap: <g><path d="M32 38C32 26 40 20 50 20C60 20 68 26 68 38Z" fill={sh} /><path d="M50 37H76C76 40 72 41 68 41H50Z" fill={sh} /></g>
  };
  return (
    <svg className="av" x={x} y={y} width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={a.name}>
      <clipPath id={id}><circle cx="50" cy="50" r="50" /></clipPath>
      <g clipPath={`url(#${id})`}>
        <circle cx="50" cy="50" r="50" fill={bg} />{back}
        <path d="M14 100C18 79 33 71 50 71C67 71 82 79 86 100Z" fill={sh} />
        <rect x="43" y="58" width="14" height="15" rx="5" fill={sk} />
        <ellipse cx="33.5" cy="47" rx="3" ry="4" fill={sk} /><ellipse cx="66.5" cy="47" rx="3" ry="4" fill={sk} /><ellipse cx="50" cy="45" rx="17" ry="20" fill={sk} />
        {tops[h % 6]}
        <circle cx="43" cy="46" r="1.9" fill="#1d1416" /><circle cx="57" cy="46" r="1.9" fill="#1d1416" />
        <path d="M45 54Q50 58 55 54" fill="none" stroke="#1d1416" strokeWidth="1.6" strokeLinecap="round" />
        {accs[acc] || null}
      </g>
    </svg>
  );
}

/* Contexte partagé : liste des agents, journal, ouverture de la discussion */
const Ctx = createContext(null);
export const useAgents = () => useContext(Ctx) || { agents: [], log: [], openChat: () => {}, reload: () => {} };

export function AgentsProvider({ children, session }) {
  const [agents, setAgents] = useState([]);
  const [log, setLog] = useState([]);
  const [chat, setChat] = useState(null);
  const reload = useCallback(async () => {
    try {
      const [a, l] = await Promise.all([
        rows(sb.from('ai_agents').select('*').order('sort')),
        rows(sb.from('agent_log').select('id,agent,action,output,created_at').order('created_at', { ascending: false }).limit(150))
      ]);
      setAgents(a); setLog(l);
    } catch { /* base indisponible : on garde l'état */ }
  }, []);
  useEffect(() => { reload(); const i = setInterval(reload, 120000); return () => clearInterval(i); }, [reload]);
  const openChat = useCallback((slug, ctx) => setChat({ slug, ctx: ctx || null }), []);
  const value = useMemo(() => ({ agents, log, reload, openChat }), [agents, log, reload, openChat]);
  return <Ctx.Provider value={value}>{children}{chat && <ChatPanel slug={chat.slug} ctx={chat.ctx} session={session} onClose={() => setChat(null)} onSlug={s => setChat({ slug: s, ctx: null })} />}</Ctx.Provider>;
}

export const lastOf = (a, log, agents) => log.find(l => agentFor(l.agent, agents)?.slug === a.slug);
export const outText = o => (!o ? '' : typeof o === 'string' ? o : o.text || o.message || o.reason || '');

/* Agent de la page, dans la barre du haut : un clic montre ce qu'il fait */
export function AgentChip({ page }) {
  const { agents, log, openChat } = useAgents();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => setOpen(false), [page]);
  useEffect(() => { if (!open) return; const f = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }; addEventListener('mousedown', f); return () => removeEventListener('mousedown', f); }, [open]);
  const slugs = page === 'contenu' ? ['maya', 'iris'] : [SECTION_AGENT[page]];
  const list = slugs.map(s => agents.find(a => a.slug === s)).filter(Boolean);
  if (!list.length) return null;
  return (
    <div className="agchip" ref={ref}>
      <button className="agchipbtn" aria-expanded={open} onClick={() => setOpen(o => !o)} title="L'agent IA de cette page">
        <span className="agstack">{list.map(a => <Avatar key={a.slug} a={a} size={28} />)}</span>
        <span className="agchiptxt">{list.map(a => a.name).join(' et ')}<small>{list.length > 1 ? 'Agents de cette page' : list[0].role}</small></span>
      </button>
      {open && <div className="agpop">{list.map(a => {
        const last = lastOf(a, log, agents);
        return (
          <div key={a.slug} className="agpopitem">
            <div className="ahtop"><Avatar a={a} size={40} /><div className="grow"><b>{a.name}</b><small className="muted">{a.role}</small></div>{a.status === 'paused' ? <span className="pill">En pause</span> : <span className="pill green">En service</span>}</div>
            <p className="small">{a.mission}</p>
            <div className="jobs">{(a.auto_jobs || []).map(j => <span key={j} className="chip static">⟳ {j}</span>)}</div>
            {last && <p className="small muted">Dernière action {ago(last.created_at)} : <b>{last.action}</b>{outText(last.output) ? ' — ' + outText(last.output).slice(0, 400) : ''}</p>}
            <div className="toolbar"><button className="btn sm primary" onClick={() => { setOpen(false); openChat(a.slug); }}><Icon name="chat" size={14} />Discuter avec {a.name}</button><a className="btn sm ghost" href="#agents" onClick={() => setOpen(false)}>Tous les agents</a></div>
          </div>);
      })}</div>}
    </div>
  );
}

/* Bandeau de l'agent en haut d'une page */
export function AgentHero({ page }) {
  const { agents, log, openChat } = useAgents();
  const [open, setOpen] = useState(false);
  const slugs = page === 'contenu' || page === 'radar' ? (page === 'contenu' ? ['maya', 'iris'] : ['iris']) : [SECTION_AGENT[page]];
  const list = slugs.map(s => agents.find(a => a.slug === s)).filter(Boolean);
  if (!list.length) return null;
  return (
    <div className="aheros">{list.map(a => {
      const last = lastOf(a, log, agents);
      return (
        <div key={a.slug} className="ahero" style={{ '--ac': col(a.color) }}>
          <Avatar a={a} size={42} />
          <div className="ahtxt">
            <div className="ahtop"><b>{a.name}</b><span className="muted">{a.role}</span>{a.status === 'paused' ? <span className="pill">En pause</span> : <span className="pill green">En service</span>}</div>
            <small className="muted">{last ? 'Dernière action ' + ago(last.created_at) + ' : ' + last.action : a.mission}</small>
            {open && <div className="ahmore"><p className="small">{a.mission}</p><div className="chips">{(a.auto_jobs || []).map(j => <span key={j} className="chip static">⟳ {j}</span>)}</div>{last && outText(last.output) && <p className="small muted">{outText(last.output).slice(0, 600)}</p>}</div>}
          </div>
          <div className="ahacts"><button className="btn sm ghost" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? 'Moins' : 'Ce qu\'il fait'}</button><button className="btn sm" onClick={() => openChat(a.slug)}><Icon name="chat" size={14} />Discuter</button></div>
        </div>);
    })}</div>
  );
}

/* Discussion avec un agent */
function ChatPanel({ slug, ctx, session, onClose, onSlug }) {
  const { agents, reload } = useAgents();
  const a = agents.find(x => x.slug === slug) || agents.find(x => x.status !== 'paused');
  const [msgs, setMsgs] = useState(null);
  const [txt, setTxt] = useState(ctx?.prompt || '');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const box = useRef(null), input = useRef(null);
  useEffect(() => {
    if (!a) return;
    setMsgs(null); setNote('');
    (async () => {
      const r = await rows(sb.from('agent_chats').select('role,content,created_at').eq('agent_slug', a.slug).order('created_at', { ascending: false }).limit(60)).catch(() => []);
      const out = []; for (const m of r) { if (m.role === 'reset') break; out.push(m); }
      setMsgs(out.reverse());
    })();
    setTimeout(() => input.current?.focus(), 60);
  }, [a?.slug]); // eslint-disable-line
  useEffect(() => { if (box.current) box.current.scrollTop = 1e6; }, [msgs]);
  useEffect(() => { const f = e => e.key === 'Escape' && onClose(); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [onClose]);
  if (!a) return null;

  async function apply(actions) {
    const done = []; const day = [];
    for (const x of actions || []) {
      if (!x || typeof x !== 'object' || !x.title) continue;
      if (x.type === 'add_task') {
        const pole = ['chatting', 'contenu', 'trafic', 'recrutement', 'talent', 'equipe', 'finance', 'protection', 'intelligence', 'direction'].includes(x.pole) ? x.pole : 'direction';
        const { error } = await sb.from('tasks').insert({ title: String(x.title).slice(0, 300), pole, priority: [1, 2, 3].includes(Number(x.priority)) ? Number(x.priority) : 2, status: 'todo', created_by: 'agent:' + a.slug });
        done.push(error ? '✗ Tâche non ajoutée' : '✓ Tâche ajoutée : ' + x.title);
      }
      if (x.type === 'add_day_task') day.push({ day: today(), title: String(x.title).slice(0, 200), category: ['agence', 'marketing', 'coaching', 'admin', 'perso'].includes(x.category) ? x.category : 'agence', priority: [1, 2].includes(Number(x.priority)) ? Number(x.priority) : 2, source: a.slug, help_title: x.help_body ? 'Prêt à l\'emploi' : null, help_body: x.help_body || null });
    }
    if (day.length) { const { error } = await sb.from('daily_plan').insert(day); done.push(error ? '✗ Ma journée : ' + error.message : '✓ ' + day.length + ' tâche(s) ajoutée(s) à Ma journée'); }
    return done;
  }
  async function send(e) {
    e?.preventDefault(); const t = txt.trim(); if (!t || busy) return;
    setBusy(true); setTxt(''); setNote('');
    const hist = msgs || [];
    setMsgs([...hist, { role: 'archi', content: t }, { role: 'agent', content: '…' }]);
    sb.from('agent_chats').insert({ agent_slug: a.slug, role: 'archi', content: t.slice(0, 6000) }).then(() => {}, () => {});
    try {
      const { data: s } = await sb.auth.getSession();
      const r = await fetch('/api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (s.session?.access_token || session?.access_token || '') }, body: JSON.stringify({ slug: a.slug, message: (ctx?.text ? 'Contexte : ' + ctx.text + '\n\n' : '') + t, history: hist.slice(-12) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (j.error === 'missing_key') { setNote('key'); setMsgs([...hist, { role: 'archi', content: t }]); setTxt(t); return; }
        throw new Error(j.error || 'erreur ' + r.status);
      }
      const done = await apply(j.actions);
      const reply = (j.reponse || 'C\'est noté.') + (done.length ? '\n\n' + done.join('\n') : '');
      setMsgs([...hist, { role: 'archi', content: t }, { role: 'agent', content: reply }]);
      await sb.from('agent_chats').insert({ agent_slug: a.slug, role: 'agent', content: reply.slice(0, 12000) });
      sb.from('agent_log').insert({ agent: a.name, action: 'Conversation avec Archi', output: { text: 'Q : ' + t.slice(0, 300) + '\nR : ' + reply.slice(0, 1500) } }).then(() => reload(), () => {});
    } catch (err) {
      setMsgs([...hist, { role: 'archi', content: t }, { role: 'agent', content: 'Je n\'ai pas pu répondre : ' + err.message }]);
    } finally { setBusy(false); input.current?.focus(); }
  }
  async function reset() { await sb.from('agent_chats').insert({ agent_slug: a.slug, role: 'reset' }); setMsgs([]); }
  async function toDay(m) {
    const { error } = await sb.from('daily_plan').insert({ day: today(), title: m.content.split('\n')[0].slice(0, 110), category: 'agence', priority: 2, source: a.slug, help_title: 'Message de ' + a.name, help_body: m.content.slice(0, 4000) });
    setNote(error ? 'Erreur : ' + error.message : 'Ajouté à Ma journée.');
  }
  const ags = agents.filter(x => x.status !== 'paused');
  return (
    <div className="chatwrap" role="dialog" aria-label={'Discussion avec ' + a.name}>
      <div className="chathead">
        <Avatar a={a} size={38} /><div className="grow"><b>{a.name}</b><small className="muted">{a.role}</small></div>
        <button className="btn sm ghost" onClick={reset} title="Nouvelle conversation">Nouvelle</button>
        <button className="iconbtn" onClick={onClose} aria-label="Fermer"><Icon name="x" /></button>
      </div>
      <div className="chatpick" role="tablist">{ags.map(x => <button key={x.slug} role="tab" aria-selected={x.slug === a.slug} className={x.slug === a.slug ? 'on' : ''} onClick={() => onSlug(x.slug)}><Avatar a={x} size={20} />{x.name}</button>)}</div>
      {ctx?.label && <div className="chatctx">Sujet : {ctx.label}</div>}
      <div className="chatmsgs" ref={box}>
        {msgs === null ? <p className="muted small">Chargement…</p> : msgs.length ? msgs.map((m, i) => (
          <div key={i} className={'cmsg ' + (m.role === 'archi' ? 'me' : 'ag')}>
            <div className="cbody">{m.content}</div>
            {m.role === 'agent' && m.content !== '…' && <div className="cacts"><button className="btn sm ghost" onClick={async () => setNote((await copyText(m.content)) ? 'Copié.' : 'Copie impossible.')}><Icon name="copy" size={13} />Copier</button><button className="btn sm ghost" onClick={() => toDay(m)}><Icon name="check" size={13} />Ajouter à Ma journée</button></div>}
          </div>)) : <p className="muted small chatempty">Écris à {a.name}. {a.mission}</p>}
      </div>
      {note === 'key' ? <div className="alert info small">Pour que les agents répondent dans le CRM, ajoute ta clé Anthropic dans Vercel : projet luviano-crm → Settings → Environment Variables → nom <b>ANTHROPIC_API_KEY</b>, puis redéploie. En attendant, la discussion marche toujours dans l'ancien cockpit, ouvert dans Claude.</div> : note ? <p className="muted small" role="status">{note}</p> : null}
      <form className="chatform" onSubmit={send}>
        <textarea ref={input} rows="2" value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e); }} placeholder={'Message pour ' + a.name} aria-label={'Message pour ' + a.name} />
        <button className="btn primary" disabled={busy || !txt.trim()}><Icon name="send" />{busy ? '…' : 'Envoyer'}</button>
      </form>
    </div>
  );
}
