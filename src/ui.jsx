import React, { useEffect } from 'react';

const P = {
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  users: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 19v-1a4 4 0 0 0-3-3.9M15.5 3.1a3.5 3.5 0 0 1 0 6.8',
  inbox: 'M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z',
  film: 'M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4',
  radar: 'M12 12l6-6M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8',
  key: 'M15 7a4 4 0 1 1-3.9 4.9L4 19v2h3v-2h2v-2h2l1.1-1.1A4 4 0 0 1 15 7z',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  menu: 'M4 6h16M4 12h16M4 18h16',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12l5 5 9-10',
  x: 'M6 6l12 12M18 6L6 18',
  redo: 'M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  refresh: 'M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4.2-4.2',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  chat: 'M4 5h16v11H8l-4 4z',
  trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  send: 'M4 12l16-8-6 16-3-7z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  play: 'M7 4l13 8-13 8z',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  pulse: 'M3 12h4l3-7 4 14 3-7h4',
  map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
  heartchat: 'M4 5h16v11H8l-4 4zM12 13s-3-1.8-3-4a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 2.2-3 4-3 4z',
  box: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  images: 'M8 4h12v12H8zM4 8v12h12M8 13l3-3 3 3 2-2 4 4',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h2M12 14h2M16 14h2M8 17h2M12 17h2',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17l9 5 9-5',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20h4',
  grip: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  scissors: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.1 7.9L20 20M8.1 16.1L20 4',
  text: 'M5 6V4h14v2M12 4v16M9 20h6',
  doc: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01',
  arrowup: 'M12 19V5M5 12l7-7 7 7',
  arrowdown: 'M12 5v14M5 12l7 7 7-7',
  cog: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .2-1.3-1.5.3-2.1-3-1-1 1.9h-2L10 2.6l-3 1 .3 2.1L6 7.2 4 7 3 10l2 1v2l-2 1 1 3 2-.2 1.3 1.5-.3 2.1 3 1 1-1.9h2l1 1.9 3-1-.3-2.1 1.3-1.5 2 .2 1-3-2-1z'
};

export function Icon({ name, size = 18 }) {
  return (
    <svg className="ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] || ''} />
    </svg>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([k, l, n]) => (
        <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>
          {l}{n ? <i>{n}</i> : null}
        </button>
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => { const f = e => e.key === 'Escape' && onClose(); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [onClose]);
  return (
    <div className="modalbg" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-label={title}>
        <div className="modalhead"><h3>{title}</h3><button className="iconbtn" onClick={onClose} aria-label="Fermer"><Icon name="x" /></button></div>
        <div className="modalbody">{children}</div>
      </div>
    </div>
  );
}

export function ModelChips({ models, value, onChange, counts = {}, all = true }) {
  return (
    <div className="chips">
      {all && <button className={!value ? 'chip on' : 'chip'} onClick={() => onChange(null)}>Toutes {counts.all != null ? <i>{counts.all}</i> : null}</button>}
      {models.map(m => (
        <button key={m.id} className={value === m.id ? 'chip on' : 'chip'} onClick={() => onChange(m.id)}>
          <span className="mini">{(m.stage_name || '?')[0]}</span>{m.stage_name}{counts[m.id] != null ? <i>{counts[m.id]}</i> : null}
        </button>
      ))}
    </div>
  );
}

export function ModelSelect({ models, value, onChange, all = 'Toutes les créatrices', id }) {
  return <select id={id} value={value || ''} onChange={e => onChange(e.target.value || null)}>{all && <option value="">{all}</option>}{models.map(m => <option key={m.id} value={m.id}>{m.stage_name}</option>)}</select>;
}

export function HubCards({ items, value, onChange }) {
  return (
    <div className="hub">
      {items.map(it => (
        <button key={it.k} className={'hubcard' + (value === it.k ? ' on' : '')} onClick={() => onChange(it.k)}>
          <span className="hubic"><Icon name={it.ic} /></span>
          <span className="hubtxt"><b>{it.l}{it.n ? <i className="badge">{it.n}</i> : null}</b><small>{it.d}</small></span>
        </button>
      ))}
    </div>
  );
}

export function Pill({ c = 'gray', children }) { return <span className={'pill ' + c}>{children}</span>; }

export function Empty({ title, children }) { return <div className="emptybox"><b>{title}</b>{children ? <p>{children}</p> : null}</div>; }

export function useToast() {
  const [msg, setMsg] = React.useState('');
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 3500); return () => clearTimeout(t); }, [msg]);
  const node = msg ? <div className="toast" role="status">{msg}</div> : null;
  return [node, setMsg];
}
