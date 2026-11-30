import React, { useEffect, useRef, useState } from 'react';
import { Icon, Empty } from '../ui.jsx';

const pickMime = () => {
  const c = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  return c.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
};
const rnd = (a, b) => a + Math.random() * (b - a);

export default function Edit() {
  const [file, setFile] = useState(null);
  const [src, setSrc] = useState('');
  const [dur, setDur] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [text, setText] = useState('');
  const [pos, setPos] = useState('top');
  const [size, setSize] = useState(6);
  const [music, setMusic] = useState(null);
  const [musicVol, setMusicVol] = useState(70);
  const [origVol, setOrigVol] = useState(100);
  const [copies, setCopies] = useState(3);
  const [strength, setStrength] = useState(2);
  const [busy, setBusy] = useState('');
  const [outs, setOuts] = useState([]);
  const vid = useRef(null);
  const canvas = useRef(null);

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); outs.forEach(o => URL.revokeObjectURL(o.url)); }, []); // eslint-disable-line

  function load(f) {
    if (!f) return;
    if (src) URL.revokeObjectURL(src);
    setFile(f); setSrc(URL.createObjectURL(f)); setOuts([]);
  }
  function onMeta() { const d = vid.current.duration || 0; setDur(d); setStart(0); setEnd(Math.round(d * 10) / 10); drawPreview(); }

  function drawFrame(ctx, v, W, H, o) {
    const vw = v.videoWidth, vh = v.videoHeight;
    const scale = Math.max(W / vw, H / vh) * o.zoom;
    const dw = vw * scale, dh = vh * scale;
    ctx.filter = `brightness(${o.bright}) saturate(${o.sat}) hue-rotate(${o.hue}deg) contrast(${o.contrast})`;
    ctx.drawImage(v, (W - dw) / 2 + o.dx * W, (H - dh) / 2 + o.dy * H, dw, dh);
    ctx.filter = 'none';
    if (o.mirror) { /* réservé */ }
    if (text.trim()) {
      const fs = Math.round(W * size / 100);
      ctx.font = `700 ${fs}px Inter, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const lines = text.split('\n').slice(0, 4);
      const y0 = pos === 'top' ? H * 0.18 : pos === 'middle' ? H * 0.5 - (lines.length - 1) * fs * 0.6 : H * 0.72 - (lines.length - 1) * fs * 1.2;
      lines.forEach((l, i) => {
        const y = y0 + i * fs * 1.2, w = ctx.measureText(l).width + fs * 0.8;
        ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(W / 2 - w / 2, y - fs * 0.62, w, fs * 1.24, fs * 0.3) : ctx.rect(W / 2 - w / 2, y - fs * 0.62, w, fs * 1.24); ctx.fill();
        ctx.fillStyle = '#111'; ctx.fillText(l, W / 2, y);
      });
    }
  }
  function drawPreview() {
    const v = vid.current, c = canvas.current; if (!v || !c || !v.videoWidth) return;
    c.width = 360; c.height = 640;
    drawFrame(c.getContext('2d'), v, c.width, c.height, { zoom: 1, dx: 0, dy: 0, bright: 1, sat: 1, hue: 0, contrast: 1 });
  }
  useEffect(drawPreview, [text, pos, size]); // eslint-disable-line

  async function renderCopy(i, mime) {
    const k = strength;
    const o = { speed: 1 + rnd(-0.012, 0.012) * k, zoom: 1 + rnd(0.01, 0.025) * k, dx: rnd(-0.006, 0.006) * k, dy: rnd(-0.006, 0.006) * k, bright: 1 + rnd(-0.02, 0.02) * k, sat: 1 + rnd(-0.03, 0.03) * k, hue: rnd(-2, 2) * k, contrast: 1 + rnd(-0.015, 0.015) * k };
    const v = document.createElement('video'); v.src = src; v.muted = false; v.playsInline = true; v.crossOrigin = 'anonymous';
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error('Vidéo illisible')); });
    const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
    const ac = new AudioContext(); const dest = ac.createMediaStreamDestination();
    const vs = ac.createMediaElementSource(v); const g1 = ac.createGain(); g1.gain.value = origVol / 100; vs.connect(g1).connect(dest);
    let ms = null;
    if (music) { const buf = await ac.decodeAudioData(await music.arrayBuffer()); ms = ac.createBufferSource(); ms.buffer = buf; ms.loop = true; const g2 = ac.createGain(); g2.gain.value = musicVol / 100; ms.connect(g2).connect(dest); }
    const stream = new MediaStream([...c.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
    const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    v.currentTime = start; await new Promise(r => (v.onseeked = r));
    v.playbackRate = o.speed;
    let raf; const loop = () => { drawFrame(ctx, v, W, H, o); if (v.currentTime >= end || v.ended) { stop(); return; } raf = requestAnimationFrame(loop); };
    let done; const finished = new Promise(r => (done = r));
    const stop = () => { cancelAnimationFrame(raf); v.pause(); if (rec.state !== 'inactive') rec.stop(); };
    rec.onstop = () => { ac.close(); done(); };
    rec.start(250); if (ms) ms.start(); await v.play(); loop();
    await finished;
    const blob = new Blob(chunks, { type: mime.split(';')[0] });
    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    return { url: URL.createObjectURL(blob), name: (file.name.replace(/\.[^.]+$/, '') || 'video') + '-copie' + (i + 1) + '.' + ext, size: blob.size };
  }

  async function run() {
    const mime = pickMime();
    if (!mime) { setBusy('Ton navigateur ne sait pas enregistrer de vidéo : utilise Chrome sur ordinateur.'); return; }
    outs.forEach(o => URL.revokeObjectURL(o.url)); setOuts([]);
    const res = [];
    try {
      for (let i = 0; i < copies; i++) {
        setBusy(`Copie ${i + 1} sur ${copies} en cours… (la vidéo est rejouée en temps réel, garde cet onglet ouvert)`);
        res.push(await renderCopy(i, mime)); setOuts([...res]);
      }
      setBusy('');
    } catch (e) { setBusy('Erreur : ' + e.message); }
  }

  return (
    <div className="stack">
      <div className="pagehead"><div><h1>Edit</h1><p className="muted">Une vidéo de ta créatrice devient plusieurs copies prêtes à poster : découpe, texte, musique, et de petites différences de vitesse, couleurs et cadrage sur chaque copie. Tout se fait sur ton ordinateur, rien n'est envoyé.</p></div></div>
      {!src ? (
        <label className="drop">
          <input type="file" accept="video/*" hidden onChange={e => load(e.target.files[0])} />
          <Icon name="upload" size={28} /><b>Choisis une vidéo</b><span className="muted">MP4 ou MOV, format vertical de préférence</span>
        </label>
      ) : (
        <div className="editor">
          <div className="epreview">
            <video ref={vid} src={src} controls playsInline onLoadedMetadata={onMeta} onSeeked={drawPreview} onTimeUpdate={() => vid.current.paused && drawPreview()} />
            <canvas ref={canvas} aria-label="Aperçu du texte" />
            <button className="btn ghost sm" onClick={() => { setSrc(''); setFile(null); }}>Changer de vidéo</button>
          </div>
          <div className="epanel">
            <section><h3>Couper la vidéo</h3>
              <div className="form2"><div><label htmlFor="st">Début (s)</label><input id="st" type="number" step="0.1" min="0" max={end} value={start} onChange={e => setStart(Math.max(0, +e.target.value))} /></div>
                <div><label htmlFor="en">Fin (s)</label><input id="en" type="number" step="0.1" min={start} max={dur} value={end} onChange={e => setEnd(Math.min(dur, +e.target.value))} /></div></div>
              <p className="muted small">Tu gardes {(end - start).toFixed(1).replace('.', ',')} s sur {dur.toFixed(1).replace('.', ',')} s.</p></section>
            <section><h3>Texte sur la vidéo</h3>
              <textarea rows="2" value={text} onChange={e => setText(e.target.value)} placeholder="Entrée pour revenir à la ligne" aria-label="Texte" />
              <div className="form2"><div><label htmlFor="ps">Position</label><select id="ps" value={pos} onChange={e => setPos(e.target.value)}><option value="top">En haut</option><option value="middle">Au milieu</option><option value="bottom">En bas</option></select></div>
                <div><label htmlFor="sz">Taille</label><input id="sz" type="range" min="4" max="10" value={size} onChange={e => setSize(+e.target.value)} /></div></div></section>
            <section><h3>Musique</h3>
              <label className="filebtn"><input type="file" accept="audio/*" hidden onChange={e => setMusic(e.target.files[0] || null)} /><Icon name="upload" />{music ? music.name : 'Ajouter un fichier audio'}</label>
              <p className="muted small">Pour un son tendance Instagram, la VA l'ajoute plutôt dans l'app au moment de poster : la portée est meilleure.</p>
              <label htmlFor="ov">Son d'origine : {origVol} %</label><input id="ov" type="range" min="0" max="100" value={origVol} onChange={e => setOrigVol(+e.target.value)} />
              {music && <><label htmlFor="mv">Musique : {musicVol} %</label><input id="mv" type="range" min="0" max="100" value={musicVol} onChange={e => setMusicVol(+e.target.value)} /></>}
            </section>
            <section><h3>Copies</h3>
              <div className="form2"><div><label htmlFor="nc">Nombre de copies</label><input id="nc" type="number" min="1" max="6" value={copies} onChange={e => setCopies(Math.min(6, Math.max(1, +e.target.value)))} /></div>
                <div><label htmlFor="vs">Différences entre copies</label><select id="vs" value={strength} onChange={e => setStrength(+e.target.value)}><option value="1">Très légères</option><option value="2">Légères</option><option value="3">Marquées</option></select></div></div>
              <p className="muted small">Sous-titres automatiques : arrivent avec la version serveur.</p>
            </section>
            <button className="btn primary full" disabled={!!busy && !busy.startsWith('Erreur') && !busy.startsWith('Ton')} onClick={run}><Icon name="film" />Créer {copies} copie(s)</button>
            {busy && <p className="formmsg" role="status">{busy}</p>}
            {outs.length > 0 && <div className="outs">{outs.map(o => <a key={o.url} className="btn" href={o.url} download={o.name}><Icon name="download" />{o.name} · {(o.size / 1e6).toFixed(1).replace('.', ',')} Mo</a>)}</div>}
          </div>
        </div>
      )}
      {!src && <Empty title="Astuce">Pour les Reels repérés dans le Radar, fais-les d'abord refaire par ta créatrice, puis passe sa vidéo ici pour en faire plusieurs copies.</Empty>}
    </div>
  );
}
