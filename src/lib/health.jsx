import React, { useEffect, useState } from 'react';
import { sb, today, addDays } from './sb.js';
import { Icon } from '../ui.jsx';

/*
  Santé du CRM : tout ce qui manque pour que les chiffres, les agents et les pages soient justes.
  Chaque point mène à la page où le compléter.
*/
export function Health({ models }) {
  const [items, setItems] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    (async () => {
      const soft = q => q.then(r => r.data || [], () => []);
      const cnt = (t, f) => { let q = sb.from(t).select('*', { count: 'exact', head: true }); if (f) q = f(q); return q.then(r => r.count || 0, () => 0); };
      const y = addDays(today(), -1);
      const [stats, sheets, va, refs, team, users, tpl, fans, shifts, tok, links] = await Promise.all([
        soft(sb.from('daily_stats').select('model_id,stat_date').gte('stat_date', addDays(today(), -7))),
        soft(sb.from('chat_sheets').select('model_id')),
        soft(sb.from('va_accounts').select('model_id').eq('status', 'active')),
        soft(sb.from('ref_accounts').select('model_id')),
        soft(sb.from('team_members').select('display_name,role,status').neq('role', 'owner')),
        cnt('app_users'), cnt('script_templates'), cnt('fans'),
        cnt('shifts', q => q.gte('starts_at', addDays(today(), -7))),
        sb.rpc('radar_has_token').then(r => !!r.data, () => false),
        cnt('tracking_links')
      ]);
      const act = models.filter(m => m.status !== 'ended');
      const full = act.filter(m => m.management_type !== 'chatting_only');
      const miss = (l, fn) => l.filter(fn).map(m => m.stage_name);
      const placeholder = team.filter(t => /^(VA|Chatter) \d+$/i.test(t.display_name || '')).map(t => t.display_name);
      setItems([
        { ok: stats.some(s => s.stat_date === y), t: 'Chiffres d\'hier saisis', d: stats.length ? 'Dernière saisie le ' + stats.map(s => s.stat_date).sort().pop() : 'Aucune saisie cette semaine', href: '#saisie' },
        { ok: !miss(act, m => !m.monthly_target).length, t: 'Objectif mensuel de chaque créatrice', d: miss(act, m => !m.monthly_target).join(', '), href: '#creatrices' },
        { ok: !miss(act, m => m.revenue_share_pct == null).length, t: 'Part de l\'agence de chaque créatrice', d: miss(act, m => m.revenue_share_pct == null).join(', '), href: '#creatrices' },
        { ok: !miss(act, m => !m.niche || !m.timezone).length, t: 'Niche et fuseau horaire', d: miss(act, m => !m.niche || !m.timezone).join(', '), href: '#creatrices' },
        { ok: !miss(act, m => !sheets.some(s => s.model_id === m.id)).length, t: 'Fiche chatting de chaque créatrice', d: miss(act, m => !sheets.some(s => s.model_id === m.id)).join(', '), href: '#fiches' },
        { ok: !miss(full, m => !va.some(v => v.model_id === m.id)).length, t: 'Comptes gérés par les VA', d: miss(full, m => !va.some(v => v.model_id === m.id)).join(', '), href: '#creatrices' },
        { ok: !!tok, t: 'Clé Apify du Radar', d: tok ? '' : 'Le Radar ne peut pas lire Instagram et TikTok', href: '#radar' },
        { ok: !miss(full, m => !refs.some(r => r.model_id === m.id)).length, t: 'Comptes de référence dans le Radar', d: miss(full, m => !refs.some(r => r.model_id === m.id)).join(', '), href: '#trends/comptes' },
        { ok: !placeholder.length, t: 'Vrais noms de l\'équipe', d: placeholder.join(', '), href: '#equipe' },
        { ok: shifts > 0, t: 'Shifts des chatteurs enregistrés', d: shifts ? '' : 'Aucun shift cette semaine : pas de classement des chatteurs', href: '#equipe/shifts' },
        { ok: fans > 0, t: 'Gros acheteurs suivis dans Fans', d: fans ? '' : 'Aucun fan suivi', href: '#fans' },
        { ok: links > 0, t: 'Liens de suivi OnlyFans', d: links ? '' : 'Impossible de savoir quelle source rapporte', href: '#trafic' },
        { ok: tpl > 0, t: 'Modèles de script de tournage', d: tpl ? '' : 'Aucun modèle', href: '#contenu/modeles' },
        { ok: users > 1, t: 'Accès de l\'équipe au CRM', d: users > 1 ? '' : 'Seul ton compte a accès', href: '#acces' }
      ]);
    })();
  }, [models]);
  if (!items) return null;
  const done = items.filter(i => i.ok).length, score = Math.round(done / items.length * 100);
  const todo = items.filter(i => !i.ok);
  return (
    <section className="card health">
      <div className="cardhead">
        <div className="hscore"><span className="ring" style={{ '--p': score }}><b>{score} %</b></span><div><h2>Configuration du CRM</h2><small className="muted">{todo.length ? todo.length + ' point(s) à compléter pour des chiffres et des agents justes' : 'Tout est en place.'}</small></div></div>
        {todo.length > 0 && <button className="btn sm ghost" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? 'Masquer' : 'Voir ce qui manque'}</button>}
      </div>
      {open && <ul className="hlist">{items.map(i => (
        <li key={i.t} className={i.ok ? 'ok' : ''}>
          <span className="hic">{i.ok ? <Icon name="check" size={14} /> : '!'}</span>
          <span className="grow"><b>{i.t}</b>{!i.ok && i.d && <small className="muted">{i.d}</small>}</span>
          {!i.ok && <a className="btn sm" href={i.href}>Compléter</a>}
        </li>))}</ul>}
    </section>
  );
}
