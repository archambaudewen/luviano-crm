import React, { useEffect, useMemo, useState } from 'react';
import { sb, rows, fmtMoney, fmtNum, today, addDays } from '../lib/sb.js';
import { Icon, Empty } from '../ui.jsx';
import { SubPage } from '../Collection.jsx';
import { LineChart, BarList, SERIES, OTHER, downloadCSV } from '../lib/chart.jsx';

const PERIODS = [['7', '7 jours'], ['30', '30 jours'], ['90', '90 jours'], ['month', 'Ce mois'], ['last', 'Mois dernier']];
function range(p) {
  const t = today();
  if (p === 'month') return [t.slice(0, 8) + '01', t];
  if (p === 'last') { const d = new Date(t.slice(0, 8) + '01T12:00'); d.setMonth(d.getMonth() - 1); const s = d.toISOString().slice(0, 10); const e = addDays(t.slice(0, 8) + '01', -1); return [s, e]; }
  return [addDays(t, -(Number(p) - 1)), t];
}
const daysBetween = (a, b) => { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; };
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
const Delta = ({ v }) => v == null ? <small className="muted">pas de comparaison</small> : <small className={v >= 0 ? 'up' : 'down'}>{v >= 0 ? '▲' : '▼'} {Math.abs(v)} % vs période précédente</small>;
const money0 = v => fmtMoney(Math.round(v));

export default function Stats({ models, sub }) {
  const tab = ['revenus', 'chatteurs', 'trafic'].includes(sub) ? sub : 'revenus';
  const [p, setP] = useState('30');
  const [mid, setMid] = useState(models.length === 1 ? models[0].id : null);
  const [data, setData] = useState(null);
  const [from, to] = range(p);
  const span = daysBetween(from, to).length;
  const prevFrom = addDays(from, -span), prevTo = addDays(from, -1);
  useEffect(() => {
    let off = false; setData(null);
    (async () => {
      const soft = q => q.then(r => r.data || [], () => []);
      const [st, sh, team, links] = await Promise.all([
        soft(sb.from('daily_stats').select('*').gte('stat_date', prevFrom).lte('stat_date', to).order('stat_date')),
        soft(sb.from('shifts').select('*').gte('starts_at', prevFrom).lte('starts_at', to + 'T23:59:59')),
        soft(sb.from('team_members').select('id,display_name,role,commission_pct,hourly_rate,pay_model')),
        soft(sb.from('tracking_links').select('*'))
      ]);
      if (!off) setData({ st, sh, team, links });
    })();
    return () => { off = true; };
  }, [p]); // eslint-disable-line
  const tabs = [['revenus', 'Revenus'], ['chatteurs', 'Chatteurs'], ['trafic', 'Liens de suivi']];
  return (
    <SubPage title="Statistiques" intro="Tes chiffres dans le temps : revenus par créatrice, performance des chatteurs et rentabilité des sources de trafic." tabs={tabs} value={tab} onTab={k => (location.hash = 'stats/' + k)}
      actions={<div className="seg">{PERIODS.map(([k, l]) => <button key={k} className={p === k ? 'on' : ''} onClick={() => setP(k)}>{l}</button>)}</div>}>
      {models.length > 1 && <div className="chips"><button className={!mid ? 'chip on' : 'chip'} onClick={() => setMid(null)}>Toutes</button>{models.map(m => <button key={m.id} className={mid === m.id ? 'chip on' : 'chip'} onClick={() => setMid(m.id)}><span className="mini">{m.stage_name[0]}</span>{m.stage_name}</button>)}</div>}
      {!data ? <div className="skeleton">Calcul en cours…</div> : tab === 'revenus' ? <Revenus d={data} models={models} mid={mid} from={from} to={to} prevFrom={prevFrom} prevTo={prevTo} />
        : tab === 'chatteurs' ? <Chatteurs d={data} models={models} mid={mid} from={from} to={to} prevFrom={prevFrom} />
          : <Trafic d={data} models={models} mid={mid} />}
    </SubPage>
  );
}

function Revenus({ d, models, mid, from, to, prevFrom, prevTo }) {
  const ids = mid ? [mid] : models.map(m => m.id);
  const cur = d.st.filter(r => ids.includes(r.model_id) && r.stat_date >= from && r.stat_date <= to);
  const prev = d.st.filter(r => ids.includes(r.model_id) && r.stat_date >= prevFrom && r.stat_date <= prevTo);
  const sum = (l, k) => l.reduce((a, r) => a + Number(r[k] || 0), 0);
  const share = l => l.reduce((a, r) => a + Number(r.net_revenue ?? r.gross_revenue ?? 0) * (Number(models.find(m => m.id === r.model_id)?.revenue_share_pct || 0) / 100), 0);
  const days = daysBetween(from, to);
  const shown = ids.map(id => ({ id, total: sum(cur.filter(r => r.model_id === id), 'gross_revenue') })).sort((a, b) => b.total - a.total);
  const top = shown.slice(0, 4), rest = shown.slice(4);
  const byDay = (filter) => days.map(day => cur.filter(r => r.stat_date === day && filter(r)).reduce((a, r) => a + Number(r.gross_revenue || 0), 0));
  const series = ids.length === 1
    ? [{ name: models.find(m => m.id === ids[0])?.stage_name || 'Total', color: SERIES[0], values: byDay(() => true) }]
    : [...top.map((s, i) => ({ name: models.find(m => m.id === s.id)?.stage_name, color: SERIES[models.findIndex(m => m.id === s.id) % SERIES.length] || SERIES[i], values: byDay(r => r.model_id === s.id) })),
      ...(rest.length ? [{ name: 'Autres', color: OTHER, values: byDay(r => rest.some(x => x.id === r.model_id)) }] : [])];
  const filled = new Set(cur.map(r => r.stat_date)).size;
  const missing = days.filter(dd => dd < today() && !cur.some(r => r.stat_date === dd)).length;
  const k = { g: sum(cur, 'gross_revenue'), n: sum(cur, 'net_revenue'), s: share(cur), subs: sum(cur, 'new_subs') };
  const kp = { g: sum(prev, 'gross_revenue'), n: sum(prev, 'net_revenue'), s: share(prev), subs: sum(prev, 'new_subs') };
  const mix = [['Abonnements', 'subs_revenue'], ['Ventes PPV', 'ppv_revenue'], ['Pourboires', 'tips_revenue']].map(([l, c]) => ({ label: l, value: sum(cur, c) })).filter(x => x.value > 0);
  const plat = [...new Set(cur.map(r => r.platform))].map(pf => ({ label: pf === 'onlyfans' ? 'OnlyFans' : pf === 'mym' ? 'MYM' : pf, value: sum(cur.filter(r => r.platform === pf), 'gross_revenue') }));
  if (!cur.length && !prev.length) return <Empty title="Pas encore de chiffres sur cette période">Saisis les revenus dans Suivi → Chiffres : les graphiques se remplissent tout seuls.</Empty>;
  return (
    <>
      {missing > 0 && <div className="alert info small">{missing} jour(s) sans chiffres sur la période : les totaux sont incomplets. <a href="#saisie">Saisir les chiffres</a></div>}
      <div className="kpis auto">
        <div className="kpi"><span>Chiffre brut</span><b>{money0(k.g)}</b><Delta v={pct(k.g, kp.g)} /></div>
        <div className="kpi"><span>Chiffre net</span><b>{money0(k.n)}</b><Delta v={pct(k.n, kp.n)} /></div>
        <div className="kpi"><span>Part de l'agence</span><b>{money0(k.s)}</b><Delta v={pct(k.s, kp.s)} /></div>
        <div className="kpi"><span>Nouveaux abonnés</span><b>{fmtNum(k.subs)}</b><Delta v={pct(k.subs, kp.subs)} /></div>
        <div className="kpi"><span>Moyenne par jour</span><b>{money0(filled ? k.g / filled : 0)}</b><small className="muted">sur {filled} jour(s) saisi(s)</small></div>
      </div>
      <section className="card"><div className="cardhead"><h2>Chiffre brut par jour</h2><button className="btn sm ghost" onClick={() => downloadCSV('chiffres', cur.map(r => ({ date: r.stat_date, creatrice: models.find(m => m.id === r.model_id)?.stage_name, plateforme: r.platform, brut: r.gross_revenue, net: r.net_revenue, abonnements: r.subs_revenue, ppv: r.ppv_revenue, pourboires: r.tips_revenue, nouveaux_abonnes: r.new_subs, fans_actifs: r.active_fans })))}><Icon name="download" size={14} />Exporter en CSV</button></div>
        <LineChart days={days} series={series} label="Chiffre brut par jour et par créatrice" format={money0} />
      </section>
      <div className="three">
        <section className="card"><div className="cardhead"><h2>Par créatrice</h2></div><BarList items={shown.map(s => ({ label: models.find(m => m.id === s.id)?.stage_name, value: s.total, color: SERIES[models.findIndex(m => m.id === s.id) % SERIES.length] }))} format={money0} /></section>
        <section className="card"><div className="cardhead"><h2>D'où vient l'argent</h2></div>{mix.length ? <BarList items={mix} format={money0} /> : <p className="muted small">Le détail abonnements / PPV / pourboires n'est pas saisi.</p>}</section>
        <section className="card"><div className="cardhead"><h2>Par plateforme</h2></div><BarList items={plat} format={money0} /></section>
      </div>
    </>
  );
}

function Chatteurs({ d, models, mid, from, to, prevFrom }) {
  const inP = (s, a, b) => s.starts_at.slice(0, 10) >= a && s.starts_at.slice(0, 10) <= b;
  const sh = d.sh.filter(s => (!mid || s.model_id === mid) && inP(s, from, to));
  const prev = d.sh.filter(s => (!mid || s.model_id === mid) && inP(s, prevFrom, addDays(from, -1)));
  const team = d.team.filter(t => t.role === 'chatter' || sh.some(s => s.member_id === t.id));
  const stat = (list, id) => {
    const l = list.filter(s => s.member_id === id);
    const hours = l.reduce((a, s) => a + Math.max(0, (new Date(s.ends_at) - new Date(s.starts_at)) / 36e5), 0);
    const rev = l.reduce((a, s) => a + Number(s.revenue || 0), 0), sent = l.reduce((a, s) => a + Number(s.ppv_sent || 0), 0), sold = l.reduce((a, s) => a + Number(s.ppv_sold || 0), 0);
    return { n: l.length, hours, rev, sent, sold, missed: l.filter(s => s.status === 'missed').length };
  };
  const list = team.map(t => ({ t, ...stat(sh, t.id), prev: stat(prev, t.id).rev })).sort((a, b) => b.rev - a.rev);
  const tot = list.reduce((a, x) => ({ rev: a.rev + x.rev, hours: a.hours + x.hours, sent: a.sent + x.sent, sold: a.sold + x.sold }), { rev: 0, hours: 0, sent: 0, sold: 0 });
  if (!sh.length) return <Empty title="Aucun shift enregistré sur cette période">Enregistre les shifts dans Équipe → Shifts (avec le chiffre fait, les PPV envoyés et vendus) : le classement des chatteurs se calcule tout seul.</Empty>;
  return (
    <>
      <div className="kpis auto">
        <div className="kpi"><span>Chiffre des shifts</span><b>{money0(tot.rev)}</b></div>
        <div className="kpi"><span>Heures de chatting</span><b>{Math.round(tot.hours)} h</b></div>
        <div className="kpi"><span>Chiffre par heure</span><b>{money0(tot.hours ? tot.rev / tot.hours : 0)}</b></div>
        <div className="kpi"><span>Taux de vente PPV</span><b>{tot.sent ? Math.round(tot.sold / tot.sent * 100) + ' %' : '—'}</b><small className="muted">{tot.sold} vendus sur {tot.sent} envoyés</small></div>
      </div>
      <section className="card"><div className="cardhead"><h2>Classement</h2><button className="btn sm ghost" onClick={() => downloadCSV('chatteurs', list.map(x => ({ chatteur: x.t.display_name, shifts: x.n, heures: Math.round(x.hours * 10) / 10, chiffre: x.rev, chiffre_par_heure: x.hours ? Math.round(x.rev / x.hours) : 0, ppv_envoyes: x.sent, ppv_vendus: x.sold, shifts_manques: x.missed })))}><Icon name="download" size={14} />Exporter en CSV</button></div>
        <div className="table perf">
          <div className="tr th"><span>Chatteur</span><span className="num">Chiffre</span><span className="num">Par heure</span><span className="num">Vente PPV</span><span className="num">Shifts</span><span className="num">Commission estimée</span></div>
          {list.map((x, i) => (
            <div className="tr" key={x.t.id}>
              <span><b>{i + 1}. {x.t.display_name}</b>{x.missed ? <small className="warn"> · {x.missed} shift(s) manqué(s)</small> : null}<small className="muted"> {x.prev ? (x.rev >= x.prev ? '▲' : '▼') + ' vs période précédente' : ''}</small></span>
              <span className="num" data-l="Chiffre">{money0(x.rev)}</span>
              <span className="num" data-l="Par heure">{x.hours ? money0(x.rev / x.hours) : '—'}</span>
              <span className="num" data-l="Vente PPV">{x.sent ? Math.round(x.sold / x.sent * 100) + ' %' : '—'}</span>
              <span className="num" data-l="Shifts">{x.n} · {Math.round(x.hours)} h</span>
              <span className="num" data-l="Commission estimée">{x.t.commission_pct ? money0(x.rev * x.t.commission_pct / 100) : x.t.hourly_rate ? money0(x.hours * x.t.hourly_rate) : '—'}</span>
            </div>))}
        </div>
      </section>
    </>
  );
}

function Trafic({ d, models, mid }) {
  const l = d.links.filter(x => !mid || x.model_id === mid);
  if (!l.length) return <Empty title="Aucun lien de suivi">Ajoute tes liens de suivi OnlyFans dans Trafic → Liens de suivi, avec les clics, abonnés, acheteurs et chiffre : la rentabilité de chaque source se calcule ici.</Empty>;
  const rows_ = l.map(x => ({ x, conv: x.clicks ? x.subs / x.clicks * 100 : null, cps: x.subs && x.cost ? x.cost / x.subs : null, roi: x.cost ? ((Number(x.revenue || 0) - x.cost) / x.cost) * 100 : null, perSub: x.subs ? Number(x.revenue || 0) / x.subs : null })).sort((a, b) => Number(b.x.revenue || 0) - Number(a.x.revenue || 0));
  return (
    <section className="card"><div className="cardhead"><h2>Rentabilité par source</h2><button className="btn sm ghost" onClick={() => downloadCSV('liens', l)}><Icon name="download" size={14} />Exporter en CSV</button></div>
      <div className="table perf">
        <div className="tr th"><span>Lien</span><span className="num">Clics → abonnés</span><span className="num">Acheteurs</span><span className="num">Chiffre</span><span className="num">Par abonné</span><span className="num">Coût / ROI</span></div>
        {rows_.map(({ x, conv, cps, roi, perSub }) => (
          <div className="tr" key={x.id}>
            <span><b>{x.name}</b><small className="muted"> {models.find(m => m.id === x.model_id)?.stage_name || ''}{x.source_platform ? ' · ' + x.source_platform : ''}</small></span>
            <span className="num" data-l="Clics → abonnés">{fmtNum(x.clicks || 0)} → {fmtNum(x.subs || 0)}{conv != null ? <small className="muted"> ({conv.toFixed(1).replace('.', ',')} %)</small> : null}</span>
            <span className="num" data-l="Acheteurs">{fmtNum(x.spenders || 0)}</span>
            <span className="num" data-l="Chiffre">{money0(Number(x.revenue || 0))}</span>
            <span className="num" data-l="Par abonné">{perSub != null ? fmtMoney(perSub) : '—'}</span>
            <span className="num" data-l="Coût / ROI">{x.cost ? money0(x.cost) + (roi != null ? ' · ' + Math.round(roi) + ' %' : '') : '—'}{cps != null ? <small className="muted"> ({fmtMoney(cps)} / abonné)</small> : null}</span>
          </div>))}
      </div>
    </section>
  );
}
