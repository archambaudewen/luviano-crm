import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fmtMoney } from './sb.js';

// Couleurs des séries (validées sur le fond sombre du CRM : contraste, daltonisme)
export const SERIES = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'];
export const OTHER = '#8f8398';

const fmtDay = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const nice = v => { if (v <= 0) return 10; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; };

/*
  Courbes dans le temps. days : ['2026-11-01', …], series : [{ name, color, values: [nombre…] }]
  Survol : ligne verticale + infobulle avec toutes les séries. Légende toujours présente dès 2 séries.
*/
export function LineChart({ days, series, height = 240, format = fmtMoney, label = 'Graphique' }) {
  const box = useRef(null), wrap = useRef(null);
  const [hover, setHover] = useState(null);
  const [W, setW] = useState(760);
  useEffect(() => { const el = wrap.current; if (!el) return; const ro = new ResizeObserver(e => setW(Math.max(300, Math.round(e[0].contentRect.width)))); ro.observe(el); return () => ro.disconnect(); }, []);
  const H = W < 500 ? Math.round(height * 0.85) : height, L = 56, R = 16, T = 14, B = 28;
  const max = useMemo(() => nice(Math.max(1, ...series.flatMap(s => s.values))), [series]);
  const x = i => L + (days.length <= 1 ? 0 : (i / (days.length - 1)) * (W - L - R));
  const y = v => T + (1 - v / max) * (H - T - B);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => t * max);
  const step = Math.max(1, Math.ceil(days.length / Math.max(3, Math.floor(W / 110))));
  function move(e) {
    const r = box.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - L) / (W - L - R)) * (days.length - 1));
    setHover(i >= 0 && i < days.length ? i : null);
  }
  if (!days.length) return <p className="muted small">Pas encore de chiffres sur cette période.</p>;
  return (
    <div className="chartwrap">
      {series.length > 1 && <div className="legend chartlegend">{series.map(s => <span key={s.name}><i className="sw" style={{ background: s.color }} />{s.name}</span>)}</div>}
      <div className="chartbox" ref={wrap}>
        <svg ref={box} viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={label} onMouseMove={move} onMouseLeave={() => setHover(null)}>
          {ticks.map((t, i) => <g key={i}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 8} y={y(t) + 4} textAnchor="end" className="axis">{format(t)}</text></g>)}
          {days.map((d, i) => i % step === 0 && <text key={d} x={x(i)} y={H - 8} textAnchor="middle" className="axis">{fmtDay(d)}</text>)}
          {series.map(s => <path key={s.name} d={s.values.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1)).join('')} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />)}
          {hover != null && <g><line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} className="cross" />{series.map(s => <circle key={s.name} cx={x(hover)} cy={y(s.values[hover])} r="4.5" fill={s.color} stroke="#17111a" strokeWidth="2" />)}</g>}
        </svg>
        {hover != null && (
          <div className="tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
            <b>{fmtDay(days[hover])}</b>
            {series.map(s => <span key={s.name}><i className="sw" style={{ background: s.color }} />{s.name}<em>{format(s.values[hover])}</em></span>)}
          </div>
        )}
      </div>
    </div>
  );
}

/* Barres horizontales classées (une seule mesure) : plus lisible qu'un camembert */
export function BarList({ items, format = fmtMoney, color = SERIES[0] }) {
  const max = Math.max(1, ...items.map(i => i.value));
  if (!items.length) return <p className="muted small">Rien à afficher.</p>;
  return (
    <ul className="barlist">{items.map(it => (
      <li key={it.label} title={it.label + ' : ' + format(it.value)}>
        <span className="bl-l">{it.label}</span>
        <span className="bl-bar"><i style={{ width: Math.max(1.5, (it.value / max) * 100) + '%', background: it.color || color }} /></span>
        <span className="bl-v">{format(it.value)}</span>
      </li>))}
    </ul>
  );
}

export function downloadCSV(name, rows) {
  if (!rows.length) return;
  const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
  const esc = v => { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[";\n,]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = '﻿' + [cols.join(';'), ...rows.map(r => cols.map(c => esc(r[c])).join(';'))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name + '-' + new Date().toISOString().slice(0, 10) + '.csv';
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
