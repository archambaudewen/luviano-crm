import React, { useEffect, useState } from 'react';
import Collection, { SubPage } from '../Collection.jsx';
import Donnees from './Donnees.jsx';
import { sb, rows, fmtMoney, today, safeUrl } from '../lib/sb.js';
import { Icon, Pill, Empty, useToast } from '../ui.jsx';

const go = (page, k) => (location.hash = page + '/' + k);
const pick = (tabs, sub) => (tabs.some(t => t[0] === sub) ? sub : tabs[0][0]);
const S = (...o) => o; // [valeur, libellé, couleur]

/* ================= TÂCHES ================= */
const POLES = [S('direction', 'Direction'), S('chatting', 'Chatting'), S('contenu', 'Contenu'), S('trafic', 'Trafic'), S('recrutement', 'Recrutement'), S('talent', 'Créatrices'), S('equipe', 'Équipe'), S('finance', 'Finance'), S('protection', 'Protection'), S('intelligence', 'Analyse')];
const TASKS = {
  table: 'tasks', order: [['priority', 'asc'], ['due_date', 'asc']], addLabel: 'Nouvelle tâche',
  defaults: () => ({ status: 'todo', priority: 2, pole: 'direction', created_by: 'Archi' }),
  tabs: [['open', 'En cours', r => ['todo', 'doing'].includes(r.status)], ['done', 'Faites', r => r.status === 'done'], ['all', 'Toutes']],
  cols: [
    { k: 'title', l: 'Tâche', list: true, w: '2.4fr', wide: true },
    { k: 'pole', l: 'Pôle', type: 'select', opts: POLES, list: true },
    { k: 'model_id', l: 'Créatrice', type: 'model', list: true },
    { k: 'priority', l: 'Priorité', type: 'select', opts: [S(1, 'Haute', 'red'), S(2, 'Normale'), S(3, 'Basse')].map(o => [o[0], o[1], o[2]]), list: true, render: r => <Pill c={r.priority === 1 ? 'red' : 'dark'}>{['', 'Haute', 'Normale', 'Basse'][r.priority] || '—'}</Pill> },
    { k: 'due_date', l: 'Pour le', type: 'date', list: true },
    { k: 'status', l: 'Statut', type: 'select', opts: [S('todo', 'À faire'), S('doing', 'En cours', 'blue'), S('done', 'Fait', 'green'), S('cancelled', 'Annulé')], list: true, required: true },
    { k: 'assigned_to', l: 'Assignée à', type: 'member' },
    { k: 'description', l: 'Détails', type: 'textarea' }
  ],
  beforeSave: b => { if (b.priority != null) b.priority = Number(b.priority); if (b.status === 'done') b.done_at = new Date().toISOString(); }
};
const APPROVALS = {
  table: 'approvals', order: [['created_at', 'desc']], canAdd: false,
  tabs: [['pending', 'À décider', r => r.status === 'pending'], ['all', 'Historique']],
  cols: [
    { k: 'summary', l: 'Demande', list: true, w: '3fr', type: 'textarea' },
    { k: 'requested_by', l: 'Par', list: true },
    { k: 'kind', l: 'Type', list: true },
    { k: 'created_at', l: 'Le', type: 'datetime', list: true, readonly: true },
    { k: 'status', l: 'Statut', type: 'select', opts: [S('pending', 'À décider', 'amber'), S('approved', 'Accepté', 'green'), S('rejected', 'Refusé', 'red'), S('expired', 'Expiré')], list: true, required: true }
  ]
};
export function Taches({ models, sub }) {
  const tabs = [['taches', 'Tâches'], ['validations', 'Validations']]; const t = pick(tabs, sub);
  return <SubPage title="Tâches et validations" intro="Les tâches de l'agence par pôle, et ce que les agents te demandent de valider." tabs={tabs} value={t} onTab={k => go('taches', k)}>
    {t === 'taches' ? <Collection cfg={TASKS} models={models} extraActions={(r, patch, say) => ['todo', 'doing'].includes(r.status) && <><button className="btn sm primary" onClick={async () => { const { error } = await sb.from('daily_plan').insert({ day: today(), title: r.title, category: 'agence', priority: r.priority === 1 ? 1 : 2, source: 'archi', task_id: r.id, note: r.description || null, sort: 40, in_day: true }); say(error ? 'Erreur : ' + error.message : 'Ajoutée à ta journée.'); }}><Icon name="plus" />Ma journée</button><button className="btn sm ok" onClick={() => patch(r, { status: 'done', done_at: new Date().toISOString() }, 'Tâche faite.')}><Icon name="check" />Fait</button></>} />
      : <Collection cfg={APPROVALS} models={models} extraActions={(r, patch) => r.status === 'pending' && <><button className="btn sm ok" onClick={() => patch(r, { status: 'approved', decided_at: new Date().toISOString() }, 'Accepté.')}>Accepter</button><button className="btn sm ghost" onClick={() => patch(r, { status: 'rejected', decided_at: new Date().toISOString() }, 'Refusé.')}>Refuser</button></>} />}
  </SubPage>;
}

/* ================= SAISIE DES CHIFFRES ================= */
const PLATFORMS = [S('onlyfans', 'OnlyFans'), S('mym', 'MYM'), S('fansly', 'Fansly'), S('fanvue', 'Fanvue'), S('other', 'Autre')];
const STATS = {
  table: 'daily_stats', order: [['stat_date', 'desc']], addLabel: 'Saisir des chiffres', sum: 'gross_revenue', limit: 500,
  defaults: () => ({ stat_date: new Date(Date.now() - 864e5).toISOString().slice(0, 10), platform: 'onlyfans', source: 'manual' }),
  cols: [
    { k: 'stat_date', l: 'Jour', type: 'date', list: true },
    { k: 'model_id', l: 'Créatrice', type: 'model', list: true },
    { k: 'platform', l: 'Plateforme', type: 'select', opts: PLATFORMS, list: true, required: true },
    { k: 'gross_revenue', l: 'Brut', type: 'money', list: true },
    { k: 'net_revenue', l: 'Net', type: 'money', list: true },
    { k: 'new_subs', l: 'Nouveaux abonnés', type: 'num', list: true },
    { k: 'subs_revenue', l: 'Abonnements', type: 'money' }, { k: 'ppv_revenue', l: 'PPV', type: 'money' }, { k: 'tips_revenue', l: 'Tips', type: 'money' },
    { k: 'renewals', l: 'Renouvellements', type: 'num' }, { k: 'expired_subs', l: 'Abonnements expirés', type: 'num' }, { k: 'active_fans', l: 'Fans actifs', type: 'num' },
    { k: 'source', l: 'Source', type: 'select', opts: [S('manual', 'Saisie'), S('infloww_import', 'Import Infloww'), S('myfeed_import', 'Import MyFeed'), S('platform_export', 'Export plateforme')] },
    { k: 'notes', l: 'Notes', type: 'textarea' }
  ]
};
export function Saisie({ models }) {
  return <SubPage title="Chiffres des créatrices" intro="Saisis les chiffres d'hier (Infloww, MyFeed) : ils alimentent le Dashboard, les objectifs et les finances."><Collection cfg={STATS} models={models} /></SubPage>;
}

/* ================= RECRUTEMENT ================= */
const STAGES = [S('identified', 'Repérée'), S('contacted', 'Contactée', 'blue'), S('replied', 'A répondu', 'gold'), S('call', 'Appel', 'amber'), S('offer', 'Offre', 'amber'), S('signed', 'Signée', 'green'), S('lost', 'Perdue', 'red')];
function leaMsg(r) { const m = r.lea_msg; if (!m) return null; if (typeof m === 'string') return m; return m.message || m.msg || m.first || m.text || null; }
const RECRUITS = {
  table: 'recruits', order: [['created_at', 'desc']], addLabel: 'Ajouter une créatrice', where: q => q.is('removed_at', null),
  defaults: () => ({ stage: 'identified', platform: 'instagram', market: 'US' }),
  tabs: [['todo', 'À contacter', r => r.stage === 'identified'], ['pipe', 'En discussion', r => ['contacted', 'replied', 'call', 'offer'].includes(r.stage)], ['signed', 'Signées', r => r.stage === 'signed'], ['lost', 'Perdues', r => r.stage === 'lost'], ['all', 'Toutes']],
  cols: [
    { k: 'handle', l: 'Créatrice', list: true, w: '1.6fr', render: r => { const h = String(r.instagram || r.handle || '').replace(/^@/, ''); return <span><a className="iglink" href={'https://www.instagram.com/' + encodeURIComponent(h) + '/'} target="_blank" rel="noopener" title="Ouvrir son Instagram" onClick={e => e.stopPropagation()}><b>@{r.handle}</b> <Icon name="external" /></a>{r.followers ? <small className="muted"> · {Intl.NumberFormat('fr-FR', { notation: 'compact' }).format(r.followers)} abonnés</small> : null}{r.niche && <small className="clip">{r.niche}</small>}</span>; } },
    { k: 'platform', l: 'Plateforme' }, { k: 'instagram', l: 'Instagram' },
    { k: 'market', l: 'Marché', type: 'select', opts: [S('US', 'US'), S('FR', 'France'), S('other', 'Autre')], list: true },
    { k: 'stage', l: 'Étape', type: 'select', opts: STAGES, list: true, required: true },
    { k: 'agency_status', l: 'Agence', type: 'select', opts: [S('no_agency', 'Sans agence', 'green'), S('unknown', 'Inconnu'), S('has_agency', 'A une agence', 'red')], list: true },
    { k: 'score', l: 'Score', type: 'num', list: true },
    { k: 'followers', l: 'Abonnés', type: 'num' }, { k: 'niche', l: 'Niche' }, { k: 'language', l: 'Langue' },
    { k: 'next_action', l: 'Prochaine action' }, { k: 'next_action_date', l: 'Pour le', type: 'date' },
    { k: 'paid_platform_url', l: 'Lien de sa page payante', type: 'url' }, { k: 'source_url', l: 'Source', type: 'url' }, { k: 'contact_email', l: 'Email' },
    { k: 'notes', l: 'Notes', type: 'textarea' }
  ],
  detail: r => leaMsg(r) ? <div className="callout"><b>Message préparé par Léa</b><p className="pre">{leaMsg(r)}</p></div> : null
};
const RSCRIPTS = {
  table: 'recruit_scripts', order: [['market', 'asc']], addLabel: 'Nouveau script',
  defaults: () => ({ status: 'active', market: 'US', language: 'en' }),
  cols: [
    { k: 'name', l: 'Nom', list: true, w: '1.6fr' }, { k: 'market', l: 'Marché', list: true }, { k: 'language', l: 'Langue', list: true }, { k: 'angle', l: 'Angle', list: true },
    { k: 'status', l: 'Statut', list: true }, { k: 'body', l: 'Premier message', type: 'textarea' }, { k: 'followup_1', l: 'Relance 1', type: 'textarea' }, { k: 'followup_2', l: 'Relance 2', type: 'textarea' }
  ]
};
export function Recrutement({ models, sub }) {
  const tabs = [['pipeline', 'Créatrices'], ['scripts', 'Scripts d\'approche']]; const t = pick(tabs, sub);
  return <SubPage title="Recrutement" intro="Les créatrices trouvées par Léa et ton pipeline de signature. Toi seul envoies les messages." tabs={tabs} value={t} onTab={k => go('recrutement', k)}>
    {t === 'pipeline' ? <Collection cfg={RECRUITS} models={models} extraActions={(r, patch, say) => <>
      {leaMsg(r) && <button className="btn sm ghost" onClick={async () => { try { await navigator.clipboard.writeText(leaMsg(r)); say('Message copié.'); } catch { say('Copie impossible.'); } }}><Icon name="copy" />Message</button>}
      {r.stage === 'identified' && <button className="btn sm" onClick={() => patch(r, { stage: 'contacted', contacted_at: new Date().toISOString() }, 'Marquée contactée.')}><Icon name="send" />Envoyé</button>}
      {r.stage === 'contacted' && <button className="btn sm ok" onClick={() => patch(r, { stage: 'replied', replied_at: new Date().toISOString() }, 'Elle a répondu.')}>A répondu</button>}
    </>} /> : <Collection cfg={RSCRIPTS} models={models} />}
  </SubPage>;
}

/* ================= COACHING ================= */
const LSTAGE = [S('new', 'Nouveau'), S('talking', 'En discussion', 'blue'), S('qualified', 'Qualifié', 'gold'), S('booked', 'Appel réservé', 'amber'), S('no_show', 'Absent', 'red'), S('call_done', 'Appel fait', 'blue'), S('won', 'Vendu', 'green'), S('lost', 'Perdu', 'red')];
const LEADS = {
  table: 'coaching_leads', order: [['updated_at', 'desc']], addLabel: 'Nouveau prospect', sum: 'first_payment',
  defaults: () => ({ stage: 'new', platform: 'instagram', source: 'archi' }),
  tabs: [['open', 'En cours', r => !['won', 'lost'].includes(r.stage)], ['won', 'Vendus', r => r.stage === 'won'], ['lost', 'Perdus', r => r.stage === 'lost'], ['all', 'Tous']],
  cols: [
    { k: 'handle', l: 'Prospect', list: true, w: '1.6fr' }, { k: 'stage', l: 'Étape', type: 'select', opts: LSTAGE, list: true, required: true },
    { k: 'source', l: 'Source', type: 'select', opts: [S('archi', 'Moi'), S('setter', 'Setter'), S('ads', 'Pub'), S('referral', 'Recommandation'), S('other', 'Autre')], list: true, required: true },
    { k: 'call_at', l: 'Appel', type: 'datetime', list: true }, { k: 'offer_total', l: 'Offre', type: 'money', list: true }, { k: 'first_payment', l: '1er paiement', type: 'money', list: true },
    { k: 'platform', l: 'Plateforme' }, { k: 'first_paid_at', l: 'Payé le', type: 'date' }, { k: 'second_payment', l: '2e paiement', type: 'money' }, { k: 'second_paid', l: '2e payé', type: 'bool' }, { k: 'notes', l: 'Notes', type: 'textarea' }
  ],
  beforeSave: b => { b.updated_at = new Date().toISOString(); }
};
const SETTERS = {
  table: 'coaching_setters', order: [['name', 'asc']], addLabel: 'Nouveau setter', defaults: () => ({ status: 'test', pay_model: 'commission' }),
  cols: [
    { k: 'name', l: 'Nom', list: true }, { k: 'status', l: 'Statut', type: 'select', opts: [S('test', 'Test', 'amber'), S('active', 'Actif', 'green'), S('paused', 'Pause'), S('ended', 'Terminé')], list: true, required: true },
    { k: 'pay_model', l: 'Paiement', type: 'select', opts: [S('commission', 'Commission'), S('per_call', 'Par appel'), S('fixed', 'Fixe'), S('mixed', 'Mixte')], list: true, required: true },
    { k: 'commission_pct', l: 'Commission %', type: 'num', list: true }, { k: 'daily_dm_target', l: 'DM / jour visés', type: 'num', list: true }, { k: 'weekly_call_target', l: 'Appels / semaine visés', type: 'num' },
    { k: 'per_call_fee', l: 'Prix par appel', type: 'money' }, { k: 'contact', l: 'Contact' }, { k: 'notes', l: 'Notes', type: 'textarea' }
  ]
};
const BENCH = {
  table: 'benchmark_accounts', order: [['niche', 'asc'], ['followers', 'desc']], addLabel: 'Ajouter un compte', where: q => q.eq('niche', 'Coaching OFM (FR)'), defaults: () => ({ niche: 'Coaching OFM (FR)', platform: 'instagram' }),
  cols: [{ k: 'handle', l: 'Compte', list: true, w: '1.8fr' }, { k: 'platform', l: 'Plateforme', list: true }, { k: 'why', l: 'Pourquoi', list: true, w: '2.4fr', clip: true, type: 'textarea' }, { k: 'url', l: 'Lien', type: 'url', list: true }, { k: 'followers', l: 'Abonnés', type: 'num' }, { k: 'niche', l: 'Niche' }, { k: 'what_works', l: 'Ce qui marche', type: 'textarea' }]
};
function CoachDash() {
  const [d, setD] = React.useState(null);
  const [msg, setMsg] = React.useState('');
  const load = React.useCallback(async () => {
    const [l, s] = await Promise.all([rows(sb.from('coaching_leads').select('*').order('updated_at', { ascending: false })), rows(sb.from('coaching_setters').select('*'))]).catch(() => [[], []]);
    setD({ l, s });
  }, []);
  React.useEffect(() => { load(); }, [load]);
  if (!d) return <div className="skeleton">Chargement…</div>;
  const { l, s } = d, n = st => l.filter(x => x.stage === st).length;
  const shows = n('call_done') + n('won'), booked = shows + n('no_show') + n('booked');
  const cash = l.reduce((a, x) => a + Number(x.first_payment || 0) + (x.second_paid ? Number(x.second_payment || 0) : 0), 0);
  const due = l.filter(x => x.stage === 'won' && !x.second_paid).reduce((a, x) => a + Number(x.second_payment || 0), 0);
  const upcoming = l.filter(x => x.stage === 'booked' && x.call_at && x.call_at >= new Date().toISOString()).sort((a, b) => a.call_at.localeCompare(b.call_at));
  async function move(x, dir) {
    const order = ['new', 'talking', 'qualified', 'booked', 'call_done', 'won'];
    const i = order.indexOf(x.stage); const nx = order[Math.max(0, Math.min(order.length - 1, i + dir))];
    if (i < 0 || nx === x.stage) return;
    const { error } = await sb.from('coaching_leads').update({ stage: nx, updated_at: new Date().toISOString() }).eq('id', x.id);
    setMsg(error ? 'Erreur : ' + error.message : ''); load();
  }
  const cols = [['new', 'Nouveaux'], ['talking', 'En discussion'], ['qualified', 'Qualifiés'], ['booked', 'Appel réservé'], ['call_done', 'Appel fait'], ['won', 'Vendus']];
  return (
    <div className="stack">
      <div className="kpis auto">
        <div className="kpi"><span>Prospects en cours</span><b>{l.filter(x => !['won', 'lost'].includes(x.stage)).length}</b></div>
        <div className="kpi"><span>Appels réservés à venir</span><b>{upcoming.length}</b></div>
        <div className="kpi"><span>Présence aux appels</span><b>{booked ? Math.round(shows / booked * 100) + ' %' : '—'}</b><small className="muted">{n('no_show')} absent(s)</small></div>
        <div className="kpi"><span>Taux de vente après appel</span><b>{shows ? Math.round(n('won') / shows * 100) + ' %' : '—'}</b><small className="muted">{n('won')} vente(s)</small></div>
        <div className="kpi"><span>Encaissé</span><b>{fmtMoney(cash)}</b>{due ? <small className="muted">{fmtMoney(due)} restent à encaisser</small> : null}</div>
      </div>
      {msg && <div className="alert">{msg}</div>}
      {!l.length ? <Empty title="Pas encore de prospect">Ajoute tes prospects dans l'onglet « Prospects » : le pipeline et les taux se calculent tout seuls.</Empty> :
        <div className="kanban six">{cols.map(([k, t], ci) => { const c = l.filter(x => x.stage === k); return (
          <section key={k} className="kcol"><div className="kcolhead"><b>{t}</b><i>{c.length}</i></div>
            {c.slice(0, 30).map(x => <article key={x.id} className="kcard"><div className="kmain static"><b>{x.handle}</b><small className="muted">{x.call_at && k === 'booked' ? 'Appel ' + new Date(x.call_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : (s.find(z => z.id === x.setter_id)?.name || '')}{x.offer_total ? ' · ' + fmtMoney(x.offer_total) : ''}</small></div>
              <span className="kmove">{ci > 0 && <button className="iconbtn" title="Reculer" onClick={() => move(x, -1)}>‹</button>}{ci < cols.length - 1 && <button className="iconbtn" title="Avancer" onClick={() => move(x, 1)}>›</button>}</span></article>)}
            {!c.length && <p className="muted small kempty">Vide</p>}
          </section>); })}</div>}
      {s.length > 0 && <section className="card"><div className="cardhead"><h2>Setters</h2></div>
        <div className="table perf"><div className="tr th"><span>Setter</span><span className="num">Prospects</span><span className="num">Appels</span><span className="num">Ventes</span><span className="num">Objectif appels / sem.</span><span /></div>
          {s.map(z => { const m = l.filter(x => x.setter_id === z.id); return <div className="tr" key={z.id}><span><b>{z.name}</b> <small className="muted">{z.status}</small></span><span className="num" data-l="Prospects">{m.length}</span><span className="num" data-l="Appels">{m.filter(x => ['booked', 'call_done', 'won', 'no_show'].includes(x.stage)).length + Number(z.calls_manual || 0)}</span><span className="num" data-l="Ventes">{m.filter(x => x.stage === 'won').length + Number(z.sales_manual || 0)}</span><span className="num" data-l="Objectif / sem.">{z.weekly_call_target || '—'}</span><span /></div>; })}
        </div></section>}
    </div>
  );
}

export function Coaching({ models, sub }) {
  const tabs = [['tableau', 'Tableau de bord'], ['leads', 'Prospects'], ['setters', 'Setters'], ['sources', 'Où trouver des prospects']]; const t = pick(tabs, sub);
  return <SubPage title="Coaching" intro="Ton pipeline de vente de coaching, tes setters et les comptes OFM où trouver des prospects." tabs={tabs} value={t} onTab={k => go('coaching', k)}>
    {t === 'tableau' && <CoachDash />}
    {t === 'leads' && <Collection cfg={LEADS} models={models} />}
    {t === 'setters' && <Collection cfg={SETTERS} models={models} />}
    {t === 'sources' && <Collection cfg={BENCH} models={models} />}
  </SubPage>;
}

/* ================= ÉQUIPE ================= */
const TEAM = {
  table: 'team_members', order: [['role', 'asc'], ['display_name', 'asc']], addLabel: 'Nouveau membre', defaults: () => ({ status: 'active', role: 'chatter', pay_model: 'commission' }),
  tabs: [['active', 'Actifs', r => r.status !== 'inactive'], ['all', 'Tous']],
  cols: [
    { k: 'display_name', l: 'Nom', list: true, w: '1.4fr' }, { k: 'role', l: 'Rôle', type: 'select', opts: [S('owner', 'Propriétaire', 'gold'), S('manager', 'Manager', 'blue'), S('chatter', 'Chatter'), S('va', 'VA')], list: true, required: true },
    { k: 'status', l: 'Statut', type: 'select', opts: [S('trial', 'Essai', 'amber'), S('active', 'Actif', 'green'), S('inactive', 'Inactif')], list: true, required: true },
    { k: 'pay_model', l: 'Paiement', type: 'select', opts: [S('commission', 'Commission'), S('hourly', 'À l\'heure'), S('fixed', 'Fixe'), S('mixed', 'Mixte')], list: true, required: true },
    { k: 'commission_pct', l: 'Commission %', type: 'num', list: true }, { k: 'fixed_pay', l: 'Fixe', type: 'money', list: true }, { k: 'hourly_rate', l: 'Taux horaire', type: 'money' },
    { k: 'contact', l: 'Email / contact' }, { k: 'timezone', l: 'Fuseau' }, { k: 'languages', l: 'Langues', type: 'list' }, { k: 'start_date', l: 'Arrivé le', type: 'date' }, { k: 'availability', l: 'Disponibilités' }, { k: 'skills', l: 'Compétences' }, { k: 'notes', l: 'Notes', type: 'textarea' }
  ]
};
const PAYOUTS = {
  table: 'payouts', order: [['period_end', 'desc']], addLabel: 'Nouvelle paie', sum: 'total', defaults: () => ({ status: 'draft', period_end: today() }),
  tabs: [['todo', 'À payer', r => r.status !== 'paid'], ['paid', 'Payées', r => r.status === 'paid'], ['all', 'Toutes']],
  cols: [
    { k: 'member_id', l: 'Membre', type: 'member', list: true }, { k: 'period_start', l: 'Du', type: 'date', list: true }, { k: 'period_end', l: 'Au', type: 'date', list: true },
    { k: 'total', l: 'Total', type: 'money', list: true }, { k: 'status', l: 'Statut', type: 'select', opts: [S('draft', 'Brouillon'), S('validated', 'Validée', 'blue'), S('paid', 'Payée', 'green')], list: true, required: true },
    { k: 'revenue_base', l: 'Base de chiffre', type: 'money' }, { k: 'commission', l: 'Commission', type: 'money' }, { k: 'fixed', l: 'Fixe', type: 'money' }, { k: 'hourly', l: 'Heures', type: 'money' }, { k: 'bonus', l: 'Bonus', type: 'money' }, { k: 'penalty', l: 'Pénalité', type: 'money' }, { k: 'notes', l: 'Notes', type: 'textarea' }
  ]
};
const SHIFTS = {
  table: 'shifts', order: [['starts_at', 'desc']], addLabel: 'Nouveau shift', limit: 400, defaults: () => ({ status: 'planned', shift_type: 'chatting' }),
  cols: [
    { k: 'starts_at', l: 'Début', type: 'datetime', list: true }, { k: 'ends_at', l: 'Fin', type: 'datetime', list: true }, { k: 'member_id', l: 'Membre', type: 'member', list: true }, { k: 'model_id', l: 'Créatrice', type: 'model', list: true },
    { k: 'status', l: 'Statut', type: 'select', opts: [S('planned', 'Prévu'), S('started', 'En cours', 'blue'), S('done', 'Fait', 'green'), S('missed', 'Manqué', 'red')], list: true, required: true },
    { k: 'revenue', l: 'Chiffre', type: 'money', list: true }, { k: 'shift_type', l: 'Type', type: 'select', opts: [S('chatting', 'Chatting'), S('va', 'VA'), S('manager', 'Manager')], required: true },
    { k: 'ppv_sent', l: 'PPV envoyés', type: 'num' }, { k: 'ppv_sold', l: 'PPV vendus', type: 'num' }, { k: 'handover', l: 'Passation', type: 'textarea' }, { k: 'notes', l: 'Notes', type: 'textarea' }
  ]
};
const CANDS = {
  table: 'team_candidates', order: [['created_at', 'desc']], addLabel: 'Nouveau candidat', defaults: () => ({ stage: 'new', role_applied: 'chatter' }),
  cols: [
    { k: 'name', l: 'Nom', list: true }, { k: 'role_applied', l: 'Poste', type: 'select', opts: [S('chatter', 'Chatter'), S('va', 'VA'), S('manager', 'Manager')], list: true, required: true },
    { k: 'stage', l: 'Étape', type: 'select', opts: [S('new', 'Nouveau'), S('test_sent', 'Test envoyé', 'blue'), S('test_done', 'Test fait', 'gold'), S('interview', 'Entretien', 'amber'), S('trial', 'Essai', 'amber'), S('hired', 'Embauché', 'green'), S('rejected', 'Refusé', 'red')], list: true, required: true },
    { k: 'test_score', l: 'Score du test', type: 'num', list: true }, { k: 'source', l: 'Source', list: true }, { k: 'contact', l: 'Contact' }, { k: 'languages', l: 'Langues', type: 'list' },
    { k: 'test_answers', l: 'Réponses au test', type: 'textarea' }, { k: 'ai_eval', l: 'Évaluation', type: 'textarea' }, { k: 'notes', l: 'Notes', type: 'textarea' }
  ]
};
const SOPS = {
  table: 'sops', order: [['title', 'asc']], addLabel: 'Nouvelle procédure', defaults: () => ({ audience: 'all', version: 1 }),
  cols: [{ k: 'title', l: 'Procédure', list: true, w: '2fr' }, { k: 'pole', l: 'Pôle', list: true }, { k: 'audience', l: 'Pour', type: 'select', opts: [S('all', 'Tout le monde'), S('chatter', 'Chatters'), S('va', 'VA'), S('manager', 'Managers')], list: true, required: true }, { k: 'version', l: 'Version', type: 'num', list: true }, { k: 'content', l: 'Contenu', type: 'textarea', rows: 14 }],
  beforeSave: b => { b.updated_at = new Date().toISOString(); }
};
export function Equipe({ models, sub }) {
  const tabs = [['membres', 'Membres'], ['paies', 'Paies'], ['shifts', 'Shifts'], ['candidats', 'Candidats'], ['sops', 'Procédures']]; const t = pick(tabs, sub);
  return <SubPage title="Équipe" intro="Managers, chatters et VA : qui fait quoi, les paies, les shifts et les procédures." tabs={tabs} value={t} onTab={k => go('equipe', k)}>
    {t === 'membres' && <Collection cfg={TEAM} models={models} />}
    {t === 'paies' && <Collection cfg={PAYOUTS} models={models} extraActions={(r, patch) => r.status !== 'paid' && <button className="btn sm ok" onClick={() => patch(r, { status: 'paid' }, 'Paie marquée payée.')}>Payée</button>} />}
    {t === 'shifts' && <Collection cfg={SHIFTS} models={models} />}
    {t === 'candidats' && <Collection cfg={CANDS} models={models} />}
    {t === 'sops' && <Collection cfg={SOPS} models={models} />}
  </SubPage>;
}

/* ================= FINANCE ================= */
const MPAY = {
  table: 'model_payouts', order: [['month', 'desc']], addLabel: 'Nouvelle facture créatrice', defaults: () => ({ status: 'draft', month: today().slice(0, 8) + '01' }),
  cols: [
    { k: 'model_id', l: 'Créatrice', type: 'model', list: true }, { k: 'month', l: 'Mois', type: 'date', list: true }, { k: 'net', l: 'Net', type: 'money', list: true }, { k: 'agency_pct', l: 'Part %', type: 'num', list: true },
    { k: 'agency_share', l: 'Part agence', type: 'money', list: true }, { k: 'status', l: 'Statut', type: 'select', opts: [S('draft', 'À encaisser', 'amber'), S('validated', 'Validée', 'blue'), S('paid', 'Encaissée', 'green')], list: true, required: true },
    { k: 'gross', l: 'Brut', type: 'money' }, { k: 'model_share', l: 'Part créatrice', type: 'money' }, { k: 'adjustments', l: 'Ajustements', type: 'money' }, { k: 'period_end', l: 'Jusqu\'au', type: 'date' }, { k: 'notes', l: 'Notes', type: 'textarea' }
  ]
};
const COSTS = {
  table: 'recurring_costs', order: [['active', 'desc'], ['name', 'asc']], addLabel: 'Nouveau coût', sum: 'amount', defaults: () => ({ active: true, category: 'software' }),
  cols: [{ k: 'name', l: 'Coût', list: true, w: '2fr' }, { k: 'category', l: 'Catégorie', type: 'select', opts: [S('software', 'Logiciel'), S('ai', 'IA'), S('ads', 'Pub et trafic'), S('manager_pay', 'Paie manager'), S('va_pay', 'Paie VA'), S('chatter_pay', 'Paie chatter'), S('other', 'Autre')], list: true, required: true }, { k: 'amount', l: 'Par mois', type: 'money', list: true }, { k: 'model_id', l: 'Créatrice', type: 'model', list: true }, { k: 'active', l: 'Actif', type: 'bool', list: true }]
};
const ENTRIES = {
  table: 'finance_entries', order: [['entry_date', 'desc']], addLabel: 'Nouvelle écriture', sum: 'amount', defaults: () => ({ entry_date: today(), currency: 'USD', category: 'other' }),
  cols: [{ k: 'entry_date', l: 'Date', type: 'date', list: true }, { k: 'description', l: 'Libellé', list: true, w: '2fr' }, { k: 'category', l: 'Catégorie', type: 'select', opts: [S('revenue', 'Revenu', 'green'), S('model_payout', 'Versement créatrice'), S('chatter_pay', 'Paie chatter'), S('va_pay', 'Paie VA'), S('manager_pay', 'Paie manager'), S('software', 'Logiciel'), S('ai', 'IA'), S('ads', 'Pub'), S('other', 'Autre')], list: true, required: true }, { k: 'model_id', l: 'Créatrice', type: 'model', list: true }, { k: 'amount', l: 'Montant', type: 'money', list: true }, { k: 'member_id', l: 'Membre', type: 'member' }, { k: 'currency', l: 'Devise' }]
};
export function Finance({ models, sub }) {
  const tabs = [['resultat', 'Résultat'], ['creatrices', 'Factures créatrices'], ['couts', 'Coûts fixes'], ['ecritures', 'Écritures']]; const t = pick(tabs, sub);
  const [pnl, setPnl] = useState(null);
  useEffect(() => { if (t !== 'resultat') return; Promise.all([rows(sb.from('v_pnl_month').select('*')), rows(sb.from('v_model_pnl').select('*'))]).then(([a, b]) => setPnl({ a, b })).catch(e => setPnl({ err: e.message })); }, [t]);
  return <SubPage title="Finance" intro="Ce que l'agence gagne, ce qu'elle dépense, et ce que chaque créatrice te doit." tabs={tabs} value={t} onTab={k => go('finance', k)}>
    {t === 'resultat' && (!pnl ? <div className="skeleton">Chargement…</div> : pnl.err ? <div className="alert">{pnl.err}</div> : <Pnl pnl={pnl} />)}
    {t === 'creatrices' && <Collection cfg={MPAY} models={models} extraActions={(r, patch) => r.status !== 'paid' && <button className="btn sm ok" onClick={() => patch(r, { status: 'paid' }, 'Encaissée.')}>Encaissée</button>} />}
    {t === 'couts' && <Collection cfg={COSTS} models={models} />}
    {t === 'ecritures' && <Collection cfg={ENTRIES} models={models} />}
  </SubPage>;
}
function Pnl({ pnl }) {
  const keys = pnl.a.length ? Object.keys(pnl.a[0]) : [];
  const num = k => keys.filter(x => x !== 'month' && typeof pnl.a[0][x] === 'number' || !isNaN(Number(pnl.a[0]?.[x]))).includes(k);
  const months = [...pnl.a].sort((x, y) => String(y.month).localeCompare(String(x.month))).slice(0, 6);
  const mk = pnl.b.length ? Object.keys(pnl.b[0]) : [];
  return <div className="stack">
    <section className="card"><div className="cardhead"><h2>Par mois</h2></div>
      {months.length ? <div className="scroll"><table className="dt"><thead><tr>{keys.map(k => <th key={k}>{k.replace(/_/g, ' ')}</th>)}</tr></thead><tbody>{months.map((r, i) => <tr key={i}>{keys.map(k => <td key={k} className={k !== 'month' && num(k) ? 'num' : ''}>{k === 'month' ? String(r[k]).slice(0, 7) : num(k) && r[k] != null ? fmtMoney(r[k]) : String(r[k] ?? '—')}</td>)}</tr>)}</tbody></table></div> : <Empty title="Pas encore de données" />}
    </section>
    <section className="card"><div className="cardhead"><h2>Par créatrice</h2></div>
      {pnl.b.length ? <div className="scroll"><table className="dt"><thead><tr>{mk.filter(k => !/_id$/.test(k)).map(k => <th key={k}>{k.replace(/_/g, ' ')}</th>)}</tr></thead><tbody>{pnl.b.map((r, i) => <tr key={i}>{mk.filter(k => !/_id$/.test(k)).map(k => <td key={k} className={typeof r[k] === 'number' ? 'num' : ''}>{typeof r[k] === 'number' && !/pct|count/.test(k) ? fmtMoney(r[k]) : String(r[k] ?? '—')}</td>)}</tr>)}</tbody></table></div> : <Empty title="Pas encore de données" />}
    </section>
  </div>;
}

/* ================= PROTECTION ================= */
const LEAKS = {
  table: 'leaks', order: [['detected_at', 'desc']], addLabel: 'Signaler une fuite', defaults: () => ({ status: 'detected', kind: 'leak' }),
  tabs: [['open', 'À traiter', r => r.status !== 'removed' && r.status !== 'rejected'], ['done', 'Retirées', r => r.status === 'removed'], ['all', 'Toutes']],
  cols: [
    { k: 'model_id', l: 'Créatrice', type: 'model', list: true }, { k: 'site', l: 'Site', list: true }, { k: 'url', l: 'Lien', type: 'url', list: true },
    { k: 'kind', l: 'Type', type: 'select', opts: [S('leak', 'Fuite'), S('impersonation', 'Faux compte', 'red'), S('reupload', 'Repost'), S('other', 'Autre')], list: true, required: true },
    { k: 'status', l: 'Statut', type: 'select', opts: [S('detected', 'Détectée', 'red'), S('dmca_sent', 'DMCA envoyé', 'amber'), S('removed', 'Retirée', 'green'), S('rejected', 'Refusée')], list: true, required: true },
    { k: 'detected_at', l: 'Détectée le', type: 'datetime', list: true }, { k: 'host_contact', l: 'Contact de l\'hébergeur' }, { k: 'dmca_text', l: 'Texte DMCA', type: 'textarea', rows: 10 }, { k: 'notes', l: 'Notes', type: 'textarea' }
  ]
};
const WATCH = { table: 'watch_terms', order: [['term', 'asc']], addLabel: 'Ajouter un mot surveillé', cols: [{ k: 'term', l: 'Mot ou pseudo surveillé', list: true, w: '2fr' }, { k: 'model_id', l: 'Créatrice', type: 'model', list: true }, { k: 'where_to_search', l: 'Où chercher', list: true }, { k: 'last_checked', l: 'Dernière recherche', type: 'date', list: true }] };
function Securite({ models }) {
  const [list, setList] = useState(null); const [toast, say] = useToast();
  const load = () => rows(sb.from('security_checks').select('*').order('sort')).then(setList).catch(e => say(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line
  async function tog(c) { const { error } = await sb.from('security_checks').update({ done: !c.done, checked_at: !c.done ? today() : null }).eq('id', c.id); if (error) say(error.message); else load(); }
  if (!list) return <div className="skeleton">Chargement…</div>;
  return <div className="mgrid">{models.map(m => { const mine = list.filter(c => c.model_id === m.id); const d = mine.filter(c => c.done).length; return (
    <section key={m.id} className="card"><div className="cardhead"><h2>{m.stage_name}</h2><Pill c={d === mine.length && d ? 'green' : 'amber'}>{d} / {mine.length}</Pill></div>
      <ul className="checks">{mine.map(c => <li key={c.id}><button className={'checkbox' + (c.done ? ' on' : '')} onClick={() => tog(c)} aria-label={c.item}>{c.done && <Icon name="check" size={14} />}</button><span>{c.item}{c.checked_at && <small className="muted"> · vérifié le {new Date(c.checked_at + 'T12:00').toLocaleDateString('fr-FR')}</small>}</span></li>)}</ul>
    </section>); })}{toast}</div>;
}
export function Protection({ models, sub }) {
  const tabs = [['fuites', 'Fuites'], ['securite', 'Sécurité des comptes'], ['surveillance', 'Mots surveillés']]; const t = pick(tabs, sub);
  return <SubPage title="Protection" intro="Fuites trouvées par Sasha chaque nuit, demandes de retrait, et sécurité des comptes de chaque créatrice." tabs={tabs} value={t} onTab={k => go('protection', k)}>
    {t === 'fuites' && <Collection cfg={LEAKS} models={models} extraActions={(r, patch) => r.status === 'detected' ? <button className="btn sm" onClick={() => patch(r, { status: 'dmca_sent', dmca_sent_at: new Date().toISOString() }, 'DMCA marqué envoyé.')}>DMCA envoyé</button> : r.status === 'dmca_sent' ? <button className="btn sm ok" onClick={() => patch(r, { status: 'removed', removed_at: new Date().toISOString() }, 'Marquée retirée.')}>Retirée</button> : null} />}
    {t === 'securite' && <Securite models={models} />}
    {t === 'surveillance' && <Collection cfg={WATCH} models={models} />}
  </SubPage>;
}

/* ================= TRAFIC ================= */
const ACCS = {
  table: 'platform_accounts', order: [['platform', 'asc']], addLabel: 'Ajouter un compte', defaults: () => ({ kind: 'social', crm: 'none', status: 'active', launch_status: 'planned', health: 'unknown', platform: 'instagram' }),
  cols: [
    { k: 'model_id', l: 'Créatrice', type: 'model', list: true }, { k: 'platform', l: 'Plateforme', type: 'select', opts: ['onlyfans', 'mym', 'fansly', 'fanvue', 'instagram', 'tiktok', 'x', 'reddit', 'threads', 'telegram', 'other'].map(p => [p, p]), list: true, required: true },
    { k: 'handle', l: 'Pseudo', list: true }, { k: 'followers', l: 'Abonnés', type: 'num', list: true },
    { k: 'launch_status', l: 'Lancement', type: 'select', opts: [S('planned', 'Prévu'), S('warming', 'Chauffe', 'amber'), S('active', 'Actif', 'green'), S('paused', 'Pause')], list: true, required: true },
    { k: 'health', l: 'Santé', type: 'select', opts: [S('ok', 'OK', 'green'), S('reduced', 'Portée réduite', 'amber'), S('restricted', 'Restreint', 'red'), S('banned', 'Banni', 'red'), S('unknown', 'Inconnue')], list: true, required: true },
    { k: 'kind', l: 'Type', type: 'select', opts: [S('monetization', 'Page payante'), S('social', 'Réseau social')], required: true }, { k: 'crm', l: 'Outil', type: 'select', opts: [S('infloww', 'Infloww'), S('myfeed', 'MyFeed'), S('none', 'Aucun')], required: true },
    { k: 'status', l: 'Statut', type: 'select', opts: [S('active', 'Actif'), S('warming', 'Chauffe'), S('restricted', 'Restreint'), S('banned', 'Banni'), S('closed', 'Fermé')], required: true },
    { k: 'link_in_bio', l: 'Lien en bio' }, { k: 'last_check', l: 'Dernière vérif', type: 'date' }, { k: 'notes', l: 'Notes', type: 'textarea' }
  ]
};
const STEPS = {
  table: 'launch_steps', order: [['platform', 'asc'], ['step_order', 'asc']], addLabel: 'Ajouter une étape', defaults: () => ({ status: 'todo', phase: 'setup' }),
  tabs: [['todo', 'À faire', r => ['todo', 'doing'].includes(r.status)], ['done', 'Faites', r => r.status === 'done'], ['all', 'Toutes']],
  cols: [
    { k: 'model_id', l: 'Créatrice', type: 'model', list: true }, { k: 'platform', l: 'Plateforme', list: true }, { k: 'title', l: 'Étape', list: true, w: '2.4fr' },
    { k: 'phase', l: 'Phase', type: 'select', opts: [S('setup', 'Création'), S('warmup', 'Chauffe'), S('launch', 'Lancement'), S('growth', 'Croissance'), S('review', 'Bilan')], list: true, required: true },
    { k: 'status', l: 'Statut', type: 'select', opts: [S('todo', 'À faire'), S('doing', 'En cours', 'blue'), S('done', 'Fait', 'green'), S('skipped', 'Ignoré')], list: true, required: true },
    { k: 'due_date', l: 'Pour le', type: 'date' }, { k: 'step_order', l: 'Ordre', type: 'num' }, { k: 'details', l: 'Comment faire', type: 'textarea', rows: 8 }
  ]
};
const LINKS = {
  table: 'tracking_links', order: [['subs', 'desc']], addLabel: 'Nouveau lien de suivi', defaults: () => ({ link_type: 'tracking' }),
  cols: [
    { k: 'name', l: 'Lien', list: true, w: '1.6fr' }, { k: 'model_id', l: 'Créatrice', type: 'model', list: true }, { k: 'source_platform', l: 'Source', list: true }, { k: 'clicks', l: 'Clics', type: 'num', list: true }, { k: 'subs', l: 'Abonnés', type: 'num', list: true }, { k: 'spenders', l: 'Acheteurs', type: 'num', list: true }, { k: 'revenue', l: 'Chiffre', type: 'money', list: true }, { k: 'cost', l: 'Coût', type: 'money', list: true },
    { k: 'url', l: 'URL', type: 'url' }, { k: 'link_type', l: 'Type', type: 'select', opts: [S('tracking', 'Suivi'), S('free_trial', 'Essai gratuit')], required: true }
  ]
};
const PAGES = {
  table: 'paid_pages', order: [['platform', 'asc']], addLabel: 'Nouvelle page payante',
  cols: [{ k: 'model_id', l: 'Créatrice', type: 'model', list: true }, { k: 'platform', l: 'Plateforme', list: true }, { k: 'sub_price', l: 'Prix abonnement', type: 'money', list: true }, { k: 'promo', l: 'Promo', list: true }, { k: 'bio', l: 'Bio', type: 'textarea' }, { k: 'welcome_msg', l: 'Message de bienvenue', type: 'textarea' }, { k: 'notes', l: 'Notes', type: 'textarea' }],
  beforeSave: b => { b.updated_at = new Date().toISOString(); }
};
function Playbooks() {
  const [list, setList] = useState(null);
  useEffect(() => { rows(sb.from('marketing_playbooks').select('*').order('sort')).then(setList).catch(() => setList([])); }, []);
  if (!list) return <div className="skeleton">Chargement…</div>;
  return <div className="mgrid">{list.map(b => <section key={b.id} className="card"><div className="cardhead"><h2>{b.title}</h2><Pill c="dark">{b.platform}</Pill></div>
    {b.objective && <p className="small">{b.objective}</p>}{b.daily_minutes ? <p className="muted small">{b.daily_minutes} min par jour</p> : null}
    {[['daily', 'Chaque jour'], ['weekly', 'Chaque semaine'], ['rules', 'Règles'], ['kpis', 'À suivre']].map(([k, l]) => (b[k] || []).length ? <div key={k}><h3 className="h3">{l}</h3><ul className="bul">{b[k].map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null)}
  </section>)}</div>;
}
export function Trafic({ models, sub }) {
  const tabs = [['comptes', 'Comptes'], ['lancements', 'Lancements'], ['liens', 'Liens de suivi'], ['pages', 'Pages payantes'], ['strategies', 'Stratégies']]; const t = pick(tabs, sub);
  return <SubPage title="Trafic" intro="Tous les comptes des créatrices, leurs étapes de lancement, les liens de suivi et les stratégies par plateforme." tabs={tabs} value={t} onTab={k => go('trafic', k)}>
    {t === 'comptes' && <Collection cfg={ACCS} models={models} />}
    {t === 'lancements' && <Collection cfg={STEPS} models={models} extraActions={(r, patch) => r.status !== 'done' && <button className="btn sm ok" onClick={() => patch(r, { status: 'done' }, 'Étape faite.')}><Icon name="check" />Fait</button>} />}
    {t === 'liens' && <Collection cfg={LINKS} models={models} />}
    {t === 'pages' && <Collection cfg={PAGES} models={models} />}
    {t === 'strategies' && <Playbooks />}
  </SubPage>;
}

/* ================= CALENDRIER, TENDANCES, BRIEFS ================= */
const CAL = {
  table: 'content_calendar', order: [['planned_for', 'asc']], addLabel: 'Planifier un post', limit: 600, where: q => q.gte('planned_for', new Date(Date.now() - 2 * 864e5).toISOString()),
  defaults: () => ({ status: 'idea', stream: 'marketing', platform: 'instagram' }),
  cols: [
    { k: 'planned_for', l: 'Quand', type: 'datetime', list: true }, { k: 'model_id', l: 'Créatrice', type: 'model', list: true }, { k: 'platform', l: 'Plateforme', list: true }, { k: 'post_type', l: 'Format', list: true },
    { k: 'idea', l: 'Idée', list: true, w: '2.4fr', clip: true, type: 'textarea' }, { k: 'status', l: 'Statut', type: 'select', opts: [S('idea', 'Idée'), S('ready', 'Prêt', 'blue'), S('approved', 'Validé', 'gold'), S('posted', 'Publié', 'green'), S('skipped', 'Abandonné')], list: true, required: true },
    { k: 'stream', l: 'Flux', type: 'select', opts: [S('marketing', 'Marketing (gratuit)'), S('paid', 'Page payante')], required: true }, { k: 'caption', l: 'Légende', type: 'textarea' }
  ]
};
const TRENDS = {
  table: 'trends', order: [['captured_on', 'desc'], ['relevance', 'desc']], addLabel: 'Ajouter une tendance', limit: 400, defaults: () => ({ status: 'new', stream: 'marketing', kind: 'format', captured_on: today() }),
  tabs: [['new', 'Nouvelles', r => r.status === 'new'], ['used', 'Utilisées', r => r.status === 'used'], ['all', 'Toutes']],
  cols: [
    { k: 'captured_on', l: 'Repérée le', type: 'date', list: true }, { k: 'title', l: 'Tendance', list: true, w: '2fr' },
    { k: 'kind', l: 'Type', type: 'select', opts: [S('sound', 'Son'), S('format', 'Format'), S('hook', 'Accroche'), S('hashtag', 'Hashtag'), S('subreddit', 'Subreddit'), S('topic', 'Sujet'), S('offer', 'Offre'), S('competitor_insight', 'Concurrent')], list: true, required: true },
    { k: 'platform', l: 'Plateforme', list: true }, { k: 'relevance', l: 'Pertinence', type: 'num', list: true },
    { k: 'status', l: 'Statut', type: 'select', opts: [S('new', 'Nouvelle', 'blue'), S('used', 'Utilisée', 'green'), S('dismissed', 'Écartée'), S('expired', 'Expirée')], list: true, required: true },
    { k: 'stream', l: 'Flux', type: 'select', opts: [S('marketing', 'Marketing'), S('paid', 'Payant')], required: true }, { k: 'niche', l: 'Niche' }, { k: 'example_url', l: 'Exemple', type: 'url' }, { k: 'description', l: 'Description', type: 'textarea' }, { k: 'how_to_use', l: 'Comment l\'utiliser', type: 'textarea' }
  ]
};
const RL = [S('todo', 'À tourner'), S('filmed', 'Tourné', 'blue'), S('redo', 'À refaire', 'amber'), S('approved', 'Validé', 'green'), S('posted', 'Publié', 'green')];
const BRIEFS = {
  table: 'reel_briefs', order: [['model_id', 'asc'], ['sort', 'asc']], addLabel: 'Ajouter au brief', defaults: () => ({ kind: 'reel', status: 'todo', sort: 50 }),
  tabs: [['todo', 'À tourner', r => ['todo', 'redo'].includes(r.status)], ['check', 'Tournés', r => r.status === 'filmed'], ['ok', 'Validés et publiés', r => ['approved', 'posted'].includes(r.status)], ['all', 'Tous']],
  cols: [
    { k: 'model_id', l: 'Créatrice', type: 'model', list: true }, { k: 'sort', l: 'N°', type: 'num', list: true, w: '60px' }, { k: 'title', l: 'Reel', list: true, w: '2.4fr' },
    { k: 'kind', l: 'Type', type: 'select', opts: [S('reel', 'Reel'), S('post', 'Post')], list: true, required: true }, { k: 'status', l: 'Statut', type: 'select', opts: RL, list: true, required: true },
    { k: 'ref_url', l: 'Référence', type: 'url', list: true }, { k: 'review_note', l: 'Avis de Maya', type: 'textarea' }, { k: 'posted_url', l: 'Lien publié', type: 'url' }, { k: 'recipe', l: 'Recette (données)', type: 'json' }
  ],
  detail: r => { const rc = r.recipe || {}; const L = { what: 'Ce qui se passe', hook: 'Accroche', shots: 'Plan par plan', sound: 'Son', length: 'Durée', text: 'Texte', caption: 'Légende', why: 'Pourquoi ça marche', adapt: 'Sa version', mistakes: 'À éviter' }; const ks = Object.keys(L).filter(k => rc[k] && (!Array.isArray(rc[k]) || rc[k].length)); return ks.length ? <dl className="facts recipe">{ks.map(k => <React.Fragment key={k}><dt>{L[k]}</dt><dd>{Array.isArray(rc[k]) ? <ul className="bul">{rc[k].map((x, i) => <li key={i}>{x}</li>)}</ul> : rc[k]}</dd></React.Fragment>)}</dl> : null; }
};
export function Calendrier({ models, sub }) {
  const tabs = [['calendrier', 'Calendrier'], ['briefs', 'Briefs Reels'], ['tendances', 'Tendances']]; const t = pick(tabs, sub);
  return <SubPage title="Calendrier et briefs" intro="Ce qui est prévu sur les réseaux, les briefs de Reels préparés par Maya et les tendances repérées." tabs={tabs} value={t} onTab={k => go('calendrier', k)}>
    {t === 'calendrier' && <Collection cfg={CAL} models={models} />}
    {t === 'briefs' && <Collection cfg={BRIEFS} models={models} extraActions={(r, patch) => <>{['todo', 'redo'].includes(r.status) && <button className="btn sm" onClick={() => patch(r, { status: 'filmed' }, 'Marqué tourné.')}>Tourné</button>}{r.status === 'filmed' && <><button className="btn sm ok" onClick={() => patch(r, { status: 'approved', reviewed_at: new Date().toISOString() }, 'Validé.')}>Valider</button><button className="btn sm ghost" onClick={() => patch(r, { status: 'redo' }, 'À refaire.')}>À refaire</button></>}{r.status === 'approved' && <button className="btn sm ghost" onClick={() => patch(r, { status: 'posted' }, 'Publié.')}>Publié</button>}</>} />}
    {t === 'tendances' && <Collection cfg={TRENDS} models={models} extraActions={(r, patch) => r.status === 'new' && <><button className="btn sm ok" onClick={() => patch(r, { status: 'used' }, 'Marquée utilisée.')}>Utilisée</button><button className="iconbtn" title="Écarter" onClick={() => patch(r, { status: 'dismissed' }, 'Écartée.')}><Icon name="x" /></button></>} />}
  </SubPage>;
}

/* ================= ADMINISTRATIF ================= */
const LEGAL = {
  table: 'legal_docs', order: [['created_at', 'desc']], addLabel: 'Nouveau document', defaults: () => ({ status: 'draft', doc_type: 'other', language: 'fr' }),
  cols: [
    { k: 'title', l: 'Document', list: true, w: '2fr' }, { k: 'doc_type', l: 'Type', type: 'select', opts: [S('management', 'Contrat de management'), S('dmca_mandate', 'Mandat DMCA'), S('freelance_nda', 'Freelance et confidentialité'), S('coperformer_release', 'Autorisation co-créateur'), S('collab', 'Collaboration'), S('amendment', 'Avenant'), S('notice', 'Notification'), S('termination', 'Résiliation'), S('other', 'Autre')], list: true, required: true },
    { k: 'party', l: 'Partie', list: true }, { k: 'model_id', l: 'Créatrice', type: 'model', list: true },
    { k: 'status', l: 'Statut', type: 'select', opts: [S('draft', 'Brouillon'), S('sent', 'Envoyé', 'amber'), S('signed', 'Signé', 'green'), S('archived', 'Archivé')], list: true, required: true },
    { k: 'drive_url', l: 'Lien', type: 'url', list: true }, { k: 'member_id', l: 'Membre', type: 'member' }, { k: 'language', l: 'Langue' }, { k: 'signed_at', l: 'Signé le', type: 'date' }, { k: 'content', l: 'Texte', type: 'textarea', rows: 10 }
  ]
};
const TAX = {
  table: 'tax_deadlines', order: [['due_date', 'asc']], addLabel: 'Nouvelle échéance', defaults: () => ({ status: 'todo', recurrence: 'once' }),
  tabs: [['todo', 'À faire', r => r.status === 'todo'], ['all', 'Toutes']],
  cols: [{ k: 'due_date', l: 'Échéance', type: 'date', list: true }, { k: 'title', l: 'Obligation', list: true, w: '2.2fr' }, { k: 'jurisdiction', l: 'Où', list: true }, { k: 'recurrence', l: 'Fréquence', type: 'select', opts: [S('once', 'Une fois'), S('monthly', 'Mensuelle'), S('quarterly', 'Trimestrielle'), S('yearly', 'Annuelle')], list: true, required: true }, { k: 'status', l: 'Statut', type: 'select', opts: [S('todo', 'À faire', 'amber'), S('done', 'Fait', 'green'), S('not_applicable', 'Pas concerné')], list: true, required: true }, { k: 'applies_if', l: 'Concerne si' }, { k: 'source_url', l: 'Source officielle', type: 'url' }, { k: 'description', l: 'Détails', type: 'textarea' }]
};
const REPORTS = { table: 'reports', order: [['created_at', 'desc']], canAdd: false, limit: 60, cols: [{ k: 'created_at', l: 'Le', type: 'datetime', list: true, readonly: true }, { k: 'title', l: 'Rapport', list: true, w: '2.4fr' }, { k: 'kind', l: 'Type', list: true }, { k: 'drive_url', l: 'Drive', type: 'url', list: true }, { k: 'content', l: 'Contenu', type: 'textarea', rows: 16 }] };
const EXPE = {
  table: 'experiments', order: [['created_at', 'desc']], addLabel: 'Nouveau test', defaults: () => ({ status: 'idea' }),
  cols: [{ k: 'title', l: 'Test', list: true, w: '2fr' }, { k: 'model_id', l: 'Créatrice', type: 'model', list: true }, { k: 'pole', l: 'Pôle', list: true }, { k: 'status', l: 'Statut', type: 'select', opts: [S('idea', 'Idée'), S('running', 'En cours', 'blue'), S('done', 'Terminé', 'green'), S('dropped', 'Abandonné')], list: true, required: true }, { k: 'ends_on', l: 'Fin', type: 'date', list: true }, { k: 'starts_on', l: 'Début', type: 'date' }, { k: 'hypothesis', l: 'Hypothèse', type: 'textarea' }, { k: 'metric', l: 'Ce qu\'on mesure' }, { k: 'result', l: 'Résultat', type: 'textarea' }, { k: 'decision', l: 'Décision', type: 'textarea' }]
};
const KNOW = { table: 'knowledge', select: 'id,category,title,content,model_id,created_at', order: [['created_at', 'desc']], addLabel: 'Nouvelle règle', defaults: () => ({ category: 'rule' }), cols: [{ k: 'title', l: 'Titre', list: true, w: '2fr' }, { k: 'category', l: 'Type', type: 'select', opts: [S('rule', 'Règle'), S('process', 'Processus'), S('decision', 'Décision'), S('lesson', 'Leçon'), S('persona', 'Persona'), S('faq', 'FAQ')], list: true, required: true }, { k: 'model_id', l: 'Créatrice', type: 'model', list: true }, { k: 'created_at', l: 'Le', type: 'datetime', list: true, readonly: true }, { k: 'content', l: 'Contenu', type: 'textarea', rows: 10 }] };
const SCRIPTS = { table: 'scripts', order: [['model_id', 'asc'], ['category', 'asc']], addLabel: 'Nouveau script', defaults: () => ({ status: 'test', category: 'opener' }), cols: [{ k: 'title', l: 'Script', list: true, w: '1.8fr' }, { k: 'model_id', l: 'Créatrice', type: 'model', list: true }, { k: 'category', l: 'Moment', type: 'select', opts: [S('opener', 'Bienvenue'), S('ppv', 'PPV'), S('relance', 'Relance'), S('reactivation', 'Réactivation'), S('mass', 'Message de masse'), S('objection', 'Objection'), S('other', 'Autre')], list: true, required: true }, { k: 'language', l: 'Langue', list: true }, { k: 'status', l: 'Statut', type: 'select', opts: [S('test', 'Test', 'amber'), S('active', 'Actif', 'green'), S('retired', 'Retiré')], list: true, required: true }, { k: 'conversions', l: 'Ventes', type: 'num', list: true }, { k: 'body', l: 'Message', type: 'textarea' }, { k: 'sends', l: 'Envois', type: 'num' }, { k: 'revenue', l: 'Chiffre', type: 'money' }] };
export function Admin({ models, sub, allModels }) {
  const tabs = [['juridique', 'Juridique'], ['fiscal', 'Fiscalité'], ['rapports', 'Rapports'], ['tests', 'Tests'], ['scripts', 'Scripts de chatting'], ['regles', 'Règles et savoir'], ['integrations', 'Intégrations'], ['donnees', 'Toutes les données']]; const t = pick(tabs, sub);
  return <SubPage title="Administratif et savoir" intro="Contrats, échéances fiscales, rapports des agents, tests en cours, scripts de chatting et règles de l'agence." tabs={tabs} value={t} onTab={k => go('admin', k)}>
    {t === 'juridique' && <Collection cfg={LEGAL} models={models} />}
    {t === 'fiscal' && <><div className="alert info">Informations seulement, pas un conseil fiscal : vérifie chaque échéance avec ton comptable.</div><Collection cfg={TAX} models={models} extraActions={(r, patch) => r.status === 'todo' && <button className="btn sm ok" onClick={() => patch(r, { status: 'done', done_at: today() }, 'Fait.')}>Fait</button>} /></>}
    {t === 'rapports' && <Collection cfg={REPORTS} models={models} />}
    {t === 'tests' && <Collection cfg={EXPE} models={models} />}
    {t === 'scripts' && <Collection cfg={SCRIPTS} models={models} />}
    {t === 'regles' && <Collection cfg={KNOW} models={models} />}
    {t === 'integrations' && <Integrations allModels={allModels || models} />}
    {t === 'donnees' && <Donnees allModels={allModels || models} />}
  </SubPage>;
}

/* ================= INTÉGRATIONS (Infloww) ================= */
function Integrations({ allModels }) {
  const [toast, say] = useToast();
  const [st, setSt] = useState(null); const [cr, setCr] = useState([]); const [me, setMe] = useState(null);
  const [k, setK] = useState(''); const [oid, setOid] = useState('');
  async function load() {
    const [{ data: s }, { data: c }, { data: u }] = await Promise.all([sb.rpc('infloww_status'), sb.from('infloww_creators').select('*').order('name'), sb.auth.getUser()]);
    setSt(s || {}); setCr(c || []);
    const email = u?.user?.email; if (email) { const { data: a } = await sb.from('app_users').select('role').eq('email', email).maybeSingle(); setMe(a); }
  }
  useEffect(() => { load(); }, []);
  async function save(clear) {
    const { error } = await sb.rpc('infloww_set_creds', { p_key: clear ? '' : k, p_oid: oid });
    if (error) say('Erreur : ' + error.message); else { setK(''); setOid(''); say(clear ? 'Clé retirée.' : 'Clé Infloww enregistrée. Lance une synchronisation.'); load(); }
  }
  async function sync(days) {
    const { error } = await sb.rpc('infloww_sync', { p_days: days });
    if (error) say('Erreur : ' + error.message); else { say(days > 30 ? 'Import de l\'historique lancé : compte quelques minutes, puis actualise.' : 'Synchronisation lancée : actualise dans une minute.'); setTimeout(load, 60000); }
  }
  async function link(c, model_id) {
    const { error } = await sb.from('infloww_creators').update({ model_id: model_id || null }).eq('creator_id', c.creator_id);
    if (error) say('Erreur : ' + error.message); else { say('Association enregistrée. Relance une synchronisation.'); load(); }
  }
  const s = st?.state || {};
  const dt = v => v ? new Date(v).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
  return <div className="stack">
    <section className="setbox">
      <h3>Infloww (OnlyFans) {st?.has_key ? <Pill c="green">Connecté</Pill> : <Pill c="red">Pas de clé</Pill>}</h3>
      <p className="muted small">Lecture seule : le CRM lit les ventes, les nouveaux abonnés et les fans actifs de chaque créatrice OnlyFans, chaque matin à 5 h 35 (heure de Saigon). Rien n'est modifié dans Infloww.</p>
      {st?.has_key && <p className="small">Dernière synchronisation : <b>{dt(s.last_sync)}</b>{s.last_days != null && <> · {s.last_days} jour(s) enregistrés</>}{s.last_error && <><br /><span className="danger">Erreur : {s.last_error}</span></>}</p>}
      {st?.has_key && <div className="toolbar"><button className="btn primary" onClick={() => sync(3)}><Icon name="refresh" />Synchroniser maintenant</button><button className="btn" onClick={() => sync(365)}>Importer les 12 derniers mois</button><button className="btn ghost" onClick={load}>Actualiser</button></div>}
      {me?.role === 'owner' ? <>
        <div className="form4">
          <div><label htmlFor="ik">Clé API Infloww</label><input id="ik" type="password" autoComplete="off" value={k} onChange={e => setK(e.target.value)} placeholder={st?.has_key ? 'Une clé est enregistrée : colle-en une nouvelle pour la remplacer' : 'Infloww → Paramètres → API'} /></div>
          <div><label htmlFor="io">Agency OID</label><input id="io" autoComplete="off" value={oid} onChange={e => setOid(e.target.value)} placeholder="Affiché sur la page des clés API" /></div>
        </div>
        <div className="toolbar end">{st?.has_key && <button className="btn ghost danger" onClick={() => save(true)}>Retirer la clé</button>}<button className="btn primary" disabled={!k.trim() || !oid.trim()} onClick={() => save(false)}>Enregistrer</button></div>
        <p className="muted small">La clé reste dans ta base : la page ne peut plus la relire. Dans Infloww, coche les créatrices auxquelles la clé a accès (les nouvelles ne sont pas ajoutées automatiquement).</p>
      </> : <p className="muted">Seul le propriétaire peut changer la clé.</p>}
    </section>
    {cr.length > 0 && <section className="setbox">
      <h3>Créatrices trouvées dans Infloww</h3>
      <p className="muted small">Associe chaque compte Infloww à sa fiche dans le CRM. Sans association, ses chiffres ne sont pas importés.</p>
      <table className="tbl"><thead><tr><th>Compte Infloww</th><th>Fiche CRM</th><th>Dernière synchro</th></tr></thead><tbody>
        {cr.map(c => <tr key={c.creator_id}><td data-l="Compte">{c.name || c.user_name}{c.user_name && <span className="muted"> @{c.user_name}</span>}</td>
          <td data-l="Fiche"><select value={c.model_id || ''} onChange={e => link(c, e.target.value)}><option value="">— Non associée —</option>{allModels.map(m => <option key={m.id} value={m.id}>{m.stage_name}</option>)}</select></td>
          <td data-l="Synchro">{dt(c.last_sync)}</td></tr>)}
      </tbody></table>
    </section>}
    {toast}
  </div>;
}

/* ================= SUIVI DES CRÉATRICES (historique des points) ================= */
export const TALENT = {
  table: 'talent_events', order: [['event_date', 'desc']], addLabel: 'Noter un point', defaults: () => ({ kind: 'checkin', event_date: today(), status: 'open' }),
  cols: [
    { k: 'event_date', l: 'Date', type: 'date', list: true }, { k: 'model_id', l: 'Créatrice', type: 'model', list: true },
    { k: 'kind', l: 'Type', type: 'select', opts: [S('checkin', 'Point'), S('delivery', 'Livraison'), S('issue', 'Problème', 'red'), S('milestone', 'Étape', 'gold'), S('request', 'Demande', 'blue'), S('feedback', 'Retour')], list: true, required: true },
    { k: 'summary', l: 'Résumé', list: true, w: '3fr', clip: true, type: 'textarea' }, { k: 'next_action', l: 'Prochaine action', list: true }, { k: 'next_action_date', l: 'Pour le', type: 'date', list: true },
    { k: 'status', l: 'Statut', type: 'select', opts: [S('open', 'Ouvert', 'amber'), S('done', 'Fait', 'green')], required: true }, { k: 'satisfaction', l: 'Satisfaction (1 à 5)', type: 'num' }, { k: 'on_time', l: 'À l\'heure', type: 'bool' }
  ]
};
export { safeUrl };
