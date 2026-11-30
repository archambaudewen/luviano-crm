import React, { useState } from 'react';
import { sb } from '../lib/sb.js';

export default function Login() {
  const [mode, setMode] = useState('in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault(); setBusy(true); setMsg('');
    try {
      if (mode === 'in') {
        const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pw });
        if (error) throw error;
      } else if (mode === 'up') {
        if (pw.length < 8) throw new Error('Choisis un mot de passe d\'au moins 8 caractères.');
        const { data, error } = await sb.auth.signUp({ email: email.trim(), password: pw, options: { emailRedirectTo: location.origin } });
        if (error) throw error;
        if (!data.session) setMsg('Compte créé. Ouvre l\'email de confirmation que tu viens de recevoir, puis reviens te connecter.');
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin });
        if (error) throw error;
        setMsg('Si ce compte existe, un email pour changer le mot de passe vient de partir.');
      }
    } catch (err) {
      const m = err.message || '';
      setMsg(/Invalid login/i.test(m) ? 'Email ou mot de passe incorrect.' : /not confirmed/i.test(m) ? 'Confirme d\'abord ton adresse avec l\'email reçu.' : m);
    } finally { setBusy(false); }
  }

  return (
    <div className="login">
      <div className="loginart" aria-hidden="true">
        <svg viewBox="0 0 400 400"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8e2440" /><stop offset="1" stopColor="#3b0d18" /></linearGradient></defs>
          <path d="M70 360V190a130 130 0 0 1 260 0v170" fill="none" stroke="url(#g)" strokeWidth="46" strokeLinecap="round" />
          <path d="M140 360V200a60 60 0 0 1 120 0v160" fill="none" stroke="#c9a15a" strokeWidth="14" strokeLinecap="round" />
        </svg>
        <p>Toute l'agence au même endroit : créatrices, contenu, tendances, équipe.</p>
      </div>
      <form className="loginbox" onSubmit={submit}>
        <img src="/logo.svg" alt="" width="44" height="44" />
        <h1>{mode === 'in' ? 'Connexion' : mode === 'up' ? 'Créer mon mot de passe' : 'Mot de passe oublié'}</h1>
        <p className="muted">Luviano Agency · CRM</p>
        <label htmlFor="em">Email</label>
        <input id="em" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        {mode !== 'reset' && <>
          <label htmlFor="pw">Mot de passe</label>
          <input id="pw" type="password" autoComplete={mode === 'up' ? 'new-password' : 'current-password'} required value={pw} onChange={e => setPw(e.target.value)} />
        </>}
        <button className="btn primary full" disabled={busy}>{busy ? 'Un instant…' : mode === 'in' ? 'Se connecter' : mode === 'up' ? 'Créer mon accès' : 'Envoyer le lien'}</button>
        {msg && <p className="formmsg" role="status">{msg}</p>}
        <div className="loginlinks">
          {mode !== 'in' && <button type="button" className="link" onClick={() => setMode('in')}>J'ai déjà un accès</button>}
          {mode !== 'up' && <button type="button" className="link" onClick={() => setMode('up')}>Première connexion</button>}
          {mode !== 'reset' && <button type="button" className="link" onClick={() => setMode('reset')}>Mot de passe oublié</button>}
        </div>
      </form>
    </div>
  );
}
