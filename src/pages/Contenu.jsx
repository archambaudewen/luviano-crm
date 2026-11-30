import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { sb, rows, today, addDays, dayLabel, isLate, KIND, STATUS, safeUrl, isEnglish, fmtNum } from '../lib/sb.js';
import { Icon, Tabs, Modal, ModelChips, Pill, Empty, useToast } from '../ui.jsx';

const TABS = [['todo', 'To Do List'], ['refaire', 'Reels à refaire'], ['modeles', 'Modèles de script'], ['verifier', 'À vérifier'], ['archive', 'Archive']];

export default function Contenu({ models, sub, reloadBase }) {
  const tab = TABS.some(t => t[0] === sub) ? sub : 'todo';
  const [reqs, setReqs] = useState(null);
  const [tpls, setTpls] = useState([]);
  const [err, setErr] = useState('');
  const [toast, say] = useToast();

  const load = useCallback(async () => {
    try {
      const [r, t] = await Promise.all([
        rows(sb.from('content_requests').select('*').order('due_date', { ascending: true, nullsFirst: false }).order('created_at')),
        rows(sb.from('script_templates').select('*').order('sort').order('title'))
      ]);
      setReqs(r); setTpls(t); setErr('');
    } catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function update(id, patch, msg) {
    const { error } = await sb.from('content_requests').update(patch).eq('id', id);
    if (error) { say('Erreur : ' + error.message); return; }
    if (msg) say(msg);
    await load(); reloadBase();
  }
  async function insert(list, msg) {
    const { error } = await sb.from('content_requests').insert(list);
    if (error) { say('Erreur : ' + error.message); return false; }
    say(msg); await load(); reloadBase(); return true;
  }

  const open = (reqs || []).filter(r => ['todo', 'redo', 'to_check'].includes(r.status));
  const counts = { verifier: open.filter(r => r.status === 'to_check').length || null, todo: open.length || null };
  const api = { models, reqs: reqs || [], tpls, update, insert, load, say };

  return (
    <div className="stack">
      <div className="pagehead">
        <div><h1>Contenu demandé</h1><p className="muted">Tout ce que tu demandes à tes créatrices, suivi au même endroit.</p></div>
      </div>
      <Tabs tabs={TABS.map(([k, l]) => [k, l, counts[k]])} value={tab} onChange={k => (location.hash = 'contenu/' + k)} />
      {err && <div className="alert">{err}</div>}
      {!reqs ? <div className="skeleton">Chargement…</div> : (
        <>
          {tab === 'todo' && <TodoList {...api} />}
          {tab === 'refaire' && <Refaire {...api} />}
          {tab === 'modeles' && <Templates {...api} />}
          {tab === 'verifier' && <Verifier {...api} />}
          {tab === 'archive' && <Archive {...api} />}
        </>
      )}
      {toast}
    </div>
  );
}

/* ---------- Une ligne par créatrice ---------- */
function TodoList({ models, reqs, update, insert, say }) {
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(null);
  const [redo, setRedo] = useState(null);
  const active = reqs.filter(r => ['todo', 'redo', 'to_check'].includes(r.status));
  const lateOld = active.filter(r => isLate(r) && r.due_date < addDays(today(), -7)).length;

  async function copyTodo(m) {
    const mine = active.filter(r => r.model_id === m.id && r.status !== 'to_check');
    const en = isEnglish(m);
    const lines = mine.map((r, i) => {
      const d = r.due_date ? (en ? new Date(r.due_date + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : dayLabel(r.due_date)) : '';
      return `${i + 1}. ${r.title}${d ? ' (' + d + ')' : ''}${r.status === 'redo' ? (en ? ' — redo: ' : ' — à refaire : ') + (r.review_note || '') : ''}${r.instructions ? '\n   ' + r.instructions.split('\n')[0] : ''}${safeUrl(r.ref_url) ? '\n   ' + r.ref_url : ''}`;
    });
    const txt = (en ? `Hey ${m.stage_name}! Here's your content list 👇\n\n` : `Coucou ${m.stage_name} ! Voici ta liste de contenu 👇\n\n`) + (lines.join('\n') || (en ? 'Nothing for now 🙌' : 'Rien pour le moment 🙌')) + (en ? '\n\nSend me each video when it\'s done 🙏' : '\n\nEnvoie-moi chaque vidéo dès qu\'elle est faite 🙏');
    try { await navigator.clipboard.writeText(txt); say('To-do copiée : colle-la dans WhatsApp.'); } catch { say('Copie impossible : sélectionne le texte à la main.'); }
  }

  return (
    <>
      <div className="toolbar">
        <button className="btn primary" onClick={() => setAdding({})}><Icon name="plus" />Ajouter une tâche</button>
        {lateOld ? <span className="muted">{lateOld} tâche(s) en retard depuis plus d'une semaine.</span> : null}
      </div>
      <div className="rowsx">
        {models.map(m => {
          const mine = active.filter(r => r.model_id === m.id);
          const late = mine.filter(isLate), check = mine.filter(r => r.status === 'to_check'), todo = mine.filter(r => ['todo', 'redo'].includes(r.status) && !isLate(r));
          const isOpen = openId === m.id;
          return (
            <div key={m.id} className={'mrow' + (isOpen ? ' open' : '')}>
              <button className="mrowhead" onClick={() => setOpenId(isOpen ? null : m.id)} aria-expanded={isOpen}>
                <span className="who"><span className="mini lg">{m.stage_name[0]}</span><b>{m.stage_name}</b></span>
                <span className="pills">
                  {late.length ? <Pill c="red">{late.length} en retard</Pill> : null}
                  {check.length ? <Pill c="blue">{check.length} à vérifier</Pill> : null}
                  <Pill>{todo.length} à faire</Pill>
                </span>
                <span className="chev">{isOpen ? '−' : '+'}</span>
              </button>
              {isOpen && (
                <div className="mrowbody">
                  <div className="toolbar">
                    <button className="btn sm" onClick={() => setAdding({ model_id: m.id })}><Icon name="plus" />Tâche pour {m.stage_name}</button>
                    <button className="btn ghost sm" onClick={() => copyTodo(m)}><Icon name="copy" />Copier sa to-do pour WhatsApp</button>
                  </div>
                  {mine.length ? <ReqTable list={mine} update={update} onRedo={setRedo} /> : <Empty title="Rien en cours pour elle" />}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {adding && <AddReq models={models} init={adding} onClose={() => setAdding(null)} onSave={async r => { if (await insert([r], 'Tâche ajoutée.')) setAdding(null); }} />}
      {redo && <RedoModal req={redo} onClose={() => setRedo(null)} onSave={async note => { await update(redo.id, { status: 'redo', review_note: note }, 'Renvoyée à refaire.'); setRedo(null); }} />}
    </>
  );
}

function ReqTable({ list, update, onRedo, showModel, models }) {
  return (
    <div className="table reqs">
      <div className="tr th"><span>Demande</span><span>Pour le</span><span>Statut</span><span>Actions</span></div>
      {list.map(r => {
        const st = STATUS[r.status] || STATUS.todo, late = isLate(r), ref = safeUrl(r.ref_url);
        return (
          <div className="tr" key={r.id}>
            <span className="req">
              <Pill c="dark">{KIND[r.kind] || r.kind}</Pill>
              <span><b>{r.title}</b>{showModel && <small> · {models.find(m => m.id === r.model_id)?.stage_name}</small>}
                {r.account_handle && <small className="muted"> · @{r.account_handle}</small>}
                {r.instructions && <small className="clip">{r.instructions}</small>}
                {r.status === 'redo' && r.review_note && <small className="warn">À refaire : {r.review_note}</small>}
                {ref && <a className="small" href={ref} target="_blank" rel="noopener">Voir la référence</a>}
              </span>
            </span>
            <span className={late ? 'late' : 'muted'}>{r.due_date ? dayLabel(r.due_date) : '—'}</span>
            <span><Pill c={late ? 'red' : st.c}>{late ? 'En retard' : st.l}</Pill></span>
            <span className="acts">
              {['todo', 'redo'].includes(r.status) && <button className="btn sm" onClick={() => update(r.id, { status: 'to_check' }, 'Reçu : à vérifier.')}><Icon name="inbox" />Reçu</button>}
              {r.status === 'to_check' && <button className="btn sm ok" onClick={() => update(r.id, { status: 'approved', review_note: null }, 'Validé.')}><Icon name="check" />Valider</button>}
              {['to_check', 'approved'].includes(r.status) && <button className="btn sm ghost" onClick={() => onRedo(r)}><Icon name="redo" />À refaire</button>}
              {r.status === 'approved' && <button className="btn sm ghost" onClick={() => update(r.id, { status: 'posted' }, 'Marqué publié.')}><Icon name="send" />Publié</button>}
              {!['posted', 'cancelled'].includes(r.status) && <button className="iconbtn" title="Annuler la demande" onClick={() => update(r.id, { status: 'cancelled' }, 'Demande annulée.')}><Icon name="x" /></button>}
              {['posted', 'cancelled', 'approved'].includes(r.status) && r.status !== 'approved' && <button className="btn sm ghost" onClick={() => update(r.id, { status: 'todo' }, 'Remise à faire.')}>Remettre</button>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function RedoModal({ req, onClose, onSave }) {
  const [note, setNote] = useState(req.review_note || '');
  return (
    <Modal title={'À refaire : ' + req.title} onClose={onClose}>
      <label htmlFor="rn">Ce qui ne va pas (elle le verra dans sa to-do)</label>
      <textarea id="rn" rows="4" value={note} onChange={e => setNote(e.target.value)} placeholder="ex. Lumière trop sombre, refais-la face à la fenêtre, 10 secondes max" />
      <div className="modalfoot"><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" disabled={!note.trim()} onClick={() => onSave(note.trim())}>Renvoyer à refaire</button></div>
    </Modal>
  );
}

function AddReq({ models, init, onClose, onSave }) {
  const [f, setF] = useState({ model_id: init.model_id || models[0]?.id, kind: init.kind || 'reel', title: init.title || '', instructions: init.instructions || '', ref_url: init.ref_url || '', due_date: init.due_date || addDays(today(), 2), account_handle: '' });
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  return (
    <Modal title="Nouvelle demande" onClose={onClose}>
      <div className="form2">
        <div><label htmlFor="am">Créatrice</label><select id="am" value={f.model_id} onChange={e => set('model_id', e.target.value)}>{models.map(m => <option key={m.id} value={m.id}>{m.stage_name}</option>)}</select></div>
        <div><label htmlFor="ak">Type</label><select id="ak" value={f.kind} onChange={e => set('kind', e.target.value)}>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      </div>
      <label htmlFor="at">Titre</label><input id="at" value={f.title} onChange={e => set('title', e.target.value)} placeholder="ex. Try-on jeans, 3 looks" />
      <label htmlFor="ai">Consigne</label><textarea id="ai" rows="3" value={f.instructions} onChange={e => set('instructions', e.target.value)} placeholder="Même cadrage que l'exemple, 10 secondes, face caméra" />
      <div className="form2">
        <div><label htmlFor="ar">Lien de référence</label><input id="ar" value={f.ref_url} onChange={e => set('ref_url', e.target.value)} placeholder="https://www.instagram.com/reel/…" /></div>
        <div><label htmlFor="ad">Pour le</label><input id="ad" type="date" value={f.due_date} onChange={e => set('due_date', e.target.value)} /></div>
      </div>
      <div className="modalfoot"><button className="btn ghost" onClick={onClose}>Annuler</button>
        <button className="btn primary" disabled={!f.title.trim() || !f.model_id} onClick={() => onSave({ ...f, title: f.title.trim(), ref_url: safeUrl(f.ref_url) || null, account_handle: f.account_handle || null, source: 'manual' })}>Ajouter</button></div>
    </Modal>
  );
}

/* ---------- Planning des Reels à refaire ---------- */
function Refaire({ models, reqs, insert, say }) {
  const [pool, setPool] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [mid, setMid] = useState(models[0]?.id || null);
  const [period, setPeriod] = useState(7);
  const [sel, setSel] = useState(null);
  const [cells, setCells] = useState({});
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const pre = sessionStorage.getItem('refaire_pick');
        const [reels, va] = await Promise.all([
          rows(sb.from('ref_reels').select('id,handle,url,thumb,views,ratio,posted_at,caption').eq('hidden', false).order('ratio', { ascending: false, nullsFirst: false }).limit(40)),
          rows(sb.from('va_accounts').select('*').eq('status', 'active').order('handle'))
        ]);
        let list = reels.map(r => ({ ...r, key: r.id }));
        if (pre) { try { const p = JSON.parse(pre); list = [{ ...p, key: p.id }, ...list.filter(x => x.id !== p.id)]; setSel(p.id); } catch {} sessionStorage.removeItem('refaire_pick'); }
        setPool(list); setAccounts(va);
      } catch (e) { say('Erreur : ' + e.message); }
    })();
  }, [say]);

  const m = models.find(x => x.id === mid);
  const accs = accounts.filter(a => a.model_id === mid);
  const rowsAcc = accs.length ? accs.map(a => ({ key: a.handle, label: '@' + a.handle })) : [{ key: '', label: 'Son compte principal' }];
  const days = Array.from({ length: period }, (_, i) => addDays(today(), i));
  const existing = reqs.filter(r => r.model_id === mid && r.kind === 'reel' && r.due_date && r.status !== 'cancelled');
  const selReel = pool.find(p => p.key === sel);
  const nCells = Object.values(cells).filter(Boolean).length;

  function addLink() {
    const u = safeUrl(link.trim()); if (!u) { say('Colle un lien qui commence par https://'); return; }
    const k = 'l' + Date.now(); setPool(p => [{ key: k, url: u, handle: (u.match(/instagram\.com\/([^/]+)\//) || [])[1] || 'lien', manual: true }, ...p]); setSel(k); setLink('');
  }
  function toggle(acc, day) {
    if (!sel) { say('Choisis d\'abord un Reel à gauche.'); return; }
    const k = acc + '|' + day; setCells(c => ({ ...c, [k]: c[k] ? null : sel }));
  }
  async function send() {
    const list = Object.entries(cells).filter(([, v]) => v).map(([k, v]) => {
      const [acc, day] = k.split('|'); const r = pool.find(p => p.key === v) || {};
      return { model_id: mid, kind: 'reel', title: 'Refaire le Reel de @' + (r.handle || 'référence'), instructions: note.trim() || null, ref_url: safeUrl(r.url), ref_reel_id: r.manual ? null : r.id, account_handle: acc || null, due_date: day, status: 'todo', source: 'radar' };
    });
    if (!list.length) return;
    if (await insert(list, list.length + ' Reel(s) ajouté(s) à la to-do de ' + m.stage_name + '.')) { setCells({}); setNote(''); }
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="cardhead"><h2>Reels à refaire</h2><span className="muted">{pool.length} dans la réserve</span></div>
        <div className="toolbar"><input className="grow" placeholder="Lien d'un Reel Instagram ou TikTok" value={link} onChange={e => setLink(e.target.value)} onKeyDown={e => e.key === 'Enter' && addLink()} /><button className="btn" onClick={addLink}><Icon name="plus" />Ajouter</button><a className="btn ghost" href="#radar"><Icon name="radar" />Radar</a></div>
        {pool.length ? <div className="reelstrip">{pool.map(p => (
          <button key={p.key} className={'reelpick' + (sel === p.key ? ' on' : '')} onClick={() => setSel(p.key)} title={p.caption || p.url}>
            {p.thumb ? <img src={p.thumb} alt="" loading="lazy" /> : <div className="thumbph"><Icon name="play" /></div>}
            {sel === p.key && <span className="tick"><Icon name="check" size={14} /></span>}
            <small>@{p.handle}{p.views ? ' · ' + fmtNum(p.views) : ''}</small>
          </button>))}</div> : <Empty title="Réserve vide">Colle un lien ci-dessus, ou ajoute des comptes dans le Radar.</Empty>}
      </section>

      <section className="card">
        <div className="planhead">
          <div><div className="eyebrowish">Pour quelle créatrice</div><ModelChips models={models} value={mid} onChange={v => { setMid(v); setCells({}); }} all={false} /></div>
          <div><div className="eyebrowish">Période</div><div className="seg">{[3, 7, 14, 30].map(p => <button key={p} className={period === p ? 'on' : ''} onClick={() => setPeriod(p)}>{p} jours</button>)}</div></div>
        </div>
        <ol className="steps"><li className={mid ? 'done' : ''}>Choisis la créatrice</li><li className={sel ? 'done' : ''}>Clique un Reel en haut</li><li className={nCells ? 'done' : ''}>Clique les cases où elle doit le tourner</li><li>Envoie</li></ol>
        <div className="plan" style={{ '--cols': period }}>
          <div className="planrow head"><span />{days.map(d => <span key={d}>{dayLabel(d)}</span>)}</div>
          {rowsAcc.map(a => (
            <div className="planrow" key={a.key}>
              <span className="acc">{a.label}</span>
              {days.map(d => {
                const k = a.key + '|' + d, picked = cells[k] && pool.find(p => p.key === cells[k]);
                const ex = existing.filter(r => r.due_date === d && (r.account_handle || '') === a.key);
                return (
                  <button key={d} className={'cell' + (picked ? ' picked' : '') + (ex.length ? ' has' : '')} onClick={() => toggle(a.key, d)} aria-label={a.label + ' ' + dayLabel(d)}>
                    {picked ? (picked.thumb ? <img src={picked.thumb} alt="" /> : <Icon name="play" />) : null}
                    {ex.map(r => <i key={r.id} className={'dot ' + (r.status === 'todo' || r.status === 'redo' ? (isLate(r) ? 'red' : 'amber') : 'green')} title={r.title + ' : ' + (STATUS[r.status]?.l || '')} />)}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="legend"><span><i className="dot hollow" />Case libre</span><span><i className="dot amber" />Dans sa to-do</span><span><i className="dot green" />Rendu</span><span><i className="dot red" />En retard</span></div>
        {!accs.length && <p className="muted small">Ajoute les comptes gérés par tes VA dans la fiche de {m?.stage_name} pour planifier compte par compte.</p>}
        <label htmlFor="cons">Consigne pour elle (facultatif)</label>
        <textarea id="cons" rows="2" value={note} onChange={e => setNote(e.target.value)} placeholder="ex. Même cadrage que l'exemple, 10 secondes, face caméra" />
        <div className="toolbar end"><span className="muted">{nCells ? nCells + ' case(s) prête(s)' : 'Aucune case choisie'}{selReel ? ' · Reel : @' + selReel.handle : ''}</span><button className="btn primary" disabled={!nCells} onClick={send}><Icon name="send" />Envoyer dans sa to-do</button></div>
      </section>
    </div>
  );
}

/* ---------- Modèles de script ---------- */
function Templates({ models, tpls, insert, load, say }) {
  const [edit, setEdit] = useState(null);
  const [sendT, setSendT] = useState(null);
  async function save(t) {
    const body = { title: t.title.trim(), kind: t.kind, language: t.language, body: t.body.trim() };
    const { error } = t.id ? await sb.from('script_templates').update(body).eq('id', t.id) : await sb.from('script_templates').insert(body);
    if (error) { say('Erreur : ' + error.message); return; }
    say('Modèle enregistré.'); setEdit(null); load();
  }
  async function remove(t) {
    const { error } = await sb.from('script_templates').delete().eq('id', t.id);
    if (error) say('Erreur : ' + error.message); else { say('Modèle supprimé.'); setEdit(null); load(); }
  }
  return (
    <>
      <div className="toolbar"><button className="btn primary" onClick={() => setEdit({ title: '', kind: 'script', language: 'en', body: '' })}><Icon name="plus" />Ajouter un modèle</button><span className="muted">Tes meilleurs tournages deviennent des scripts types, envoyés en un clic.</span></div>
      {tpls.length ? <div className="rowsx">{tpls.map(t => (
        <div key={t.id} className="tplrow">
          <Icon name="film" /><b>{t.title}</b><Pill c="dark">{t.language === 'fr' ? 'FR' : 'EN'}</Pill><small className="muted clip">{t.body.split('\n')[0]}</small>
          <span className="acts"><button className="btn sm" onClick={() => setSendT(t)}><Icon name="send" />Envoyer à une créatrice</button><button className="btn sm ghost" onClick={() => setEdit(t)}>Modifier</button></span>
        </div>))}</div> : <Empty title="Aucun modèle pour l'instant">Envoie-moi tes scripts de tournage (texte ou captures) et je les ajoute, ou crée le premier ici.</Empty>}
      {edit && (
        <Modal title={edit.id ? 'Modifier le modèle' : 'Nouveau modèle de script'} onClose={() => setEdit(null)} wide>
          <div className="form2">
            <div><label htmlFor="tt">Nom</label><input id="tt" value={edit.title} onChange={e => setEdit({ ...edit, title: e.target.value })} placeholder="ex. SCRIPT SHOWER" /></div>
            <div className="form2"><div><label htmlFor="tk">Type</label><select id="tk" value={edit.kind} onChange={e => setEdit({ ...edit, kind: e.target.value })}><option value="script">Script</option><option value="photo">Photos</option><option value="story">Stories</option><option value="reel">Reel</option><option value="custom">Custom</option></select></div>
              <div><label htmlFor="tl">Langue</label><select id="tl" value={edit.language} onChange={e => setEdit({ ...edit, language: e.target.value })}><option value="en">Anglais</option><option value="fr">Français</option></select></div></div>
          </div>
          <label htmlFor="tb">Le script (une étape par ligne)</label>
          <textarea id="tb" rows="12" value={edit.body} onChange={e => setEdit({ ...edit, body: e.target.value })} placeholder={'1. Plan large, elle entre dans la salle de bain\n2. …'} />
          <div className="modalfoot">{edit.id && <button className="btn ghost danger" onClick={() => remove(edit)}><Icon name="trash" />Supprimer</button>}<span className="grow" /><button className="btn ghost" onClick={() => setEdit(null)}>Annuler</button><button className="btn primary" disabled={!edit.title.trim() || !edit.body.trim()} onClick={() => save(edit)}>Enregistrer</button></div>
        </Modal>)}
      {sendT && <SendTpl t={sendT} models={models} onClose={() => setSendT(null)} onSend={async (mid, due) => { if (await insert([{ model_id: mid, kind: sendT.kind === 'reel' ? 'reel' : sendT.kind === 'photo' ? 'photo' : sendT.kind === 'story' ? 'story' : 'script', title: sendT.title, instructions: sendT.body, template_id: sendT.id, due_date: due, source: 'template' }], 'Script envoyé dans sa to-do.')) setSendT(null); }} />}
    </>
  );
}

function SendTpl({ t, models, onClose, onSend }) {
  const [mid, setMid] = useState(models[0]?.id); const [due, setDue] = useState(addDays(today(), 3));
  return (
    <Modal title={'Envoyer « ' + t.title + ' »'} onClose={onClose}>
      <div className="form2"><div><label htmlFor="sm">Créatrice</label><select id="sm" value={mid} onChange={e => setMid(e.target.value)}>{models.map(m => <option key={m.id} value={m.id}>{m.stage_name}</option>)}</select></div>
        <div><label htmlFor="sd">Pour le</label><input id="sd" type="date" value={due} onChange={e => setDue(e.target.value)} /></div></div>
      <pre className="preview">{t.body}</pre>
      <div className="modalfoot"><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" onClick={() => onSend(mid, due)}><Icon name="send" />Envoyer</button></div>
    </Modal>
  );
}

/* ---------- À vérifier / Archive ---------- */
function Verifier({ models, reqs, update }) {
  const [redo, setRedo] = useState(null);
  const list = reqs.filter(r => r.status === 'to_check');
  return (
    <>
      <p className="muted">Les contenus reçus. Valide tout, ou renvoie à refaire avec une note : elle la verra dans sa to-do.</p>
      {list.length ? <ReqTable list={list} update={update} onRedo={setRedo} showModel models={models} /> : <Empty title="Rien à vérifier" >Quand une créatrice t'envoie une vidéo, clique « Reçu » dans sa to-do : elle arrive ici.</Empty>}
      {redo && <RedoModal req={redo} onClose={() => setRedo(null)} onSave={async note => { await update(redo.id, { status: 'redo', review_note: note }, 'Renvoyée à refaire.'); setRedo(null); }} />}
    </>
  );
}

function Archive({ models, reqs, update }) {
  const [mid, setMid] = useState(null);
  const list = useMemo(() => reqs.filter(r => ['approved', 'posted', 'cancelled'].includes(r.status) && (!mid || r.model_id === mid)).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))), [reqs, mid]);
  return (
    <>
      <ModelChips models={models} value={mid} onChange={setMid} />
      {list.length ? <ReqTable list={list} update={update} onRedo={() => {}} showModel models={models} /> : <Empty title="Archive vide" />}
    </>
  );
}
