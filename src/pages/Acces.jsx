import React, { useEffect, useState, useCallback } from 'react';
import { sb, rows } from '../lib/sb.js';
import { Icon, Pill, useToast } from '../ui.jsx';

const ROLES = { owner: 'Propriétaire', manager: 'Manager', va: 'VA', chatter: 'Chatter', member: 'Membre' };

export default function Acces({ session }) {
  const [users, setUsers] = useState([]);
  const [team, setTeam] = useState([]);
  const [f, setF] = useState({ email: '', role: 'va', member_id: '' });
  const [toast, say] = useToast();
  const load = useCallback(async () => {
    try {
      const [u, t] = await Promise.all([rows(sb.from('app_users').select('*').order('created_at')), rows(sb.from('team_members').select('id,display_name,role').eq('status', 'active').order('display_name'))]);
      setUsers(u); setTeam(t);
    } catch (e) { say('Erreur : ' + e.message); }
  }, [say]);
  useEffect(() => { load(); }, [load]);
  async function add() {
    const email = f.email.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say('Email invalide.'); return; }
    const { error } = await sb.from('app_users').upsert({ email, role: f.role, member_id: f.member_id || null });
    if (error) say('Erreur : ' + error.message); else { say('Accès ajouté : elle ou il clique « Première connexion » avec cet email.'); setF({ email: '', role: 'va', member_id: '' }); load(); }
  }
  async function del(u) {
    if (u.email === session.user.email.toLowerCase()) { say('Tu ne peux pas retirer ton propre accès.'); return; }
    const { error } = await sb.from('app_users').delete().eq('email', u.email);
    if (error) say('Erreur : ' + error.message); else { say('Accès retiré.'); load(); }
  }
  return (
    <div className="stack">
      <div className="pagehead"><div><h1>Accès équipe</h1><p className="muted">Qui peut se connecter au CRM. Chaque personne crée son mot de passe avec « Première connexion ».</p></div></div>
      <section className="card">
        <div className="toolbar wrap"><input className="grow" type="email" placeholder="email du membre" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} aria-label="Email" />
          <select value={f.role} onChange={e => setF({ ...f, role: e.target.value })} aria-label="Rôle">{Object.entries(ROLES).filter(([k]) => k !== 'owner').map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <select value={f.member_id} onChange={e => setF({ ...f, member_id: e.target.value })} aria-label="Membre de l'équipe"><option value="">Lier à un membre…</option>{team.map(t => <option key={t.id} value={t.id}>{t.display_name}</option>)}</select>
          <button className="btn primary" onClick={add}><Icon name="plus" />Donner l'accès</button></div>
        <div className="table">
          <div className="tr th"><span>Email</span><span>Rôle</span><span>Membre</span><span /></div>
          {users.map(u => <div className="tr" key={u.email}><span><b>{u.email}</b></span><span><Pill c={u.role === 'owner' ? 'gold' : 'dark'}>{ROLES[u.role]}</Pill></span><span className="muted">{team.find(t => t.id === u.member_id)?.display_name || '—'}</span><span className="acts">{u.role !== 'owner' && <button className="iconbtn" title="Retirer l'accès" onClick={() => del(u)}><Icon name="trash" /></button>}</span></div>)}
        </div>
        <p className="muted small">Pour l'instant, tous les accès voient tout le CRM. Les droits par rôle arrivent avec les prochains modules.</p>
      </section>
      {toast}
    </div>
  );
}
