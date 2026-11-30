import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { sb, rows, fmtMoney, fmtNum, safeUrl } from './lib/sb.js';
import { Icon, Modal, ModelChips, Pill, Empty, useToast } from './ui.jsx';
import { downloadCSV } from './lib/chart.jsx';

/*
  Liste générique d'une table : recherche, filtre par créatrice, onglets de statut,
  fiche d'édition, ajout et suppression. Chaque module la configure avec ses colonnes.
  Types de colonne : text, textarea, num, money, date, datetime, select, bool, model, member, url, list, json
*/

export function fmtCell(c, v, ctx) {
  if (v == null || v === '') return <span className="muted">—</span>;
  switch (c.type) {
    case 'money': return fmtMoney(v);
    case 'num': return fmtNum(v);
    case 'date': return new Date(String(v).slice(0, 10) + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' });
    case 'datetime': return new Date(v).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    case 'bool': return v ? <Pill c="green">Oui</Pill> : <Pill>Non</Pill>;
    case 'select': { const o = (c.opts || []).find(x => x[0] === v); return <Pill c={o?.[2] || 'dark'}>{o ? o[1] : String(v)}</Pill>; }
    case 'model': return ctx.models.find(m => m.id === v)?.stage_name || '—';
    case 'member': return ctx.team.find(m => m.id === v)?.display_name || '—';
    case 'url': { const u = safeUrl(v); return u ? <a href={u} target="_blank" rel="noopener" onClick={e => e.stopPropagation()}>Ouvrir</a> : String(v); }
    case 'list': return Array.isArray(v) ? v.join(', ') : String(v);
    case 'json': return <span className="muted">données</span>;
    default: return <span className={c.clip ? 'clip' : ''}>{String(v)}</span>;
  }
}

function Field({ c, value, onChange, ctx }) {
  const id = 'f_' + c.k;
  const common = { id, value: value ?? '', onChange: e => onChange(e.target.value) };
  let input;
  switch (c.type) {
    case 'textarea': input = <textarea rows={c.rows || 4} {...common} />; break;
    case 'num': case 'money': input = <input type="number" step="any" {...common} />; break;
    case 'date': input = <input type="date" {...common} value={value ? String(value).slice(0, 10) : ''} />; break;
    case 'datetime': input = <input type="datetime-local" {...common} value={value ? new Date(new Date(value).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : ''} onChange={e => onChange(e.target.value ? new Date(e.target.value).toISOString() : '')} />; break;
    case 'bool': input = <select id={id} value={value ? '1' : '0'} onChange={e => onChange(e.target.value === '1')}><option value="0">Non</option><option value="1">Oui</option></select>; break;
    case 'select': input = <select {...common}>{!c.required && <option value="">—</option>}{(c.opts || []).map(o => <option key={o[0]} value={o[0]}>{o[1]}</option>)}</select>; break;
    case 'model': input = <select {...common}><option value="">—</option>{ctx.models.map(m => <option key={m.id} value={m.id}>{m.stage_name}</option>)}</select>; break;
    case 'member': input = <select {...common}><option value="">—</option>{ctx.team.map(m => <option key={m.id} value={m.id}>{m.display_name}</option>)}</select>; break;
    case 'list': input = <input {...common} value={Array.isArray(value) ? value.join(', ') : (value ?? '')} onChange={e => onChange(e.target.value)} placeholder="séparés par des virgules" />; break;
    case 'json': input = <textarea rows="5" id={id} value={typeof value === 'string' ? value : JSON.stringify(value ?? {}, null, 2)} onChange={e => onChange(e.target.value)} />; break;
    default: input = <input {...common} />;
  }
  return <div className={c.type === 'textarea' || c.type === 'json' || c.wide ? 'span2' : ''}><label htmlFor={id}>{c.l}</label>{input}{c.help && <small className="muted">{c.help}</small>}</div>;
}

function clean(cols, f) {
  const out = {};
  for (const c of cols) {
    if (c.readonly || c.virtual || !(c.k in f)) continue;
    let v = f[c.k];
    if (v === '' || v === undefined) v = null;
    else if (c.type === 'num' || c.type === 'money') v = v === null ? null : Number(v);
    else if (c.type === 'list' && typeof v === 'string') v = v.split(',').map(s => s.trim()).filter(Boolean);
    else if (c.type === 'json' && typeof v === 'string') { try { v = JSON.parse(v); } catch { throw new Error('« ' + c.l + ' » n\'est pas un JSON valide'); } }
    out[c.k] = v;
  }
  return out;
}

export function useRefs() {
  const [team, setTeam] = useState([]);
  useEffect(() => { rows(sb.from('team_members').select('id,display_name,role,status').order('display_name')).then(setTeam).catch(() => {}); }, []);
  return team;
}

export default function Collection({ cfg, models, extraActions, onChange, header, filterFn, reloadKey }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [mid, setMid] = useState(null);
  const [tab, setTab] = useState(cfg.tabs ? cfg.tabs[0][0] : null);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [toast, say] = useToast();
  const team = useRefs();
  const ctx = { models, team };
  const pk = cfg.pk || 'id';

  const hasModel = cfg.cols.some(c => c.k === 'model_id');
  const load = useCallback(async () => {
    try {
      let qy = sb.from(cfg.table).select(cfg.select || '*');
      for (const [k, dir] of (cfg.order || [[pk, 'desc']])) qy = qy.order(k, { ascending: dir === 'asc', nullsFirst: false });
      if (cfg.where) qy = cfg.where(qy);
      setData(await rows(qy.limit(cfg.limit || 1000))); setErr('');
    } catch (e) { setErr(e.message); }
  }, [cfg, pk]);
  useEffect(() => { load(); }, [load, reloadKey]);

  const list = useMemo(() => {
    let l = data || [];
    if (mid) l = l.filter(r => r.model_id === mid);
    else if (hasModel && models.length === 1) l = l.filter(r => !r.model_id || r.model_id === models[0].id);
    if (tab && cfg.tabs) { const t = cfg.tabs.find(x => x[0] === tab); if (t && t[2]) l = l.filter(t[2]); }
    if (filterFn) l = l.filter(filterFn);
    if (q.trim()) { const s = q.toLowerCase(); l = l.filter(r => cfg.cols.some(c => { const v = c.type === 'model' ? models.find(m => m.id === r[c.k])?.stage_name : c.type === 'member' ? team.find(m => m.id === r[c.k])?.display_name : r[c.k]; return v != null && String(Array.isArray(v) ? v.join(' ') : v).toLowerCase().includes(s); })); }
    return l;
  }, [data, mid, tab, q, cfg, models, team, filterFn]);

  async function save() {
    try {
      const body = clean(cfg.cols, edit);
      if (cfg.beforeSave) cfg.beforeSave(body, edit);
      const { error } = edit[pk] ? await sb.from(cfg.table).update(body).eq(pk, edit[pk]) : await sb.from(cfg.table).insert(body);
      if (error) throw new Error(error.message);
      say('Enregistré.'); setEdit(null); await load(); onChange && onChange();
    } catch (e) { say('Erreur : ' + e.message); }
  }
  async function remove(r) {
    const { error } = await sb.from(cfg.table).delete().eq(pk, r[pk]);
    if (error) say('Erreur : ' + error.message); else { say('Supprimé.'); setDel(null); setEdit(null); await load(); onChange && onChange(); }
  }
  async function patch(r, body, msg) {
    const { error } = await sb.from(cfg.table).update(body).eq(pk, r[pk]);
    if (error) say('Erreur : ' + error.message); else { if (msg) say(msg); await load(); onChange && onChange(); }
  }

  const shown = cfg.cols.filter(c => c.list);
  const tabCounts = cfg.tabs ? Object.fromEntries(cfg.tabs.map(t => [t[0], (data || []).filter(r => (!mid || r.model_id === mid) && (!t[2] || t[2](r))).length])) : {};
  const total = list.reduce((a, r) => a + (cfg.sum ? Number(r[cfg.sum] || 0) : 0), 0);

  return (
    <section className="coll">
      {header}
      <div className="toolbar wrap">
        {cfg.canAdd !== false && <button className="btn primary" onClick={() => setEdit({ ...(cfg.defaults ? cfg.defaults() : {}), ...(mid && hasModel ? { model_id: mid } : {}) })}><Icon name="plus" />{cfg.addLabel || 'Ajouter'}</button>}
        <input className="grow" placeholder="Rechercher…" value={q} onChange={e => setQ(e.target.value)} aria-label="Rechercher" />
        {cfg.sum && <span className="muted">Total : <b>{fmtMoney(total)}</b></span>}
        <span className="muted">{list.length} ligne(s)</span>
        {list.length > 0 && <button className="btn sm ghost" title="Télécharger cette liste pour Excel ou Google Sheets" onClick={() => downloadCSV(cfg.table, list.map(r => Object.fromEntries(cfg.cols.filter(c => !c.virtual).map(c => [c.l, c.type === 'model' ? models.find(m => m.id === r[c.k])?.stage_name : c.type === 'member' ? team.find(m => m.id === r[c.k])?.display_name : c.type === 'select' ? ((c.opts || []).find(o => o[0] === r[c.k]) || [, r[c.k]])[1] : r[c.k]]))))}><Icon name="download" size={14} />CSV</button>}
      </div>
      {cfg.tabs && <div className="seg wrapseg">{cfg.tabs.map(t => <button key={t[0]} className={tab === t[0] ? 'on' : ''} onClick={() => setTab(t[0])}>{t[1]} <i>{tabCounts[t[0]]}</i></button>)}</div>}
      {hasModel && models.length > 1 && <ModelChips models={models} value={mid} onChange={setMid} />}
      {err && <div className="alert">{/does not exist|schema cache|relation/i.test(err) ? 'Cette section attend une mise à jour de la base de données. Elle s\'active dès qu\'elle est appliquée.' : err}</div>}
      {!data ? <div className="skeleton">Chargement…</div> : list.length ? (
        <div className="table coll-table" style={{ '--cols': shown.map(c => c.w || '1fr').join(' ') + (extraActions ? ' ' + (cfg.actionsW || '230px') : '') }}>
          <div className="tr th">{shown.map(c => <span key={c.k} className={['money', 'num'].includes(c.type) ? 'num' : ''}>{c.l}</span>)}{extraActions && <span />}</div>
          {list.map(r => (
            <div className="tr click" key={r[pk]} onClick={() => setEdit({ ...r })} role="button" tabIndex={0} onKeyDown={e => e.key === 'Enter' && setEdit({ ...r })}>
              {shown.map(c => <span key={c.k} data-l={c.l} className={['money', 'num'].includes(c.type) ? 'num' : ''}>{c.render ? c.render(r, ctx) : fmtCell(c, r[c.k], ctx)}</span>)}
              {extraActions && <span className="acts" onClick={e => e.stopPropagation()}>{extraActions(r, patch, say)}</span>}
            </div>
          ))}
        </div>
      ) : <Empty title={cfg.empty || 'Rien pour l\'instant'} />}
      {edit && (
        <Modal title={edit[pk] ? (cfg.editTitle ? cfg.editTitle(edit) : 'Modifier') : (cfg.addLabel || 'Ajouter')} onClose={() => setEdit(null)} wide>
          {cfg.detail && edit[pk] ? cfg.detail(edit, ctx) : null}
          <div className="form2">{cfg.cols.filter(c => !c.readonly && !c.virtual && !c.hidden).map(c => <Field key={c.k} c={c} value={edit[c.k]} ctx={ctx} onChange={v => setEdit(x => ({ ...x, [c.k]: v }))} />)}</div>
          <div className="modalfoot">{edit[pk] && cfg.canDelete !== false && <button className="btn ghost danger" onClick={() => setDel(edit)}><Icon name="trash" />Supprimer</button>}<span className="grow" /><button className="btn ghost" onClick={() => setEdit(null)}>Annuler</button><button className="btn primary" onClick={save}>Enregistrer</button></div>
        </Modal>
      )}
      {del && <Modal title="Supprimer définitivement ?" onClose={() => setDel(null)}><p>Cette ligne sera effacée de la base. On ne peut pas revenir en arrière.</p><div className="modalfoot"><button className="btn ghost" onClick={() => setDel(null)}>Annuler</button><button className="btn primary" onClick={() => remove(del)}>Supprimer</button></div></Modal>}
      {toast}
    </section>
  );
}

export function SubPage({ title, intro, tabs, value, onTab, children, actions }) {
  return (
    <div className="stack">
      <div className="pagehead"><div><h1>{title}</h1>{intro && <p className="muted">{intro}</p>}</div>{actions}</div>
      {tabs && <div className="tabs" role="tablist">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onTab(k)}>{l}</button>)}</div>}
      {children}
    </div>
  );
}

/*
  Fiche d'édition réutilisable pour n'importe quelle ligne : ajouter, modifier, supprimer.
  table, cols (même format que Collection), row (ligne existante ou valeurs par défaut), pk (clé, « id » par défaut)
*/
export function RecordEditor({ table, cols, row, models = [], pk = 'id', title, onClose, onSaved, canDelete = true, deleteLabel, onDeleteAsk, beforeSave }) {
  const team = useRefs();
  const [edit, setEdit] = useState({ ...row });
  const [ask, setAsk] = useState(false);
  const [err, setErr] = useState('');
  const ctx = { models, team };
  const isNew = !row[pk];
  async function save() {
    try {
      const body = clean(cols, edit);
      if (beforeSave) beforeSave(body, edit);
      for (const c of cols) if (c.required && (body[c.k] == null || body[c.k] === '')) throw new Error('« ' + c.l + ' » est obligatoire');
      const { error } = isNew ? await sb.from(table).insert(body) : await sb.from(table).update(body).eq(pk, row[pk]);
      if (error) throw new Error(error.message);
      onSaved && onSaved(isNew ? 'Ajouté.' : 'Enregistré.'); onClose();
    } catch (e) { setErr(e.message); }
  }
  async function remove() {
    const { error } = await sb.from(table).delete().eq(pk, row[pk]);
    if (error) { setErr(error.message); setAsk(false); return; }
    onSaved && onSaved('Supprimé.'); onClose();
  }
  return (
    <Modal title={title || (isNew ? 'Ajouter' : 'Modifier')} onClose={onClose} wide>
      <div className="form2">{cols.filter(c => !c.readonly && !c.virtual && !c.hidden).map(c => <Field key={c.k} c={c} value={edit[c.k]} ctx={ctx} onChange={v => setEdit(x => ({ ...x, [c.k]: v }))} />)}</div>
      {err && <div className="alert">{err}</div>}
      {ask ? <div className="alert">
        <p>{onDeleteAsk || 'Cette ligne sera effacée de la base. On ne peut pas revenir en arrière.'}</p>
        <div className="toolbar"><button className="btn ghost" onClick={() => setAsk(false)}>Annuler</button><button className="btn danger" onClick={remove}><Icon name="trash" />Oui, supprimer</button></div>
      </div> : <div className="modalfoot">{!isNew && canDelete && <button className="btn ghost danger" onClick={() => setAsk(true)}><Icon name="trash" />{deleteLabel || 'Supprimer'}</button>}<span className="grow" /><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" onClick={save}>Enregistrer</button></div>}
    </Modal>
  );
}
