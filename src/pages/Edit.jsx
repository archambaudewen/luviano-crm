import React, { useEffect, useRef, useState } from 'react';
import { sb, rows, copyText } from '../lib/sb.js';
import { Icon, Empty, useToast } from '../ui.jsx';

const pickMime = () => {
  const c = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  return c.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
};
const rnd = (a, b) => a + Math.random() * (b - a);
const fmtS = v => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',') + ' s';
const LANGS = [['french', 'Français'], ['english', 'Anglais'], ['spanish', 'Espagnol'], ['portuguese', 'Portugais']];

export default function Edit() {
  const [file, setFile] = useState(null);
  const [src, setSrc] = useState('');
  const [dur, setDur] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [strip, setStrip] = useState([]);
  const [text, setText] = useState('');
  const [pos, setPos] = useState('top');
  const [size, setSize] = useState(6);
  const [hideText, setHideText] = useState(false);
  const [hideZone, setHideZone] = useState('bottom');
  const [hideH, setHideH] = useState(18);
  const [subs, setSubs] = useState([]);
  const [subLang, setSubLang] = useState('french');
  const [subBusy, setSubBusy] = useState('');
  const [music, setMusic] = useState(null);
  const [musicVol, setMusicVol] = useState(70);
  const [origVol, setOrigVol] = useState(100);
  const [copies, setCopies] = useState(1);
  const [strength, setStrength] = useState(2);
  const [busy, setBusy] = useState('');
  const [outs, setOuts] = useState([]);
  const [playing, setPlaying] = useState(false);
  const [toast, say] = useToast();
  const vid = useRef(null);
  const canvas = useRef(null);
  const raf = useRef(0);
  const st = useRef({}); // valeurs à jour pour le dessin
  st.current = { text, pos, size, hideText, hideZone, hideH, subs, start };

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); outs.forEach(o => URL.revokeObjectURL(o.url)); cancelAnimationFrame(raf.current); }, []); // eslint-disable-line
  // Vidéo envoyée depuis la Library ou le Radar
  useEffect(() => {
    const raw = sessionStorage.getItem('edit_src'); if (!raw) return;
    sessionStorage.removeItem('edit_src');
    (async () => {
      try {
        const o = JSON.parse(raw); setBusy('Chargement de la vidéo…');
        const r = await fetch(o.url); if (!r.ok) throw new Error('fichier introuvable');
        const b = await r.blob(); load(new File([b], o.name || 'video.mp4', { type: b.type || 'video/mp4' }));
        if (o.copies) setCopies(o.copies);
        setBusy('');
      } catch (e) { setBusy('Impossible de charger la vidéo : ' + e.message); }
    })();
  }, []); // eslint-disable-line

  function load(f) {
    if (!f) return;
    if (src) URL.revokeObjectURL(src);
    setFile(f); setSrc(URL.createObjectURL(f)); setOuts([]); setSubs([]); setStrip([]);
  }
  async function onMeta() {
    const d = vid.current.duration || 0; setDur(d); setStart(0); setEnd(Math.round(d * 10) / 10); drawPreview();
    // vignettes du découpage
    try {
      const v = document.createElement('video'); v.src = src; v.muted = true; v.playsInline = true;
      await new Promise(r => (v.onloadeddata = r));
      const c = document.createElement('canvas'); c.width = 54; c.height = 96; const x = c.getContext('2d'); const out = [];
      for (let i = 0; i < 10; i++) {
        v.currentTime = Math.min(d - 0.05, (d / 10) * i + 0.05); await new Promise(r => (v.onseeked = r));
        const s = Math.max(c.width / v.videoWidth, c.height / v.videoHeight); x.drawImage(v, (c.width - v.videoWidth * s) / 2, (c.height - v.videoHeight * s) / 2, v.videoWidth * s, v.videoHeight * s);
        out.push(c.toDataURL('image/jpeg', 0.6));
      }
      setStrip(out);
    } catch { /* pas grave */ }
  }

  function drawFrame(ctx, v, W, H, o, t) {
    const S = st.current;
    const vw = v.videoWidth, vh = v.videoHeight;
    const scale = Math.max(W / vw, H / vh) * o.zoom;
    const dw = vw * scale, dh = vh * scale;
    ctx.filter = `brightness(${o.bright}) saturate(${o.sat}) hue-rotate(${o.hue}deg) contrast(${o.contrast})`;
    ctx.drawImage(v, (W - dw) / 2 + o.dx * W, (H - dh) / 2 + o.dy * H, dw, dh);
    ctx.filter = 'none';
    if (S.hideText) {
      // Floute la bande où se trouve l'ancien texte
      const h = H * S.hideH / 100, y = S.hideZone === 'top' ? H * 0.06 : S.hideZone === 'middle' ? H / 2 - h / 2 : H * 0.94 - h;
      const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = Math.max(1, Math.round(h));
      tmp.getContext('2d').drawImage(ctx.canvas, 0, y, W, h, 0, 0, W, h);
      ctx.save(); ctx.filter = 'blur(' + Math.round(W / 22) + 'px)'; ctx.drawImage(tmp, 0, y - 0.5, W, h + 1); ctx.restore(); ctx.filter = 'none';
    }
    if (S.text.trim()) {
      const fs = Math.round(W * S.size / 100);
      ctx.font = `700 ${fs}px Inter, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const lines = S.text.split('\n').slice(0, 4);
      const y0 = S.pos === 'top' ? H * 0.18 : S.pos === 'middle' ? H * 0.5 - (lines.length - 1) * fs * 0.6 : H * 0.72 - (lines.length - 1) * fs * 1.2;
      lines.forEach((l, i) => {
        const y = y0 + i * fs * 1.2, w = ctx.measureText(l).width + fs * 0.8;
        ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(W / 2 - w / 2, y - fs * 0.62, w, fs * 1.24, fs * 0.3) : ctx.rect(W / 2 - w / 2, y - fs * 0.62, w, fs * 1.24); ctx.fill();
        ctx.fillStyle = '#111'; ctx.fillText(l, W / 2, y);
      });
    }
    const cur = S.subs.find(s => t >= s.from && t < s.to);
    if (cur && cur.text.trim()) {
      const fs = Math.round(W * 0.055);
      ctx.font = `800 ${fs}px Inter, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const words = cur.text.trim().split(/\s+/); const lines = []; let l = '';
      for (const w of words) { const n = l ? l + ' ' + w : w; if (ctx.measureText(n).width > W * 0.84 && l) { lines.push(l); l = w; } else l = n; }
      if (l) lines.push(l);
      lines.slice(0, 3).forEach((ln, i) => { const y = H * 0.8 + i * fs * 1.15; ctx.lineWidth = fs * 0.18; ctx.strokeStyle = '#000'; ctx.strokeText(ln, W / 2, y); ctx.fillStyle = '#fff'; ctx.fillText(ln, W / 2, y); });
    }
  }
  function drawPreview() {
    const v = vid.current, c = canvas.current; if (!v || !c || !v.videoWidth) return;
    c.width = 360; c.height = 640;
    drawFrame(c.getContext('2d'), v, c.width, c.height, { zoom: 1, dx: 0, dy: 0, bright: 1, sat: 1, hue: 0, contrast: 1 }, v.currentTime);
  }
  useEffect(drawPreview, [text, pos, size, hideText, hideZone, hideH, subs]); // eslint-disable-line

  function playPreview() {
    const v = vid.current; if (!v) return;
    if (!v.paused) { v.pause(); return; }
    if (v.currentTime < start || v.currentTime >= end) v.currentTime = start;
    v.play();
  }
  function onPlay() {
    setPlaying(true);
    const loop = () => { const v = vid.current; if (!v) return; drawPreview(); if (v.currentTime >= end) { v.pause(); return; } if (!v.paused) raf.current = requestAnimationFrame(loop); };
    loop();
  }

  async function makeSubs() {
    if (!file) return;
    try {
      setSubBusy('Lecture du son…');
      const ac = new AudioContext({ sampleRate: 16000 });
      const buf = await ac.decodeAudioData(await file.arrayBuffer()); ac.close();
      const a = buf.getChannelData(0).slice(Math.floor(start * 16000), Math.floor(end * 16000));
      setSubBusy('Chargement de l\'IA (la première fois, environ 40 Mo à télécharger)…');
      const url = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3';
      const { pipeline } = await import(/* @vite-ignore */ url);
      const asr = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny');
      setSubBusy('Écoute en cours… (garde l\'onglet ouvert)');
      const out = await asr(a, { language: subLang, task: 'transcribe', return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 });
      const list = (out.chunks || [{ timestamp: [0, end - start], text: out.text }]).filter(c => c.text && c.text.trim()).map(c => ({ from: start + (c.timestamp[0] || 0), to: start + (c.timestamp[1] ?? (end - start)), text: c.text.trim() }));
      setSubs(list); setSubBusy(list.length ? '' : 'Aucune parole détectée.');
    } catch (e) { setSubBusy('Sous-titres impossibles : ' + (e.message || e)); }
  }

  async function renderCopy(i, mime) {
    const k = strength, one = copies === 1;
    const o = one ? { speed: 1, zoom: 1, dx: 0, dy: 0, bright: 1, sat: 1, hue: 0, contrast: 1 } : { speed: 1 + rnd(-0.012, 0.012) * k, zoom: 1 + rnd(0.01, 0.025) * k, dx: rnd(-0.006, 0.006) * k, dy: rnd(-0.006, 0.006) * k, bright: 1 + rnd(-0.02, 0.02) * k, sat: 1 + rnd(-0.03, 0.03) * k, hue: rnd(-2, 2) * k, contrast: 1 + rnd(-0.015, 0.015) * k };
    const v = document.createElement('video'); v.src = src; v.muted = false; v.playsInline = true;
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
    let rf; const loop = () => { drawFrame(ctx, v, W, H, o, v.currentTime); if (v.currentTime >= end || v.ended) { stop(); return; } rf = requestAnimationFrame(loop); };
    let done; const finished = new Promise(r => (done = r));
    const stop = () => { cancelAnimationFrame(rf); v.pause(); if (rec.state !== 'inactive') rec.stop(); };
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

  const pct = v => (dur ? (v / dur) * 100 : 0);
  return (
    <div className="stack">
      <div className="pagehead"><div><h1>Edit</h1><p className="muted">Le reel reçu reste intact. Vitesse, couleurs et cadrage changent à peine sur chaque copie. Tout se fait sur ton ordinateur : rien n'est envoyé.</p></div></div>
      {!src ? (
        <>
          <label className="drop">
            <input type="file" accept="video/*" hidden onChange={e => load(e.target.files[0])} />
            <Icon name="upload" size={28} /><b>Choisis une vidéo</b><span className="muted">MP4 ou MOV, format vertical de préférence. Ou ouvre une vidéo depuis la Library → « Éditer des copies ».</span>
          </label>
          {busy && <p className="formmsg" role="status">{busy}</p>}
        </>
      ) : (
        <div className="editor">
          <div className="epreview">
            <div className="estage">
              <video ref={vid} src={src} playsInline onLoadedMetadata={onMeta} onSeeked={drawPreview} onPlay={onPlay} onPause={() => { setPlaying(false); drawPreview(); }} onTimeUpdate={() => vid.current?.paused && drawPreview()} />
              <canvas ref={canvas} aria-label="Aperçu" />
            </div>
            <div className="toolbar"><button className="iconbtn" title="Revenir au début" onClick={() => { vid.current.currentTime = start; }}><Icon name="redo" /></button><button className="btn sm grow" onClick={playPreview}><Icon name="play" />{playing ? 'Pause' : 'Lire l\'aperçu'}</button><button className="iconbtn" title="Plein écran" onClick={() => canvas.current?.requestFullscreen?.()}><Icon name="external" /></button></div>
            <button className="btn ghost sm" onClick={() => { setSrc(''); setFile(null); }}>Changer de vidéo</button>
          </div>
          <div className="epanel">
            <Music music={music} setMusic={setMusic} musicVol={musicVol} setMusicVol={setMusicVol} origVol={origVol} setOrigVol={setOrigVol} say={say} />
            <section><h3>Sous-titres</h3>
              <p className="muted small">Une IA gratuite écoute ce qu'elle dit et écrit les lignes. Tu les corriges ensuite. Elle tourne sur ton ordinateur.</p>
              <div className="toolbar"><select value={subLang} onChange={e => setSubLang(e.target.value)} aria-label="Langue">{LANGS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><button className="btn" disabled={!!subBusy && !/impossible|Aucune/.test(subBusy)} onClick={makeSubs}><Icon name="text" />Créer les sous-titres</button>{subs.length > 0 && <button className="btn ghost sm" onClick={() => setSubs([])}>Retirer</button>}</div>
              {subBusy && <p className="formmsg" role="status">{subBusy}</p>}
              {subs.length > 0 && <div className="sublist">{subs.map((s, i) => <div key={i} className="subrow"><small className="muted">{fmtS(s.from)}</small><input value={s.text} aria-label={'Sous-titre ' + (i + 1)} onChange={e => setSubs(x => x.map((y, j) => j === i ? { ...y, text: e.target.value } : y))} /></div>)}</div>}
            </section>
            <section><h3>Couper la vidéo</h3>
              <p className="muted small">Tire les poignées pour garder le début ou la fin que tu veux.</p>
              <div className="trim">
                <div className="tstrip">{strip.map((u, i) => <img key={i} src={u} alt="" />)}</div>
                <div className="tkeep" style={{ left: pct(start) + '%', width: pct(end - start) + '%' }} />
                <input type="range" aria-label="Début" min="0" max={dur} step="0.1" value={start} onChange={e => { const v = Math.min(+e.target.value, end - 0.5); setStart(Math.max(0, v)); if (vid.current) vid.current.currentTime = Math.max(0, v); }} />
                <input type="range" aria-label="Fin" min="0" max={dur} step="0.1" value={end} onChange={e => { const v = Math.max(+e.target.value, start + 0.5); setEnd(Math.min(dur, v)); if (vid.current) vid.current.currentTime = Math.min(dur, v) - 0.05; }} />
              </div>
              <p className="small">Tu gardes {fmtS(end - start)}, de {fmtS(start)} à {fmtS(end)}.</p></section>
            <section><h3>Texte déjà sur la vidéo</h3>
              <div className="seg"><button className={!hideText ? 'on' : ''} onClick={() => setHideText(false)}>Le garder</button><button className={hideText ? 'on' : ''} onClick={() => setHideText(true)}>L'enlever</button></div>
              {hideText && <div className="form2"><div><label htmlFor="hz">Où il est</label><select id="hz" value={hideZone} onChange={e => setHideZone(e.target.value)}><option value="top">En haut</option><option value="middle">Au milieu</option><option value="bottom">En bas</option></select></div><div><label htmlFor="hh">Hauteur de la zone : {hideH} %</label><input id="hh" type="range" min="6" max="40" value={hideH} onChange={e => setHideH(+e.target.value)} /></div></div>}
              {hideText && <p className="muted small">La zone est floutée. Ajuste-la sur l'aperçu pour couvrir tout l'ancien texte.</p>}</section>
            <section><h3>Nouveau texte</h3>
              <textarea rows="2" value={text} onChange={e => setText(e.target.value)} placeholder="Entrée pour revenir à la ligne" aria-label="Nouveau texte" />
              <div className="form2"><div><label htmlFor="ps">Position</label><select id="ps" value={pos} onChange={e => setPos(e.target.value)}><option value="top">En haut</option><option value="middle">Au milieu</option><option value="bottom">En bas</option></select></div>
                <div><label htmlFor="sz">Taille</label><input id="sz" type="range" min="4" max="10" value={size} onChange={e => setSize(+e.target.value)} /></div></div></section>
            <section><h3>Copies</h3>
              <div className="seg"><button className={copies === 1 ? 'on' : ''} onClick={() => setCopies(1)}>Classique · 1 copie</button><button className={copies > 1 ? 'on' : ''} onClick={() => setCopies(c => (c > 1 ? c : 5))}>Masse · plusieurs copies</button></div>
              {copies > 1 && <div className="form2"><div><label htmlFor="nc">Nombre de copies</label><input id="nc" type="number" min="2" max="10" value={copies} onChange={e => setCopies(Math.min(10, Math.max(2, +e.target.value)))} /></div>
                <div><label htmlFor="vs">Différences entre copies</label><select id="vs" value={strength} onChange={e => setStrength(+e.target.value)}><option value="1">Très légères</option><option value="2">Légères</option><option value="3">Marquées</option></select></div></div>}
            </section>
            <button className="btn primary full" disabled={!!busy && !busy.startsWith('Erreur') && !busy.startsWith('Ton')} onClick={run}><Icon name="film" />Créer {copies > 1 ? copies + ' copies' : 'la copie'}</button>
            {busy && <p className="formmsg" role="status">{busy}</p>}
            {outs.length > 0 && <div className="outs">{outs.map(o => <a key={o.url} className="btn" href={o.url} download={o.name}><Icon name="download" />{o.name} · {(o.size / 1e6).toFixed(1).replace('.', ',')} Mo</a>)}</div>}
          </div>
        </div>
      )}
      {!src && !busy && <Empty title="Astuce">Pour les Reels repérés dans le Radar, fais-les d'abord refaire par ta créatrice. Quand tu marques sa vidéo « Reçu » avec le fichier, elle arrive dans la Library : ouvre-la et clique « Éditer des copies ».</Empty>}
      {toast}
    </div>
  );
}

/* Musique : les sons du moment à mettre dans l'app au moment de poster, ou ton propre fichier dans la vidéo */
function Music({ music, setMusic, musicVol, setMusicVol, origVol, setOrigVol, say }) {
  const [tab, setTab] = useState('trends');
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const [note, setNote] = useState('');
  const audio = useRef(null);
  useEffect(() => {
    let off = false; setList(null); setNote('');
    (async () => {
      try {
        if (tab === 'trends') {
          const t = await rows(sb.from('trends').select('title,description,how_to_use,example_url,platform,kind').eq('kind', 'sound').in('status', ['new', 'used']).order('captured_on', { ascending: false }).limit(40));
          const l = t.map(x => ({ title: x.title, artist: x.description || '', url: x.example_url }));
          if (!off) { setList(l); if (!l.length) setNote('Aucun son tendance relevé. Ajoute-les dans Calendrier et briefs → Tendances (type « son »).'); }
        } else if (tab === 'fr' || tab === 'world') {
          const r = await fetch(`https://rss.applemarketingtools.com/api/v2/${tab === 'fr' ? 'fr' : 'us'}/music/most-played/25/songs.json`);
          const j = await r.json();
          if (!off) setList((j.feed?.results || []).map(x => ({ title: x.name, artist: x.artistName, art: x.artworkUrl100, url: x.url })));
        } else setList([]);
      } catch { if (!off) { setList([]); setNote('Classement indisponible pour le moment.'); } }
    })();
    return () => { off = true; };
  }, [tab]);
  async function search() {
    if (!q.trim()) return; setTab('search'); setList(null);
    try {
      const r = await fetch('https://itunes.apple.com/search?media=music&entity=song&limit=20&country=FR&term=' + encodeURIComponent(q.trim()));
      const j = await r.json();
      setList((j.results || []).map(x => ({ title: x.trackName, artist: x.artistName, art: x.artworkUrl60, preview: x.previewUrl, url: x.trackViewUrl })));
    } catch { setList([]); setNote('Recherche indisponible pour le moment.'); }
  }
  async function copyName(m) { say((await copyText(m.title + (m.artist ? ' · ' + m.artist : ''))) ? 'Nom du son copié : la VA le cherche dans Instagram au moment de poster.' : 'Copie impossible.'); }
  function play(m) { if (!m.preview) return; if (audio.current) audio.current.pause(); audio.current = new Audio(m.preview); audio.current.play().catch(() => {}); }
  return (
    <section><h3>Musique</h3>
      <p className="muted small">Pour un son tendance, la VA l'ajoute dans Instagram au moment de poster : c'est ce qui donne la portée, et le son reste sous licence. Copie son nom ici. Ton propre fichier audio, lui, peut entrer dans la vidéo.</p>
      <div className="toolbar wrap"><div className="seg">{[['trends', 'Tendances Instagram'], ['fr', 'Top France'], ['world', 'Top Monde']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
        <input className="grow" placeholder="Chercher un son" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && search()} aria-label="Chercher un son" /><button className="iconbtn" onClick={search} aria-label="Chercher"><Icon name="music" /></button></div>
      {note && <p className="muted small">{note}</p>}
      {list === null ? <p className="muted small">Chargement…</p> : list.length > 0 && <ul className="songs">{list.slice(0, 12).map((m, i) => <li key={i}>{m.art ? <img src={m.art} alt="" /> : <span className="songic"><Icon name="music" size={14} /></span>}<span className="grow"><b>{m.title}</b><small className="muted">{m.artist}</small></span>{m.preview && <button className="iconbtn" title="Écouter 30 s" onClick={() => play(m)}><Icon name="play" size={14} /></button>}<button className="btn sm ghost" onClick={() => copyName(m)}><Icon name="copy" size={14} />Copier</button></li>)}</ul>}
      <label className="filebtn"><input type="file" accept="audio/*" hidden onChange={e => setMusic(e.target.files[0] || null)} /><Icon name="upload" />{music ? music.name : 'Mettre mon propre fichier audio dans la vidéo'}</label>
      <label htmlFor="ov">Son d'origine : {origVol} %</label><input id="ov" type="range" min="0" max="100" value={origVol} onChange={e => setOrigVol(+e.target.value)} />
      {music && <><label htmlFor="mv">Musique : {musicVol} %</label><input id="mv" type="range" min="0" max="100" value={musicVol} onChange={e => setMusicVol(+e.target.value)} /></>}
    </section>
  );
}
