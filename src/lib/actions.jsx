import React, { useEffect, useState } from 'react';
import { sb, today, copyText, ago } from './sb.js';
import { Icon } from '../ui.jsx';
import { useAgents, Avatar } from './agents.jsx';

/*
  Boutons IA de chaque page, repris du cockpit.
  Chaque action : agent, libellé, champs à remplir, données du CRM à lire, consigne.
  m = nom de la créatrice choisie (ou toutes), f = champs saisis.
*/
const ROLES = [['chatter', 'Chatteur'], ['va', 'VA'], ['manager', 'Manager']];
const LANG = [['français', 'Français'], ['anglais', 'Anglais']];
const MODEL = { k: 'model', l: 'Créatrice', type: 'model' };
const MODEL_ALL = { k: 'model', l: 'Créatrice', type: 'model', all: true };

export const ACTIONS = {
  dashboard: [
    { id: 'briefing', a: 'victor', l: 'Préparer le briefing du jour', d: 'Chiffres d\'hier, alertes, les 3 décisions du jour.', data: ['pnl', 'stats', 'tasks', 'requests'], p: () => 'Prépare mon briefing du jour : 1) les chiffres clés (mois en cours, hier, rythme vers l\'objectif), 2) les alertes (créatrice en baisse, contenu en retard, chiffres non saisis), 3) les 3 décisions ou actions les plus rentables aujourd\'hui, chacune avec le premier geste concret. Court et chiffré.' },
    { id: 'forecast', a: 'max', l: 'Prévision vers 200 k', d: 'Où on va ce mois-ci et ce qu\'il faut pour accélérer.', data: ['pnl', 'stats', 'payouts'], p: () => 'Fais la prévision : fin de mois probable (fourchette), trajectoire vers 200 000 $ par mois, écart, et les 3 leviers chiffrés qui rapprochent le plus vite (nouvelles créatrices, trafic, conversion, prix). Dis quelles données manquent pour être plus précis.' }
  ],
  journee: [
    { id: 'plan', a: 'theo', l: 'Construire ma journée', d: '3 priorités, le reste en ordre, sans surcharge.', data: ['plan', 'tasks'], fields: [{ k: 'ctx', l: 'Ce qui se passe aujourd\'hui (facultatif)', type: 'textarea', ph: 'ex. salle à 15 h, call à 18 h, peu d\'énergie' }], p: f => 'Construis ma journée : les 3 priorités qui rapportent le plus (avec pourquoi en une ligne), puis l\'ordre conseillé du reste, des créneaux réalistes et ce que je peux laisser tomber.' + (f.ctx ? '\nContexte : ' + f.ctx : ''), canAdd: true },
    { id: 'soir', a: 'theo', l: 'Bilan du soir', d: 'Ce qui est fait, ce qui glisse, la première action de demain.', data: ['plan'], fields: [{ k: 'ctx', l: 'Comment s\'est passée ta journée ?', type: 'textarea' }], p: f => 'Fais mon bilan du soir, franc et sans culpabiliser : ce qui est fait, ce qui glisse et pourquoi, une leçon, et la toute première action de demain matin.' + (f.ctx ? '\nMon ressenti : ' + f.ctx : '') }
  ],
  recrutement: [
    { id: 'approche', a: 'lea', l: 'Rédiger l\'approche', d: 'Un message privé personnalisé pour une créatrice.', data: ['recruits'], fields: [{ k: 'who', l: 'Pseudo ou lien du profil', type: 'text' }, { k: 'info', l: 'Ce que tu sais d\'elle', type: 'textarea', ph: 'niche, abonnés, plateforme, a-t-elle une agence…' }, { k: 'lang', l: 'Langue', type: 'select', opts: LANG }], p: f => `Écris en ${f.lang || 'français'} un message privé d'approche pour la créatrice ${f.who || ''}. Court (3 à 4 phrases), personnalisé sur un détail réel de son profil, sans parler d'argent ni de chiffres promis, qui donne envie de répondre. Donne 2 versions avec un angle différent.\nInfos : ${f.info || '—'}` },
    { id: 'reponse', a: 'lea', l: 'Répondre à une créatrice', d: 'Colle l\'échange, Léa propose 3 réponses.', fields: [{ k: 'conv', l: 'L\'échange complet', type: 'textarea', rows: 8 }], p: f => 'Lis cet échange avec une créatrice que je veux recruter et propose 3 réponses différentes (rassurer, approfondir, proposer un appel), prêtes à copier, dans sa langue. Signale ce qui doit m\'alerter.\nÉchange :\n' + (f.conv || '') },
    { id: 'score', a: 'lea', l: 'Noter une créatrice', d: 'Potentiel sur 100 pour une gestion complète.', fields: [{ k: 'info', l: 'Profil (abonnés, engagement, plateforme, prix, agence…)', type: 'textarea' }], p: f => 'Note de 0 à 100 le potentiel de cette créatrice pour une gestion complète à 50 %, avec 3 raisons, les risques et la prochaine action.\nProfil : ' + (f.info || '') }
  ],
  creatrices: [
    { id: 'point', a: 'clara', l: 'Préparer le point', d: 'Les sujets à aborder avec elle et les questions à poser.', data: ['talent', 'requests', 'stats'], fields: [MODEL], useModel: true, p: (f, m) => `Prépare mon point avec ${m} : où elle en est (chiffres, contenu, humeur), ce qu'il faut la féliciter, les 3 sujets à aborder, les questions à poser, et l'objectif du prochain mois. Ton chaleureux et professionnel.` },
    { id: 'risques', a: 'clara', l: 'Repérer les risques', d: 'Qui risque de décrocher ou de partir.', data: ['talent', 'requests', 'stats'], p: () => 'Classe les créatrices de la plus à la moins à risque (départ, baisse de motivation, retard de contenu, contrat), avec le signe qui t\'alerte et l\'action à faire cette semaine pour chacune.' },
    { id: 'position', a: 'maya', l: 'Positionnement marketing', d: 'Niche, promesse, piliers de contenu.', fields: [MODEL], useModel: true, data: ['accounts'], p: (f, m) => `Propose le positionnement de ${m} pour maximiser ses abonnés et ses ventes : la niche précise, la promesse en une phrase, le public, 4 piliers de contenu, le ton, et 5 idées de Reels qui collent à ce positionnement.` }
  ],
  fiches: [
    { id: 'scripts', a: 'leo', l: 'Générer 5 scripts PPV', d: 'Pour vendre un contenu, dans sa façon d\'écrire.', data: ['sheets'], fields: [MODEL, { k: 'theme', l: 'Ce qu\'on vend', type: 'text', ph: 'ex. vidéo douche 3 min à 25 $' }], useModel: true, p: (f, m) => `Écris 5 scripts PPV différents pour vendre « ${f.theme || 'un contenu'} » de ${m}, dans la langue de ses fans et dans sa façon d'écrire (voir sa fiche chatting). Chaque script = teaser, montée, message de vente avec le prix, relance si pas d'achat. Respecte ses limites.` },
    { id: 'copilot', a: 'leo', l: 'Proposer 3 réponses à un fan', d: 'Colle la conversation, Léo propose quoi répondre.', data: ['sheets'], fields: [MODEL, { k: 'conv', l: 'La conversation avec le fan', type: 'textarea', rows: 8 }], useModel: true, p: (f, m) => `Voici une conversation entre ${m} et un fan. Propose 3 réponses différentes prêtes à copier (relancer, vendre, fidéliser), dans sa façon d'écrire, en respectant ses limites. Jamais de promesse de rencontre.\n${f.conv || ''}` },
    { id: 'coach', a: 'leo', l: 'Analyser une conversation', d: 'Ce qui a marché, ce qui a coûté une vente.', data: ['sheets'], fields: [{ k: 'conv', l: 'La conversation', type: 'textarea', rows: 8 }], p: f => 'Analyse cette conversation de chatting comme un coach : ce qui a bien marché, les erreurs qui ont coûté une vente, et ce que le chatteur aurait dû écrire à 3 moments clés.\n' + (f.conv || '') }
  ],
  contenu: [
    { id: 'semaine', a: 'maya', l: 'Planifier la semaine de contenu', d: 'Reels et posts jour par jour, dans sa niche.', data: ['calendar', 'trends', 'refreels'], fields: [MODEL], useModel: true, p: (f, m) => `Planifie 7 jours de contenu marketing pour ${m} à partir du ${today()} : pour chaque jour, le Reel (idée, accroche à l'écran, durée, son conseillé), la story et l'heure de publication selon son public. Appuie-toi sur sa niche et les tendances.`, canAdd: true },
    { id: 'reels', a: 'maya', l: '10 idées de Reels', d: 'Dans sa niche, faciles à tourner.', data: ['trends', 'refreels'], fields: [MODEL], useModel: true, p: (f, m) => `Donne 10 idées de Reels pour ${m}, faciles à tourner seule avec un téléphone, chacune avec l'accroche écrite à l'écran, le plan à filmer et la durée.` }
  ],
  calendrier: 'contenu', batches: 'contenu', stats: 'finance',
  fans: [
    { id: 'relance', a: 'eva', l: 'Plan de relance des gros acheteurs', d: 'Un message pour chaque fan important qui ne dépense plus.', data: ['fans', 'sheets'], fields: [MODEL], useModel: true, p: (f, m) => `Pour les fans de ${m} classés gros acheteurs, VIP ou à risque, et surtout ceux qui n'ont rien acheté depuis 14 jours : propose pour chacun un message de relance personnalisé (d'après ce qu'il aime), en anglais, dans la façon d'écrire de ${m}, et le contenu ou le prix à proposer. Jamais de promesse de rencontre.` },
    { id: 'segments', a: 'eva', l: 'Analyse des fans', d: 'Qui rapporte, qui décroche, quoi faire.', data: ['fans'], p: () => 'Analyse les fans suivis : concentration du chiffre (qui pèse le plus), fans qui décrochent, nouveaux à convertir, et les 5 actions de la semaine pour augmenter le chiffre par fan.' }
  ],
  trends: [{ id: 'tendances', a: 'iris', l: 'Tendances à exploiter', d: 'Les sons et formats à utiliser cette semaine.', data: ['trends', 'refreels'], p: () => 'Dis-moi les 5 tendances à exploiter cette semaine (son, format ou accroche), pour quelle créatrice chacune, et comment la tourner en une phrase. Appuie-toi sur les vidéos qui cartonnent chez les comptes suivis.' }],
  radar: 'trends',
  trafic: [
    { id: 'campagne', a: 'hugo', l: 'Plan de trafic sur 30 jours', d: 'Objectif, plateformes, rythme, chiffres à suivre.', data: ['accounts', 'steps', 'links'], fields: [MODEL], useModel: true, p: (f, m) => `Construis le plan de trafic de 30 jours pour ${m} : objectif chiffré (abonnés), plateformes dans l'ordre de lancement, rythme de publication, tâches par semaine, chiffres à suivre. Respecte les règles de l'agence (jamais relier Facebook et Instagram, pas de lien OnlyFans sur YouTube et Facebook).` },
    { id: 'revue', a: 'hugo', l: 'Revue du trafic', d: 'Quelle source ramène des abonnés, quoi couper.', data: ['links', 'accounts', 'steps'], p: () => 'Fais la revue du trafic : ce qui ramène des abonnés et des acheteurs, ce qui ne marche pas, les étapes de lancement en retard, et les 3 actions de la semaine.' }
  ],
  daily: 'trafic',
  customs: [
    { id: 'bio', a: 'eva', l: 'Réécrire la bio de la page', d: 'Pour mieux convertir les visiteurs.', data: ['pages', 'sheets'], fields: [MODEL], useModel: true, p: (f, m) => `Réécris la bio de la page payante de ${m} pour mieux convertir les visiteurs en abonnés : 3 versions, dans la langue de ses fans, avec le prix et la promesse. Dis pourquoi chacune convertit.` },
    { id: 'richel', a: 'eva', l: 'Consignes du jour pour Richel', d: 'Messages de masse, PPV, relances, en anglais.', data: ['pages', 'stats', 'customs', 'sheets'], fields: [MODEL], useModel: true, p: (f, m) => `Écris en anglais les consignes du jour pour Richel (manageuse chatting) pour la page de ${m} : message de masse à envoyer, PPV à pousser et à quel prix, relances des abonnés qui n'ont jamais acheté, relance des expirés. Court et précis.` },
    { id: 'audit', a: 'eva', l: 'Audit de conversion', d: 'Visiteurs → abonnés → acheteurs : où ça bloque.', data: ['pages', 'stats', 'customs'], fields: [MODEL], useModel: true, p: (f, m) => `Fais l'audit de conversion de la page de ${m} : où ça bloque (abonnements, premier achat, panier moyen, rétention), avec les chiffres, et les 5 changements à faire par ordre d'impact.` }
  ],
  saisie: 'customs',
  equipe: [
    { id: 'analyse', a: 'nora', l: 'Analyse de l\'équipe', d: 'Qui récompenser, qui coacher, sur quoi.', data: ['team', 'shifts'], p: () => 'Analyse l\'équipe sur 30 jours : qui récompenser et pourquoi, qui coacher et sur quoi, les trous dans le planning, et les 3 actions de la semaine.' },
    { id: 'shifts', a: 'nora', l: 'Proposer les shifts de la semaine', d: 'Couvrir les heures où les fans achètent.', data: ['team', 'shifts'], p: () => 'Propose les shifts de la semaine prochaine : qui sur quelle créatrice, à quelles heures (heure de Saïgon et heure des fans), pour couvrir les heures où ils achètent le plus, sans surcharger personne.' },
    { id: 'annonce', a: 'nora', l: 'Annonce de recrutement', d: 'Chatteur, VA ou manager.', fields: [{ k: 'role', l: 'Poste', type: 'select', opts: ROLES }, { k: 'lang', l: 'Langue', type: 'select', opts: LANG }], p: f => `Rédige en ${f.lang || 'anglais'} une annonce de recrutement pour un poste de ${(ROLES.find(r => r[0] === f.role) || ROLES[0])[1]} dans une agence de management de créatrices de contenu adulte : missions, profil, rémunération à compléter, test d'entrée, comment postuler. Prête à publier sur un groupe Facebook ou OnlineJobs.` },
    { id: 'candidat', a: 'nora', l: 'Évaluer un candidat', d: 'Colle ses réponses, Nora donne son avis.', fields: [{ k: 'role', l: 'Poste', type: 'select', opts: ROLES }, { k: 'rep', l: 'Ses réponses', type: 'textarea', rows: 8 }], p: f => `Évalue les réponses de ce candidat au poste de ${(ROLES.find(r => r[0] === f.role) || ROLES[0])[1]} : note sur 10, points forts, points faibles, signaux d'alerte, et décision conseillée (essai ou non).\n${f.rep || ''}` },
    { id: 'sop', a: 'nora', l: 'Rédiger une procédure', d: 'Une SOP courte, étape par étape.', data: ['sops'], fields: [{ k: 'sujet', l: 'Sujet', type: 'text', ph: 'ex. passation de shift entre chatteurs' }], p: f => `Rédige une procédure courte et actionnable sur « ${f.sujet || ''} » : étapes numérotées, qui fait quoi, quand, les erreurs à éviter, et comment vérifier que c'est bien fait.` },
    { id: 'sopq', a: 'nora', l: 'Question sur les procédures', d: 'Réponse tirée des procédures de l\'agence.', data: ['sops'], fields: [{ k: 'q', l: 'Question', type: 'textarea' }], p: f => 'Réponds court et concret (étapes numérotées), uniquement à partir des procédures de l\'agence, à cette question : ' + (f.q || '') + '. Si la procédure n\'existe pas, dis-le.' }
  ],
  finance: [
    { id: 'analyse', a: 'max', l: 'Analyse financière', d: 'Marges, coûts, commissions à encaisser.', data: ['pnl', 'model_pnl', 'payouts', 'costs'], p: () => 'Fais l\'analyse financière : chiffre, marge, coûts qui pèsent trop, commissions à encaisser, rentabilité par créatrice, et les 3 décisions à prendre.' },
    { id: 'forecast', a: 'max', l: 'Prévision vers 200 k', d: 'Trajectoire et leviers chiffrés.', data: ['pnl', 'stats', 'payouts'], p: () => 'Fais la prévision : fin de mois probable, trajectoire vers 200 000 $ par mois d\'ici mai 2027, et les leviers chiffrés pour y arriver.' }
  ],
  protection: [
    { id: 'recherches', a: 'sasha', l: 'Recherches de surveillance', d: 'Les recherches à faire pour trouver ses fuites.', data: ['leaks', 'watch'], fields: [MODEL], useModel: true, p: (f, m) => `Écris la liste exacte des recherches de surveillance pour trouver les fuites de ${m} : requêtes Google à copier, sites de fuites à vérifier, mots-clés, à quelle fréquence.` },
    { id: 'dmca', a: 'sasha', l: 'Avis de retrait DMCA', d: 'Prêt à envoyer à l\'hébergeur.', fields: [MODEL, { k: 'url', l: 'Lien de la fuite', type: 'text' }], useModel: true, p: (f, m) => `Rédige en anglais un avis de retrait DMCA prêt à envoyer pour ce contenu de la créatrice ${m} publié sans autorisation : ${f.url || '[lien]'}. Utilise le nom de scène, jamais son vrai nom. Laisse entre crochets ce qu'Archi doit compléter. Indique où l'envoyer (contact abuse de l'hébergeur).` }
  ],
  coaching: [
    { id: 'relances', a: 'sacha', l: 'Relances des prospects', d: 'Un message pour chaque prospect sans réponse.', data: ['coach_leads', 'setters'], p: () => 'Pour chaque prospect coaching sans réponse ou bloqué, propose un message de relance court et naturel, prêt à copier, et dis lesquels abandonner. Ne contacte personne toi-même.' },
    { id: 'setter', a: 'sacha', l: 'Script pour les setters', d: 'Premier message, qualification, prise d\'appel.', data: ['setters'], p: () => 'Écris le script des setters pour le coaching OFM : premier message, 3 questions de qualification, réponse aux objections courantes, et comment proposer l\'appel. Naturel, jamais agressif.' }
  ],
  admin: [
    { id: 'juridique', a: 'ines', l: 'Question juridique', d: 'Information juridique, à faire relire par un avocat.', data: ['legal'], fields: [{ k: 'q', l: 'Ta question', type: 'textarea' }], p: f => 'Réponds à cette question juridique pour l\'agence (STEEP AGENCYY LLC, Nouveau-Mexique) : ' + (f.q || '') + '\nDis clairement ce qui doit être validé par un avocat.' },
    { id: 'contrat', a: 'ines', l: 'Relecture de contrat', d: 'Résumé, clauses à risque, ce qu\'il faut négocier.', fields: [{ k: 'txt', l: 'Le texte du contrat', type: 'textarea', rows: 10 }], p: f => 'Relis ce contrat reçu par l\'agence : 1) résumé en 5 lignes (qui, quoi, durée, argent), 2) clauses à risque, 3) ce qu\'il faut négocier ou ajouter, 4) ce qu\'un avocat doit vérifier.\n' + (f.txt || '') },
    { id: 'fiscal', a: 'adrien', l: 'Optimisation fiscale', d: 'Pistes légales, à valider avec un expert-comptable.', data: ['tax', 'pnl', 'costs'], p: () => 'Diagnostique la situation fiscale de la LLC (Nouveau-Mexique, dirigeant non américain probable, revenus de commissions, freelances payés à l\'étranger) : risques et obligations oubliées, optimisations légales classées par gain et difficulté. Rappelle ce qu\'il faut valider avec un expert-comptable.' },
    { id: 'fiscalq', a: 'adrien', l: 'Question fiscale', d: 'Information fiscale, pas un avis de comptable.', data: ['tax'], fields: [{ k: 'q', l: 'Ta question', type: 'textarea' }], p: f => 'Question fiscale d\'Archi : ' + (f.q || '') + '\nRéponds clairement et concrètement, et dis ce qu\'il faut valider avec un expert-comptable.' },
    { id: 'memo', a: 'oscar', l: 'Mémo stratégique', d: 'Ce qui marche, ce qui ne marche pas, les 3 paris du mois.', data: ['pnl', 'stats', 'experiments', 'recruits', 'links'], p: () => 'Rédige le mémo stratégique : objectif 200 000 $ par mois d\'ici mai 2027. 1) Où on en est, 2) ce qui marche, 3) ce qui ne marche pas, 4) les 3 paris du mois avec le chiffre qui dira si ça marche.' },
    { id: 'tests', a: 'oscar', l: '5 tests à lancer', d: 'Des expériences simples avec un budget serré.', data: ['experiments', 'pnl'], p: () => 'Propose 5 expériences simples à lancer avec un budget très serré : hypothèse, comment tester, chiffre à suivre, durée, décision selon le résultat.' }
  ]
};
const resolve = page => { let v = ACTIONS[page]; if (typeof v === 'string') v = ACTIONS[v]; return v || []; };
export const actionsFor = page => resolve(page);

/* Bouton de la barre du haut + panneau des actions */
export function ActionsButton({ page, models, focus, session }) {
  const list = actionsFor(page);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [page]);
  if (!list.length && page !== 'admin') return null;
  return (
    <>
      <button className="btn sm aibtn" onClick={() => setOpen(true)} title="Demander un travail à un agent"><Icon name="cog" size={14} />Actions IA <i>{list.length + (page === 'admin' ? 1 : 0)}</i></button>
      {open && <ActionsPanel page={page} list={list} models={models} focus={focus} session={session} onClose={() => setOpen(false)} />}
    </>
  );
}

function ActionsPanel({ page, list, models, focus, session, onClose }) {
  const { agents } = useAgents();
  const [cur, setCur] = useState(null);
  useEffect(() => { const f = e => e.key === 'Escape' && onClose(); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [onClose]);
  const items = page === 'admin' ? [{ id: 'data', a: 'oscar', l: 'Questions à tes données', d: 'Pose une question en français, Oscar lit la base et répond avec les chiffres.', mode: 'data', fields: [{ k: 'q', l: 'Ta question', type: 'textarea', ph: 'ex. Combien Kerlin a fait ce mois-ci par rapport au mois dernier ?' }] }, ...list] : list;
  return (
    <div className="modalbg" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <aside className="aipanel" role="dialog" aria-label="Actions IA">
        <div className="modalhead"><h3>{cur ? cur.l : 'Actions IA de cette page'}</h3>{cur && <button className="btn sm ghost" onClick={() => setCur(null)}>← Toutes les actions</button>}<button className="iconbtn" onClick={onClose} aria-label="Fermer"><Icon name="x" /></button></div>
        <div className="modalbody">
          {!cur ? <>
            <p className="muted small">Chaque action demande un travail précis à l'agent concerné, avec les données du CRM. Tu relis, tu valides, tu envoies.</p>
            <div className="ailist">{items.map(x => { const a = agents.find(g => g.slug === x.a); return (
              <button key={x.id} className="aiitem" onClick={() => setCur(x)}>{a && <Avatar a={a} size={36} />}<span className="grow"><b>{x.l}</b><small className="muted">{a ? a.name + ' · ' : ''}{x.d}</small></span><Icon name="play" size={14} /></button>); })}</div>
          </> : <RunAction x={cur} models={models} focus={focus} session={session} />}
        </div>
      </aside>
    </div>
  );
}

function RunAction({ x, models, focus, session }) {
  const { agents, reload } = useAgents();
  const a = agents.find(g => g.slug === x.a);
  const [f, setF] = useState(() => { const o = {}; for (const c of x.fields || []) o[c.k] = c.type === 'model' ? (focus || models[0]?.id || '') : c.type === 'select' ? c.opts[0][0] : ''; return o; });
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState(null);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const mName = f.model ? (models.find(m => m.id === f.model)?.stage_name || 'la créatrice') : 'toutes les créatrices';
  async function run() {
    setBusy(true); setErr(''); setOut(null); setNote('');
    try {
      const { data: s } = await sb.auth.getSession();
      const message = x.mode === 'data' ? f.q : x.p(f, mName);
      const r = await fetch('/api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (s.session?.access_token || session?.access_token || '') }, body: JSON.stringify({ mode: x.mode || 'task', slug: x.a, message, data: x.data || [], model_id: x.useModel && f.model ? f.model : null }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error === 'missing_key' ? 'key' : (j.error || 'Erreur ' + r.status)); return; }
      setOut(j);
      sb.from('agent_log').insert({ agent: a?.name || x.a, action: x.l + (x.useModel && f.model ? ' · ' + mName : ''), output: { text: String(j.reponse || '').slice(0, 6000) } }).then(() => reload(), () => {});
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  async function addDay() {
    const { error } = await sb.from('daily_plan').insert({ day: today(), title: x.l + (x.useModel && f.model ? ' · ' + mName : ''), category: 'agence', priority: 2, source: x.a, help_title: 'Préparé par ' + (a?.name || 'l\'agent'), help_body: String(out.reponse || '').slice(0, 8000) });
    setNote(error ? 'Erreur : ' + error.message : 'Ajouté à Ma journée, avec le texte en aide.');
  }
  const cost = out?.usage ? estimate(out.usage) : null;
  return (
    <div className="stack">
      {a && <div className="ahtop"><Avatar a={a} size={40} /><div className="grow"><b>{a.name}</b><small className="muted">{x.d}</small></div></div>}
      {(x.fields || []).map(c => (
        <div key={c.k}>
          <label htmlFor={'ai_' + c.k}>{c.l}</label>
          {c.type === 'model' ? <select id={'ai_' + c.k} value={f[c.k]} onChange={e => setF({ ...f, [c.k]: e.target.value })}>{c.all && <option value="">Toutes</option>}{models.map(m => <option key={m.id} value={m.id}>{m.stage_name}</option>)}</select>
            : c.type === 'select' ? <select id={'ai_' + c.k} value={f[c.k]} onChange={e => setF({ ...f, [c.k]: e.target.value })}>{c.opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              : c.type === 'textarea' ? <textarea id={'ai_' + c.k} rows={c.rows || 4} value={f[c.k]} placeholder={c.ph || ''} onChange={e => setF({ ...f, [c.k]: e.target.value })} />
                : <input id={'ai_' + c.k} value={f[c.k]} placeholder={c.ph || ''} onChange={e => setF({ ...f, [c.k]: e.target.value })} />}
        </div>))}
      <button className="btn primary" disabled={busy || (x.mode === 'data' && !f.q?.trim())} onClick={run}><Icon name="play" size={14} />{busy ? (a ? a.name : 'L\'agent') + ' travaille…' : 'Lancer'}</button>
      {err === 'key' ? <div className="alert info small">Cette action marchera dès que ta clé Anthropic sera dans Vercel (projet luviano-crm → Settings → Environment Variables → <b>ANTHROPIC_API_KEY</b>, puis redéploiement). En attendant, elle existe dans l'ancien cockpit, ouvert dans Claude.</div> : err ? <div className="alert">{err}</div> : null}
      {out && <div className="aiout">
        <div className="aitext">{out.reponse}</div>
        {out.sql && <details><summary className="small">Requête utilisée</summary><pre className="preview">{out.sql}</pre></details>}
        <div className="toolbar"><button className="btn sm" onClick={async () => setNote((await copyText(out.reponse)) ? 'Copié.' : 'Copie impossible.')}><Icon name="copy" size={14} />Copier</button><button className="btn sm ghost" onClick={addDay}><Icon name="check" size={14} />Ajouter à Ma journée</button><button className="btn sm ghost" onClick={run}><Icon name="redo" size={14} />Refaire</button>{cost && <span className="muted small">≈ {cost} (estimation)</span>}</div>
        {note && <p className="muted small" role="status">{note}</p>}
      </div>}
    </div>
  );
}

// Estimation prudente du coût d'un appel, à partir des jetons lus et écrits (tarifs indicatifs, à vérifier sur ta facture)
function estimate(u) {
  const fast = /haiku/.test(u.model || '');
  const usd = (u.in || 0) / 1e6 * (fast ? 1 : 3) + (u.out || 0) / 1e6 * (fast ? 5 : 15);
  return usd < 0.01 ? 'moins d\'1 centime' : usd.toFixed(2).replace('.', ',') + ' $';
}
