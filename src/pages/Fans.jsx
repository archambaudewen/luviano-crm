import React, { useEffect, useState } from 'react';
import Collection, { SubPage } from '../Collection.jsx';
import { sb, fmtMoney, today, addDays, dayLabel } from '../lib/sb.js';
import { Pill } from '../ui.jsx';

const S = (...o) => o;
const TIERS = [S('whale', 'Gros acheteur', 'gold'), S('vip', 'VIP', 'blue'), S('regular', 'Régulier'), S('new', 'Nouveau', 'green'), S('at_risk', 'À risque', 'amber'), S('lost', 'Perdu', 'red'), S('blocked', 'Bloqué', 'red')];
const quiet = r => r.last_purchase_at && r.last_purchase_at < addDays(today(), -14);

const FANS = {
  table: 'fans', order: [['total_spent', 'desc']], addLabel: 'Ajouter un fan', sum: 'total_spent', empty: 'Aucun fan suivi ici',
  defaults: () => ({ platform: 'onlyfans', tier: 'new', sub_status: 'active', total_spent: 0 }),
  tabs: [
    ['top', 'Gros acheteurs et VIP', r => ['whale', 'vip'].includes(r.tier)],
    ['relance', 'À relancer', r => (r.next_action_date && r.next_action_date <= today()) || (['whale', 'vip', 'regular'].includes(r.tier) && quiet(r))],
    ['risk', 'À risque', r => r.tier === 'at_risk' || r.sub_status === 'expired'],
    ['new', 'Nouveaux', r => r.tier === 'new'],
    ['all', 'Tous']
  ],
  cols: [
    { k: 'username', l: 'Fan', list: true, required: true, w: '1.5fr', render: r => <span><b>{r.username}</b>{r.display_name && <small className="muted"> {r.display_name}</small>}{r.red_flags && <small className="warn"> ⚠ {r.red_flags.split('\n')[0].slice(0, 40)}</small>}</span> },
    { k: 'model_id', l: 'Créatrice', type: 'model', list: true },
    { k: 'tier', l: 'Profil', type: 'select', opts: TIERS, list: true, required: true },
    { k: 'total_spent', l: 'Dépensé', type: 'money', list: true },
    { k: 'last_purchase_at', l: 'Dernier achat', type: 'date', list: true, render: r => r.last_purchase_at ? <span className={quiet(r) && ['whale', 'vip'].includes(r.tier) ? 'late' : ''}>{dayLabel(r.last_purchase_at)}</span> : <span className="muted">—</span> },
    { k: 'next_action', l: 'Prochaine action', list: true, w: '1.6fr', render: r => r.next_action ? <span>{r.next_action}{r.next_action_date && <small className={r.next_action_date <= today() ? 'warn' : 'muted'}> · {dayLabel(r.next_action_date)}</small>}</span> : <span className="muted">—</span> },
    { k: 'platform', l: 'Plateforme', type: 'select', required: true, opts: [S('onlyfans', 'OnlyFans'), S('mym', 'MYM'), S('fansly', 'Fansly'), S('other', 'Autre')] },
    { k: 'display_name', l: 'Prénom ou surnom' },
    { k: 'sub_status', l: 'Abonnement', type: 'select', opts: [S('active', 'Actif', 'green'), S('expired', 'Expiré', 'red'), S('free', 'Gratuit')] },
    { k: 'subscribed_since', l: 'Abonné depuis', type: 'date' },
    { k: 'last_message_at', l: 'Dernier échange', type: 'date' },
    { k: 'chatter', l: 'Chatteur attitré' },
    { k: 'next_action_date', l: 'Date de la prochaine action', type: 'date' },
    { k: 'interests', l: 'Ce qu\'il aime, ce qu\'il achète', type: 'textarea', rows: 3 },
    { k: 'red_flags', l: 'Points d\'attention', type: 'textarea', rows: 2, help: 'ex. veut une rencontre (jamais de promesse), a déjà fait un remboursement' },
    { k: 'notes', l: 'Notes', type: 'textarea', rows: 3 }
  ],
  beforeSave: b => { b.updated_at = new Date().toISOString(); }
};

export default function Fans({ models, reloadBase }) {
  const [k, setK] = useState(null);
  useEffect(() => {
    sb.from('fans').select('model_id,tier,total_spent,last_purchase_at,next_action_date').then(({ data, error }) => {
      if (error) { setK({ err: true }); return; }
      const l = (data || []).filter(r => !r.model_id || models.some(m => m.id === r.model_id));
      setK({
        n: l.length, whales: l.filter(r => ['whale', 'vip'].includes(r.tier)).length,
        top: l.filter(r => ['whale', 'vip'].includes(r.tier)).reduce((a, r) => a + Number(r.total_spent || 0), 0),
        all: l.reduce((a, r) => a + Number(r.total_spent || 0), 0),
        todo: l.filter(r => r.next_action_date && r.next_action_date <= today()).length
      });
    });
  }, [models]);
  if (k?.err) return <SubPage title="Fans"><div className="alert info">Cette section attend une mise à jour de la base de données. Elle s'active dès qu'elle est appliquée.</div></SubPage>;
  return (
    <SubPage title="Fans" intro="Tes meilleurs acheteurs, ce qu'ils aiment et quand les relancer. Les chatteurs savent à qui ils parlent, personne n'est oublié.">
      {k && <div className="kpis auto">
        <div className="kpi"><span>Fans suivis</span><b>{k.n}</b></div>
        <div className="kpi"><span>Gros acheteurs et VIP</span><b>{k.whales}</b></div>
        <div className="kpi"><span>Dépensé par eux</span><b>{fmtMoney(Math.round(k.top))}</b><small className="muted">{k.all ? Math.round(k.top / k.all * 100) + ' % du total suivi' : ''}</small></div>
        <div className={'kpi' + (k.todo ? ' bad' : '')}><span>Relances du jour</span><b>{k.todo}</b></div>
      </div>}
      <Collection cfg={FANS} models={models} onChange={reloadBase} />
    </SubPage>
  );
}
