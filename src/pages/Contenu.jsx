import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { sb, rows, today, addDays, dayLabel, isLate, KIND, STATUS, safeUrl, isEnglish, fmtNum } from '../lib/sb.js';
import { Icon, Tabs, Modal, ModelChips, ModelSelect, HubCards, Pill, Empty, useToast } from '../ui.jsx';
import { Library } from './Evo.jsx';
import { RecordEditor } from '../Collection.jsx';

const S2 = (...o) => o;
const REQ_COLS = [
  { k: 'title', l: 'Demande', required: true, wide: true },
  { k: 'model_id', l: 'Créatrice', type: 'model', required: true },
  { k: 'kind', l: 'Type', type: 'select', required: true, opts: [S2('reel', 'Reel'), S2('script', 'Script'), S2('photo', 'Photo'), S2('story', 'Story'), S2('custom', 'Custom'), S2('social', 'Social media'), S2('other', 'Autre')] },
  { k: 'status', l: 'Statut', type: 'select', required: true, opts: [S2('todo', 'À faire'), S2('to_check', 'À vérifier'), S2('redo', 'À refaire'), S2('approved', 'Validé'), S2('posted', 'Publié'), S2('vault', 'Dans le Vault'), S2('cancelled', 'Annulé')] },
  { k: 'due_date', l: 'Pour le', type: 'date' },
  { k: 'account_handle', l: 'Compte (sans @)' },
  { k: 'ref_url', l: 'Lien de référence', type: 'url' },
  { k: 'posted_url', l: 'Lien du post publié', type: 'url' },
  { k: 'instructions', l: 'Consignes', type: 'textarea', rows: 6 },
  { k: 'review_note', l: 'Note de vérification', type: 'textarea', rows: 2 }
];
const ReqCtx = React.createContext({ load: () => {}, models: [], say: () => {} });

const TABS = [['todo', 'To Do List'], ['refaire', 'Reels à refaire'], ['modeles', 'Modèles de script'], ['scripts', 'Scripts'], ['social', 'Modèles social media'], ['uploads', 'Uploads'], ['verifier', 'À vérifier'], ['archive', 'Archive']];

async function uploadMedia(file, model_id, request_id) {
  const safe = file.name.replace(/[^\w.\-]+/g, '_').slice(-80);
  const path = `${model_id}/${Date.now()}-${safe}`;
  const { error } = await sb.storage.from('media').upload(path, file, { contentType: file.type || undefined });
  if (error) throw new Error(error.message);
  const { error: e2 } = await sb.from('media_items').insert({ model_id, path, file_name: file.name, mime: file.type, size: file.size, kind: file.type.startsWith('image') ? 'photo' : 'video', status: 'inbox', request_id: request_id || null });
  if (e2) throw new Error(e2.message);
  return path;
}

export default function Contenu({ models, sub, reloadBase }) {
  const tab = TABS.some(t => t[0] === sub) ? sub : 'todo';
  const [reqs, setReqs] = useState(null);
  const [tpls, setTpls] = useState([]);
  const [intro, setIntro] = useState('');
  const [inbox, setInbox] = useState(0);
  const [err, setErr] = useState('');
  const [toast, say] = useToast();

  const load = useCallback(async () => {
    try {
      const [r, t, i] = await Promise.all([
        rows(sb.from('content_requests').select('*').order('due_date', { ascending: true, nullsFirst: false }).order('created_at')),
        rows(sb.from('script_templates').select('*').order('sort').order('title')),
        rows(sb.from('agency_settings').select('value').eq('key', 'script_intro'))
      ]);
      const mids = new Set(models.map(m => m.id));
      setReqs(r.filter(x => mids.has(x.model_id))); setTpls(t); setIntro(i[0]?.value?.text || ''); setErr('');
      sb.from('media_items').select('id', { count: 'exact', head: true }).eq('status', 'inbox').then(({ count }) => setInbox(count || 0), () => {});
    } catch (e) { setErr(e.message); }
  }, [models]);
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
  const scriptsToCheck = open.filter(r => r.kind === 'script' && r.status === 'to_check').length;
  const api = { models, reqs: reqs || [], tpls, intro, setIntro, update, insert, load, say };
  const hub = [
    { k: 'todo', l: 'To Do List', ic: 'check', d: 'Les tâches envoyées aux créatrices, et où chacune en est.', n: open.filter(r => isLate(r) || r.status === 'to_check').length },
    { k: 'refaire', l: 'Reels à refaire', ic: 'redo', d: 'Les Reels piochés, posés jour par jour sur ses comptes, puis envoyés dans sa to-do.' },
    { k: 'modeles', l: 'Modèles de script', ic: 'doc', d: 'Les scripts types, à envoyer à une créatrice en un clic.' },
    { k: 'scripts', l: 'Scripts', ic: 'film', d: 'Les scripts rendus à valider, puis prêts pour son OnlyFans ou MYM.', n: scriptsToCheck },
    { k: 'social', l: 'Modèles social media', ic: 'images', d: 'Photos de profil, premiers posts et stories à demander pour ses comptes Instagram.' },
    { k: 'uploads', l: 'Uploads', ic: 'upload', d: 'Tous les fichiers envoyés par les créatrices, à trier.', n: inbox }
  ];
  const hubKey = ['verifier', 'archive'].includes(tab) ? 'todo' : tab;

  return (
    <ReqCtx.Provider value={{ load, models, say }}>
    <div className="stack">
      <div className="pagehead">
        <div><h1>Contenu demandé</h1><p className="muted">Tout ce que tu demandes à tes créatrices, suivi au même endroit.</p></div>
      </div>
      <HubCards items={hub} value={hubKey} onChange={k => (location.hash = 'contenu/' + k)} />
      {err && <div className="alert">{err}</div>}
      {!reqs ? <div className="skeleton">Chargement…</div> : (
        <>
          {['todo', 'verifier', 'archive'].includes(tab) && <div className="seg">{[['todo', 'En cours', open.length], ['verifier', 'À vérifier', open.filter(r => r.status === 'to_check').length], ['archive', 'Archive', (reqs || []).filter(r => ['approved', 'posted', 'vault', 'cancelled'].includes(r.status)).length]].map(([k, l, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => (location.hash = 'contenu/' + k)}>{l} <i>{n}</i></button>)}</div>}
          {tab === 'todo' && <TodoList {...api} />}
          {tab === 'refaire' && <Refaire {...api} />}
          {tab === 'modeles' && <Templates {...api} />}
          {tab === 'scripts' && <Scripts {...api} />}
          {tab === 'social' && <Social {...api} />}
          {tab === 'uploads' && <Library models={models} embedded />}
          {tab === 'verifier' && <Verifier {...api} />}
          {tab === 'archive' && <Archive {...api} />}
        </>
      )}
      {toast}
    </div>
    </ReqCtx.Provider>
  );
}

/* ---------- Une ligne par créatrice ---------- */
function TodoList({ models, reqs, update, insert, say }) {
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(null);
  const [redo, setRedo] = useState(null);
  const [recv, setRecv] = useState(null);
  const [fm, setFm] = useState(null);
  const [fs, setFs] = useState('');
  const active = reqs.filter(r => ['todo', 'redo', 'to_check'].includes(r.status) && (!fs || (fs === 'late' ? isLate(r) : r.status === fs)));
  const lateOld = reqs.filter(r => isLate(r) && r.due_date < addDays(today(), -7)).length;
  const shownModels = models.filter(m => !fm || m.id === fm);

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
        {models.length > 1 && <ModelSelect models={models} value={fm} onChange={setFm} />}
        <select value={fs} onChange={e => setFs(e.target.value)} aria-label="Statut"><option value="">Tous les statuts</option><option value="late">En retard</option><option value="to_check">À vérifier</option><option value="todo">À faire</option><option value="redo">À refaire</option></select>
        {lateOld ? <span className="muted">{lateOld} tâche(s) des semaines passées ne sont pas terminées.</span> : null}
      </div>
      <div className="rowsx">
        {shownModels.map(m => {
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
                  {mine.length ? <ReqTable list={mine} update={update} onRedo={setRedo} onReceive={setRecv} /> : <Empty title="Rien en cours pour elle" />}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {adding && <AddReq models={models} init={adding} onClose={() => setAdding(null)} onSave={async r => { if (await insert([r], 'Tâche ajoutée.')) setAdding(null); }} />}
      {redo && <RedoModal req={redo} onClose={() => setRedo(null)} onSave={async note => { await update(redo.id, { status: 'redo', review_note: note }, 'Renvoyée à refaire.'); setRedo(null); }} />}
      {recv && <ReceiveModal req={recv} onClose={() => setRecv(null)} update={update} say={say} />}
    </>
  );
}

function ReceiveModal({ req, onClose, update, say }) {
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState('');
  async function go() {
    try {
      for (let i = 0; i < files.length; i++) { setBusy('Envoi ' + (i + 1) + ' sur ' + files.length + '…'); await uploadMedia(files[i], req.model_id, req.id); }
      await update(req.id, { status: 'to_check', video_url: null }, files.length ? 'Reçu avec ' + files.length + ' fichier(s) : à vérifier.' : 'Reçu : à vérifier.');
      onClose();
    } catch (e) { setBusy(''); say('Erreur : ' + e.message); }
  }
  return <Modal title={'Reçu : ' + req.title} onClose={onClose}>
    <p className="muted small">Joins la vidéo ou les photos reçues (facultatif) : elles vont dans la Library, rattachées à cette demande, et tu pourras en faire des copies dans Edit.</p>
    <label className="filebtn"><input type="file" multiple accept="video/*,image/*" hidden onChange={e => setFiles([...e.target.files])} /><Icon name="upload" />{files.length ? files.length + ' fichier(s) choisi(s)' : 'Choisir les fichiers'}</label>
    {busy && <p className="formmsg" role="status">{busy}</p>}
    <div className="modalfoot"><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" disabled={!!busy} onClick={go}><Icon name="inbox" />{files.length ? 'Envoyer et marquer reçu' : 'Marquer reçu sans fichier'}</button></div>
  </Modal>;
}

function ReqTable({ list, update, onRedo, onReceive, showModel, models }) {
  const rc = React.useContext(ReqCtx);
  const [ed, setEd] = useState(null);
  return (
    <div className="table reqs">
      {ed && <RecordEditor table="content_requests" cols={REQ_COLS} row={ed} models={rc.models} title="Modifier la demande" onClose={() => setEd(null)} onSaved={m => { rc.say(m); rc.load(); }} />}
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
              {['todo', 'redo'].includes(r.status) && <button className="btn sm" onClick={() => onReceive ? onReceive(r) : update(r.id, { status: 'to_check' }, 'Reçu : à vérifier.')}><Icon name="inbox" />Reçu</button>}
              {r.status === 'to_check' && <button className="btn sm ok" onClick={() => update(r.id, { status: 'approved', review_note: null }, 'Validé.')}><Icon name="check" />Valider</button>}
              {r.status === 'approved' && ['script', 'custom'].includes(r.kind) && <button className="btn sm ok" onClick={() => update(r.id, { status: 'vault' }, 'Mis dans son Vault.')}>Vault</button>}
              {['to_check', 'approved'].includes(r.status) && <button className="btn sm ghost" onClick={() => onRedo(r)}><Icon name="redo" />À refaire</button>}
              {r.status === 'approved' && <button className="btn sm ghost" onClick={() => update(r.id, { status: 'posted' }, 'Marqué publié.')}><Icon name="send" />Publié</button>}
              {!['posted', 'cancelled', 'vault'].includes(r.status) && <button className="iconbtn" title="Annuler la demande" onClick={() => update(r.id, { status: 'cancelled' }, 'Demande annulée.')}><Icon name="x" /></button>}
              {['posted', 'cancelled', 'vault'].includes(r.status) && <button className="btn sm ghost" onClick={() => update(r.id, { status: 'todo' }, 'Remise à faire.')}>Remettre</button>}
              <button className="iconbtn" title="Modifier ou supprimer" onClick={() => setEd(r)}><Icon name="cog" /></button>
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
  const [upBusy, setUpBusy] = useState('');
  const usedCount = useMemo(() => { const c = {}; for (const r of reqs) if (r.ref_reel_id && r.status !== 'cancelled') c[r.ref_reel_id] = (c[r.ref_reel_id] || 0) + 1; return c; }, [reqs]);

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
  const rowsAcc = [...accs.map(a => ({ key: a.handle, label: '@' + a.handle, va: true })), { key: '', label: 'Son compte main', va: false }];
  const days = Array.from({ length: period }, (_, i) => addDays(today(), i));
  const existing = reqs.filter(r => r.model_id === mid && r.kind === 'reel' && r.due_date && r.status !== 'cancelled');
  const selReel = pool.find(p => p.key === sel);
  const nCells = Object.values(cells).filter(Boolean).length;

  function addLink() {
    const u = safeUrl(link.trim()); if (!u) { say('Colle un lien qui commence par https://'); return; }
    const k = 'l' + Date.now(); setPool(p => [{ key: k, url: u, handle: (u.match(/instagram\.com\/([^/]+)\//) || [])[1] || 'lien', manual: true }, ...p]); setSel(k); setLink('');
  }
  async function uploadRef(f) {
    if (!f) return;
    try {
      setUpBusy('Envoi de ' + f.name + '…');
      const path = 'refs/' + Date.now() + '-' + f.name.replace(/[^\w.\-]+/g, '_').slice(-60);
      const { error } = await sb.storage.from('media').upload(path, f, { contentType: f.type || undefined });
      if (error) throw new Error(error.message);
      const { data, error: e2 } = await sb.storage.from('media').createSignedUrl(path, 60 * 60 * 24 * 30);
      if (e2) throw new Error(e2.message);
      const k = 'u' + Date.now(); setPool(p => [{ key: k, url: data.signedUrl, handle: 'vidéo envoyée', manual: true, upload: true }, ...p]); setSel(k);
      say('Vidéo ajoutée à la réserve (lien valable 30 jours).');
    } catch (e) { say('Erreur : ' + e.message); }
    setUpBusy('');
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
        <div className="cardhead"><h2>Reels à refaire <small className="muted">{pool.length}</small></h2>
          <div className="toolbar"><a className="btn sm ghost" href="#radar"><Icon name="radar" />Radar</a><a className="btn sm ghost" href="#trends"><Icon name="trend" />Trend Finder</a></div></div>
        <div className="toolbar"><input className="grow" placeholder="Lien d'un Reel Instagram" value={link} onChange={e => setLink(e.target.value)} onKeyDown={e => e.key === 'Enter' && addLink()} /><button className="btn" onClick={addLink}><Icon name="plus" />Ajouter</button>
          <label className="btn ghost"><input type="file" accept="video/*" hidden onChange={e => { uploadRef(e.target.files[0]); e.target.value = ''; }} /><Icon name="upload" />Envoyer une vidéo</label>{upBusy && <span className="muted small" role="status">{upBusy}</span>}</div>
        {pool.length ? <div className="reelstrip">{pool.map(p => (
          <button key={p.key} className={'reelpick' + (sel === p.key ? ' on' : '')} onClick={() => setSel(p.key)} title={p.caption || p.url}>
            {p.thumb ? <img src={p.thumb} alt="" loading="lazy" /> : <div className="thumbph"><Icon name="play" /></div>}
            {sel === p.key && <span className="tick"><Icon name="check" size={14} /></span>}
            {usedCount[p.id] ? <span className="usedtag">Ajouté {usedCount[p.id]} fois</span> : null}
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
          {rowsAcc.map((a, i) => (
            <React.Fragment key={a.key || 'main'}>
            {(i === 0 && a.va) && <div className="plansect"><b>Comptes gérés par les VA</b><span>Elle tourne et nous renvoie, une VA poste.</span></div>}
            {!a.va && <div className="plansect"><b>Compte main</b><span>Géré par elle : elle reçoit la liste et poste elle-même.</span></div>}
            <div className="planrow">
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
            </React.Fragment>
          ))}
        </div>
        <div className="legend"><span><i className="dot hollow" />Pas encore envoyé</span><span><i className="dot amber" />Dans sa to-do, à tourner</span><span><i className="dot green" />Tourné ou rendu</span><span><i className="dot red" />En retard</span></div>
        {!accs.length && <p className="muted small">Aucun compte VA pour {m?.stage_name}. Ajoute-les dans sa fiche (Créatrices) pour planifier compte par compte.</p>}
        <label htmlFor="cons">Consigne pour elle (facultatif)</label>
        <textarea id="cons" rows="2" value={note} onChange={e => setNote(e.target.value)} placeholder="ex. Même cadrage que l'exemple, 10 secondes, face caméra" />
        <div className="toolbar end sumbar"><span>{nCells ? nCells + ' reel(s) posé(s), pas encore envoyé(s).' : 'Aucun reel posé.'}{selReel ? ' Reel choisi : @' + selReel.handle : ''}</span><button className="btn primary" disabled={!nCells} onClick={send}><Icon name="send" />Envoyer dans sa to-do</button></div>
      </section>
    </div>
  );
}

/* ---------- Modèles de script ---------- */
function Templates({ models, tpls, intro, setIntro, insert, load, say }) {
  const [edit, setEdit] = useState(null);
  const [sendT, setSendT] = useState(null);
  const [introOpen, setIntroOpen] = useState(false);
  const [introTxt, setIntroTxt] = useState(intro);
  async function saveIntro() {
    const { error } = await sb.from('agency_settings').upsert({ key: 'script_intro', value: { text: introTxt } });
    if (error) say('Erreur : ' + error.message); else { setIntro(introTxt); setIntroOpen(false); say('Introduction enregistrée.'); }
  }
  async function move(t, dir) {
    const i = tpls.findIndex(x => x.id === t.id), j = i + dir; if (j < 0 || j >= tpls.length) return;
    const list = [...tpls]; [list[i], list[j]] = [list[j], list[i]];
    const res = await Promise.all(list.map((x, k) => sb.from('script_templates').update({ sort: k }).eq('id', x.id)));
    const e = res.find(r => r.error); if (e) say('Erreur : ' + e.error.message); else load();
  }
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
      <div className="toolbar"><span className="muted grow">Tes meilleurs tournages deviennent des scripts types, envoyés en un clic.</span><button className="btn primary" onClick={() => setEdit({ title: '', kind: 'script', language: 'en', body: '' })}><Icon name="plus" />Ajouter un script</button></div>
      <button className="tplrow intro" onClick={() => { setIntroTxt(intro); setIntroOpen(true); }}><Icon name="help" /><b>Introduction</b><small className="muted grow clip">{intro ? intro.split('\n')[0] : 'Le texte par défaut commun à tous les scripts'}</small><span className="btn sm ghost">Modifier</span></button>
      {tpls.length ? <div className="rowsx">{tpls.map((t, i) => (
        <div key={t.id} className="tplrow">
          <span className="reorder"><button className="iconbtn" title="Monter" disabled={i === 0} onClick={() => move(t, -1)}><Icon name="arrowup" size={14} /></button><button className="iconbtn" title="Descendre" disabled={i === tpls.length - 1} onClick={() => move(t, 1)}><Icon name="arrowdown" size={14} /></button></span>
          <Icon name="doc" /><b>{t.title}</b><Pill c="dark">{t.language === 'fr' ? 'FR' : 'EN'}</Pill><small className="muted clip">{t.body.split('\n')[0]}</small>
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
      {introOpen && <Modal title="Introduction commune à tous les scripts" onClose={() => setIntroOpen(false)} wide>
        <p className="muted small">Ce texte est mis en tête de chaque script envoyé : règles de lumière, cadrage, tenue, comment envoyer les fichiers…</p>
        <textarea rows="10" value={introTxt} onChange={e => setIntroTxt(e.target.value)} aria-label="Introduction" placeholder={'ex. Filme en 4K, lumière du jour face à toi, téléphone à la verticale.\nEnvoie chaque vidéo séparément, sans filtre.'} />
        <div className="modalfoot"><button className="btn ghost" onClick={() => setIntroOpen(false)}>Annuler</button><button className="btn primary" onClick={saveIntro}>Enregistrer</button></div>
      </Modal>}
      {sendT && <SendTpl t={sendT} intro={intro} models={models} onClose={() => setSendT(null)} onSend={async (mid, due) => { if (await insert([{ model_id: mid, kind: sendT.kind === 'reel' ? 'reel' : sendT.kind === 'photo' ? 'photo' : sendT.kind === 'story' ? 'story' : 'script', title: sendT.title, instructions: (intro.trim() ? intro.trim() + '\n\n' : '') + sendT.body, template_id: sendT.id, due_date: due, source: 'template' }], 'Script envoyé dans sa to-do.')) setSendT(null); }} />}
    </>
  );
}

function SendTpl({ t, intro, models, onClose, onSend }) {
  const [mid, setMid] = useState(models[0]?.id); const [due, setDue] = useState(addDays(today(), 3));
  return (
    <Modal title={'Envoyer « ' + t.title + ' »'} onClose={onClose}>
      <div className="form2"><div><label htmlFor="sm">Créatrice</label><select id="sm" value={mid} onChange={e => setMid(e.target.value)}>{models.map(m => <option key={m.id} value={m.id}>{m.stage_name}</option>)}</select></div>
        <div><label htmlFor="sd">Pour le</label><input id="sd" type="date" value={due} onChange={e => setDue(e.target.value)} /></div></div>
      <pre className="preview">{(intro?.trim() ? intro.trim() + '\n\n' : '') + t.body}</pre>
      <div className="modalfoot"><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" onClick={() => onSend(mid, due)}><Icon name="send" />Envoyer</button></div>
    </Modal>
  );
}

/* ---------- À vérifier / Archive ---------- */
function Verifier({ models, reqs, update, say }) {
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
  const list = useMemo(() => reqs.filter(r => ['approved', 'posted', 'vault', 'cancelled'].includes(r.status) && (!mid || r.model_id === mid)).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))), [reqs, mid]);
  return (
    <>
      <ModelChips models={models} value={mid} onChange={setMid} />
      {list.length ? <ReqTable list={list} update={update} onRedo={() => {}} showModel models={models} /> : <Empty title="Archive vide" />}
    </>
  );
}


/* ---------- Scripts rendus : valider tout, ou faire refaire seulement les vidéos ratées ---------- */
const stepsOf = r => (r.instructions || '').split('\n').map(l => l.trim()).filter(l => /^(\d+[.)-]|[-•*])\s*/.test(l)).map(l => l.replace(/^(\d+[.)-]|[-•*])\s*/, ''));

function Scripts({ models, reqs, update, say }) {
  const [st, setSt] = useState('to_check');
  const [mid, setMid] = useState(null);
  const [rev, setRev] = useState(null);
  const all = reqs.filter(r => r.kind === 'script' && (!mid || r.model_id === mid));
  const TAB = [['to_check', 'À valider'], ['redo', 'À refaire'], ['todo', 'À tourner'], ['approved', 'Prêts pour OnlyFans'], ['vault', 'Dans le Vault']];
  const list = all.filter(r => r.status === st);
  return (
    <>
      <div className="toolbar wrap"><div className="seg">{TAB.map(([k, l]) => <button key={k} className={st === k ? 'on' : ''} onClick={() => setSt(k)}>{l} <i>{all.filter(r => r.status === k).length}</i></button>)}</div>{models.length > 1 && <ModelSelect models={models} value={mid} onChange={setMid} />}</div>
      <p className="muted small">Valide tout le script, ou seulement les vidéos ratées avec une note : elle la voit dans sa to-do. Le script validé part dans son Vault en un clic.</p>
      {list.length ? <div className="rowsx">{list.map(r => {
        const steps = stepsOf(r); const bad = r.parts?.redo || [];
        return (
          <div key={r.id} className="tplrow script">
            <Icon name="film" /><span className="grow"><b>{r.title}</b><small className="muted">{models.find(m => m.id === r.model_id)?.stage_name} · {steps.length ? steps.length + ' vidéo(s)' : 'script libre'}{r.due_date ? ' · ' + dayLabel(r.due_date) : ''}</small>
              {r.status === 'redo' && r.review_note && <small className="warn">{r.review_note}</small>}</span>
            <span className="acts">
              {r.status === 'to_check' && <><button className="btn sm ok" onClick={() => update(r.id, { status: 'approved', review_note: null, parts: null }, 'Script validé : prêt pour OnlyFans.')}><Icon name="check" />Tout valider</button><button className="btn sm ghost" onClick={() => setRev(r)}><Icon name="redo" />Faire refaire</button></>}
              {['todo', 'redo'].includes(r.status) && <button className="btn sm" onClick={() => update(r.id, { status: 'to_check' }, 'Reçu : à valider.')}><Icon name="inbox" />Reçu</button>}
              {r.status === 'approved' && <button className="btn sm primary" onClick={() => update(r.id, { status: 'vault' }, 'Mis dans son Vault.')}><Icon name="send" />Mis dans son Vault</button>}
              {r.status === 'vault' && <Pill c="green">Dans le Vault</Pill>}
              {bad.length > 0 && r.status === 'redo' && <Pill c="amber">{bad.length} vidéo(s) à refaire</Pill>}
            </span>
          </div>);
      })}</div> : <Empty title="Rien ici">Les scripts envoyés depuis « Modèles de script » arrivent ici quand tu cliques « Reçu ».</Empty>}
      {rev && <PartRedo r={rev} onClose={() => setRev(null)} onSave={async (idx, note) => {
        const steps = stepsOf(rev);
        const txt = idx.length ? 'À refaire : ' + idx.map(i => (i + 1) + '. ' + steps[i]).join(' / ') + (note ? ' — ' + note : '') : note;
        await update(rev.id, { status: 'redo', review_note: txt, parts: { redo: idx } }, 'Renvoyé à refaire.'); setRev(null);
      }} />}
    </>
  );
}

function PartRedo({ r, onClose, onSave }) {
  const steps = stepsOf(r);
  const [sel, setSel] = useState(new Set());
  const [note, setNote] = useState('');
  return <Modal title={'Faire refaire : ' + r.title} onClose={onClose}>
    {steps.length ? <><p className="muted small">Coche seulement les vidéos ratées. Les autres sont gardées.</p>
      <ul className="checklist">{steps.map((t, i) => <li key={i}><label><input type="checkbox" checked={sel.has(i)} onChange={e => setSel(x => { const n = new Set(x); e.target.checked ? n.add(i) : n.delete(i); return n; })} /> {i + 1}. {t}</label></li>)}</ul></> : <p className="muted small">Ce script n'a pas d'étapes numérotées : écris ce qu'il faut refaire.</p>}
    <label htmlFor="pn">Note pour elle</label><textarea id="pn" rows="3" value={note} onChange={e => setNote(e.target.value)} placeholder="ex. Lumière trop sombre, refais face à la fenêtre" />
    <div className="modalfoot"><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" disabled={!sel.size && !note.trim()} onClick={() => onSave([...sel], note.trim())}>Renvoyer à refaire</button></div>
  </Modal>;
}

/* ---------- Modèles social media : le pack à demander pour chaque compte Instagram ---------- */
const SOCIAL_PACK = [
  ['Photo de profil', 'Visage bien éclairé, fond simple, sourire, cadrage épaules.'],
  ['3 photos pour les premiers posts', 'Trois tenues différentes, lumière du jour, format vertical.'],
  ['Stories à la une (5 stories)', 'Petits moments du quotidien : café, salle, tenue du jour, selfie miroir, sortie.'],
  ['Story « lien en bio »', 'Une story face caméra qui pointe vers le haut, pour le lien.'],
  ['Photo de couverture Reels', 'Une photo plein cadre qui donne envie de cliquer.']
];

function Social({ models, reqs, insert, update, say }) {
  const [accs, setAccs] = useState([]);
  const [mid, setMid] = useState(models[0]?.id);
  const [selA, setSelA] = useState(new Set());
  const [selI, setSelI] = useState(new Set(SOCIAL_PACK.map((_, i) => i)));
  const [due, setDue] = useState(addDays(today(), 3));
  const [redo, setRedo] = useState(null);
  useEffect(() => { rows(sb.from('va_accounts').select('*').eq('status', 'active').order('handle')).then(setAccs).catch(e => say('Erreur : ' + e.message)); }, [say]);
  const mine = accs.filter(a => a.model_id === mid);
  useEffect(() => { setSelA(new Set(mine.map(a => a.handle))); }, [mid, accs.length]); // eslint-disable-line
  const open = reqs.filter(r => r.kind === 'social' && r.model_id === mid && !['cancelled'].includes(r.status));
  async function send() {
    const handles = selA.size ? [...selA] : [null];
    const list = handles.flatMap(h => [...selI].map(i => ({ model_id: mid, kind: 'social', title: SOCIAL_PACK[i][0] + (h ? ' · @' + h : ''), instructions: SOCIAL_PACK[i][1], account_handle: h, due_date: due, status: 'todo', source: 'social' })));
    await insert(list, list.length + ' demande(s) social media envoyée(s).');
  }
  return (
    <div className="two">
      <section className="card">
        <div className="cardhead"><h2>Demander le pack social media</h2></div>
        <label htmlFor="sm2">Créatrice</label><ModelSelect id="sm2" models={models} value={mid} onChange={setMid} all={null} />
        <div className="eyebrowish">Pour quels comptes</div>
        {mine.length ? <ul className="checklist">{mine.map(a => <li key={a.id}><label><input type="checkbox" checked={selA.has(a.handle)} onChange={e => setSelA(x => { const n = new Set(x); e.target.checked ? n.add(a.handle) : n.delete(a.handle); return n; })} /> @{a.handle}</label></li>)}</ul> : <p className="muted small">Pas de compte VA pour elle : le pack sera demandé pour son compte principal.</p>}
        <div className="eyebrowish">Ce qu'on lui demande</div>
        <ul className="checklist">{SOCIAL_PACK.map(([t, d], i) => <li key={i}><label><input type="checkbox" checked={selI.has(i)} onChange={e => setSelI(x => { const n = new Set(x); e.target.checked ? n.add(i) : n.delete(i); return n; })} /> <b>{t}</b> <small className="muted">{d}</small></label></li>)}</ul>
        <label htmlFor="sd2">Pour le</label><input id="sd2" type="date" value={due} onChange={e => setDue(e.target.value)} />
        <div className="toolbar end"><button className="btn primary" disabled={!selI.size} onClick={send}><Icon name="send" />Envoyer dans sa to-do</button></div>
      </section>
      <section className="card">
        <div className="cardhead"><h2>Déjà demandé</h2><span className="muted">{open.length}</span></div>
        {open.length ? <ReqTable list={open} update={update} onRedo={setRedo} /> : <Empty title="Rien demandé pour elle" />}
      </section>
      {redo && <RedoModal req={redo} onClose={() => setRedo(null)} onSave={async note => { await update(redo.id, { status: 'redo', review_note: note }, 'Renvoyée à refaire.'); setRedo(null); }} />}
    </div>
  );
}
