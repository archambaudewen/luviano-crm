import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { sb, rows } from '../lib/sb.js';
import { Icon, Modal, Empty, useToast } from '../ui.jsx';

/* Éditeur brut de toutes les tables, comme « Modifier les données » dans le cockpit */
const TABLES = [
  ['models', 'Créatrices'], ['daily_stats', 'Chiffres'], ['content_requests', 'Contenu demandé'], ['custom_orders', 'Demandes custom'], ['requetes', 'Requêtes'],
  ['tasks', 'Tâches'], ['daily_plan', 'Ma journée'], ['team_members', 'Équipe'], ['model_assignments', 'Équipe par créatrice'], ['shifts', 'Shifts'], ['model_payouts', 'Factures créatrices'],
  ['payouts', 'Paies'], ['finance_entries', 'Écritures'], ['recurring_costs', 'Coûts fixes'], ['platform_accounts', 'Comptes plateforme'], ['va_accounts', 'Comptes VA'],
  ['paid_pages', 'Pages payantes'], ['tracking_links', 'Liens de suivi'], ['launch_steps', 'Étapes de lancement'], ['content_calendar', 'Calendrier'], ['reel_briefs', 'Briefs Reels'],
  ['trends', 'Tendances'], ['ref_accounts', 'Comptes suivis (Radar)'], ['script_templates', 'Modèles de script'], ['chat_sheets', 'Fiches chatting'], ['roadmap_items', 'Roadmap'],
  ['batches', 'Batches'], ['media_items', 'Library'], ['daily_posts', 'Daily Content'], ['recruits', 'Recrutement'], ['recruit_scripts', 'Scripts d\'approche'],
  ['coaching_leads', 'Prospects coaching'], ['coaching_setters', 'Setters'], ['talent_events', 'Historique des points'], ['leaks', 'Fuites'], ['security_checks', 'Sécurité des comptes'],
  ['watch_terms', 'Mots surveillés'], ['legal_docs', 'Juridique'], ['tax_deadlines', 'Fiscalité'], ['experiments', 'Tests'], ['knowledge', 'Règles et savoir'],
  ['sops', 'Procédures'], ['team_candidates', 'Candidats'], ['ai_agents', 'Agents IA'], ['agency_settings', 'Réglages']
];
const HIDE = ['embedding', 'thumb'];
const pkOf = t => (t === 'chat_sheets' ? 'model_id' : t === 'agency_settings' ? 'key' : t === 'ai_agents' ? 'slug' : 'id');

export default function Donnees({ allModels = [] }) {
  const [t, setT] = useState('models');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [toast, say] = useToast();
  const pk = pkOf(t);
  const load = useCallback(async () => {
    setData(null); setErr('');
    try { setData(await rows(sb.from(t).select('*').limit(500))); } catch (e) { setErr(e.message); setData([]); }
  }, [t]);
  useEffect(() => { load(); }, [load]);
  const cols = useMemo(() => { const s = new Set(); for (const r of data || []) Object.keys(r).forEach(k => !HIDE.includes(k) && s.add(k)); return [...s]; }, [data]);
  const show = cols.filter(c => !['created_at', 'updated_at'].includes(c)).slice(0, 6);
  const name = id => allModels.find(m => m.id === id)?.stage_name;
  const cell = (c, v) => v == null ? '—' : c === 'model_id' && name(v) ? name(v) : typeof v === 'object' ? JSON.stringify(v).slice(0, 60) : String(v).slice(0, 80);
  const list = (data || []).filter(r => !q.trim() || JSON.stringify(r).toLowerCase().includes(q.toLowerCase()));

  async function save() {
    const orig = (data || []).find(r => r[pk] === edit.__pk) || {};
    const body = {};
    try {
      for (const c of cols) {
        if (c === pk && edit.__pk) continue;
        let v = edit[c];
        const o = orig[c];
        if (typeof o === 'object' && o !== null || (typeof v === 'string' && /^[[{]/.test(v.trim()) && typeof o !== 'string')) { if (typeof v === 'string') v = v.trim() ? JSON.parse(v) : null; }
        else if (typeof o === 'number' && v !== '' && v != null) v = Number(v);
        else if (typeof o === 'boolean') v = v === true || v === 'true';
        if (v === '') v = null;
        if (!edit.__pk || JSON.stringify(v) !== JSON.stringify(o)) body[c] = v;
      }
    } catch { say('Un champ JSON n\'est pas valide.'); return; }
    if (!edit.__pk) { for (const k of Object.keys(body)) if (body[k] == null) delete body[k]; }
    if (!Object.keys(body).length) { setEdit(null); return; }
    const { error } = edit.__pk ? await sb.from(t).update(body).eq(pk, edit.__pk) : await sb.from(t).insert(body);
    if (error) say('Erreur : ' + error.message); else { say('Enregistré.'); setEdit(null); load(); }
  }
  async function remove() {
    if (!confirm('Supprimer cette ligne pour de bon ? On ne peut pas revenir en arrière.')) return;
    const { error } = await sb.from(t).delete().eq(pk, edit.__pk);
    if (error) say('Erreur : ' + error.message); else { say('Supprimé.'); setEdit(null); load(); }
  }
  return (
    <div className="stack">
      <p className="muted">Tout ce que contient le CRM, table par table. Clique une ligne pour la modifier. Les suppressions sont définitives.</p>
      <div className="toolbar wrap">
        <select value={t} onChange={e => setT(e.target.value)} aria-label="Table">{TABLES.map(([k, l]) => <option key={k} value={k}>{l} ({k})</option>)}</select>
        <input className="grow" placeholder="Rechercher…" value={q} onChange={e => setQ(e.target.value)} aria-label="Rechercher" />
        <button className="btn primary" disabled={!cols.length} onClick={() => setEdit(Object.fromEntries(cols.map(c => [c, ''])))}><Icon name="plus" />Ajouter une ligne</button>
        <span className="muted">{list.length} ligne(s)</span>
      </div>
      {err && <div className="alert">{err}</div>}
      {!data ? <div className="skeleton">Chargement…</div> : list.length ? (
        <div className="rawtable"><table>
          <thead><tr>{show.map(c => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{list.map((r, i) => <tr key={r[pk] ?? i} tabIndex={0} onClick={() => setEdit({ ...Object.fromEntries(cols.map(c => [c, typeof r[c] === 'object' && r[c] !== null ? JSON.stringify(r[c], null, 2) : r[c] ?? ''])), __pk: r[pk] })} onKeyDown={e => e.key === 'Enter' && e.currentTarget.click()}>{show.map(c => <td key={c}>{cell(c, r[c])}</td>)}</tr>)}</tbody>
        </table></div>
      ) : <Empty title="Table vide" />}
      {edit && <Modal title={edit.__pk ? 'Modifier la ligne' : 'Nouvelle ligne'} onClose={() => setEdit(null)} wide>
        <div className="form2">{cols.map(c => (
          <div key={c} className={String(edit[c] ?? '').length > 60 ? 'span2' : ''}>
            <label htmlFor={'d_' + c}>{c}{c === 'model_id' && name(edit[c]) ? ' · ' + name(edit[c]) : ''}</label>
            {String(edit[c] ?? '').length > 60 || /^[[{]/.test(String(edit[c] ?? '')) ? <textarea id={'d_' + c} rows={Math.min(10, String(edit[c]).split('\n').length + 1)} value={edit[c] ?? ''} disabled={c === pk && !!edit.__pk} onChange={e => setEdit({ ...edit, [c]: e.target.value })} />
              : <input id={'d_' + c} value={edit[c] ?? ''} disabled={(c === pk && !!edit.__pk) || ['created_at', 'updated_at'].includes(c)} onChange={e => setEdit({ ...edit, [c]: e.target.value })} />}
          </div>))}</div>
        <div className="modalfoot">{edit.__pk && <button className="btn ghost danger" onClick={remove}><Icon name="trash" />Supprimer</button>}<span className="grow" /><button className="btn ghost" onClick={() => setEdit(null)}>Annuler</button><button className="btn primary" onClick={save}>Enregistrer</button></div>
      </Modal>}
      {toast}
    </div>
  );
}
