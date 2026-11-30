// Conversation avec un agent IA du CRM.
// La clé Anthropic vit seulement dans Vercel (ANTHROPIC_API_KEY) ; la page n'y a jamais accès.
// Seuls les membres de l'agence (comptes dans app_users) peuvent appeler cette route.
const SUPA = 'https://frrxlyvojrzphjkyimuk.supabase.co';
const PUB = 'sb_publishable_PfWYm02hxyl97_FipUKTGw_UwZE3J-Z';
// Modèle rapide et économique pour la discussion, modèle plus fort pour les tâches longues
const MODEL = process.env.AI_MODEL || 'claude-sonnet-5-5';
const MODEL_FAST = process.env.AI_MODEL_FAST || 'claude-haiku-5-5';

async function claude(model, system, messages, max_tokens) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens, system, messages })
  });
  const j = await r.json();
  if (!r.ok) throw new Error('L\'IA a refusé la demande : ' + String(j?.error?.message || r.status).slice(0, 200));
  const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').trim();
  let json = null; const m = text.match(/\{[\s\S]*\}/);
  if (m) { try { json = JSON.parse(m[0]); } catch { json = null; } }
  return { text, json, usage: { model, in: j.usage?.input_tokens || 0, out: j.usage?.output_tokens || 0 } };
}
const addUsage = (a, b) => ({ model: (a || b || {}).model, in: (a?.in || 0) + (b?.in || 0), out: (a?.out || 0) + (b?.out || 0) });

async function rest(token, path) {
  const r = await fetch(`${SUPA}/rest/v1/${path}`, { headers: { apikey: PUB, Authorization: `Bearer ${token}` } });
  if (!r.ok) return [];
  return r.json();
}

// Données que les agents peuvent lire (liste fermée). m: true = filtrable par créatrice
const DATA = {
  pnl: { p: 'v_pnl_month?select=*&order=month.desc&limit=6' },
  model_pnl: { p: 'v_model_pnl?select=*&limit=40' },
  tasks: { p: 'tasks?select=title,pole,priority,due_date,status,created_by&status=in.(todo,doing)&order=priority&limit=40', m: true },
  stats: { p: 'daily_stats?select=model_id,platform,stat_date,gross_revenue,net_revenue,new_subs,active_fans&order=stat_date.desc&limit=80', m: true },
  plan: { p: 'daily_plan?select=title,done,priority,category,day&order=day.desc&limit=40' },
  recruits: { p: 'recruits?select=id,handle,platform,instagram,stage,agency_status,niche,followers,score,market,paid_platform,next_action,notes&stage=neq.lost&order=updated_at.desc&limit=60' },
  calendar: { p: 'content_calendar?select=planned_for,platform,stream,idea,caption,status,model_id&order=planned_for.desc&limit=40', m: true },
  briefs: { p: 'reel_briefs?select=title,status,model_id,review_note&order=created_at.desc&limit=20', m: true },
  requests: { p: 'content_requests?select=title,kind,status,due_date,model_id&status=in.(todo,redo,to_check)&limit=60', m: true },
  trends: { p: 'trends?select=title,description,how_to_use,niche,stream,platform,kind,status&order=captured_on.desc&limit=30' },
  refreels: { p: 'ref_reels?select=handle,platform,views,ratio,posted_at,caption&order=ratio.desc.nullslast&limit=25' },
  steps: { p: 'launch_steps?select=title,platform,due_date,status,model_id&status=neq.done&limit=40', m: true },
  links: { p: 'tracking_links?select=name,source_platform,clicks,subs,spenders,revenue,cost,model_id', m: true },
  accounts: { p: 'platform_accounts?select=platform,kind,handle,launch_status,health,followers,crm,notes,model_id', m: true },
  team: { p: 'team_members?select=display_name,role,status,pay_model,commission_pct,availability,skills&role=neq.owner' },
  shifts: { p: 'shifts?select=member_id,model_id,starts_at,ends_at,status,revenue,ppv_sent,ppv_sold&order=starts_at.desc&limit=60', m: true },
  candidates: { p: 'team_candidates?select=*&order=created_at.desc&limit=20' },
  sops: { p: 'sops?select=title,content&limit=40' },
  sheets: { p: 'chat_sheets?select=model_id,language,persona,personality,story,fan_profile,dos,donts,limits_ok,limits_no,prices,upsell,openers', m: true },
  payouts: { p: 'model_payouts?select=*&order=created_at.desc&limit=20', m: true },
  costs: { p: 'recurring_costs?select=*' },
  talent: { p: 'talent_events?select=model_id,kind,event_date,summary,satisfaction,next_action,status&order=event_date.desc&limit=30', m: true },
  leaks: { p: 'leaks?select=site,url,status,model_id,detected_at&order=detected_at.desc&limit=30', m: true },
  watch: { p: 'watch_terms?select=*&limit=60', m: true },
  experiments: { p: 'experiments?select=title,hypothesis,metric,status,result,decision' },
  legal: { p: 'legal_docs?select=doc_type,title,party,status,model_id&order=created_at.desc&limit=30' },
  tax: { p: 'tax_deadlines?select=title,jurisdiction,due_date,status,description&order=due_date&limit=30' },
  coach_leads: { p: 'coaching_leads?select=handle,stage,source,offer_total,first_payment,second_paid,notes&order=updated_at.desc&limit=40' },
  setters: { p: 'coaching_setters?select=name,status,weekly_call_target,calls_manual,sales_manual,daily_dm_target' },
  pages: { p: 'paid_pages?select=model_id,platform,bio,sub_price,promo,welcome_msg,notes', m: true },
  customs: { p: 'custom_orders?select=fan,model_id,description,price,paid,status,deadline&limit=30', m: true },
  knowledge: { p: 'knowledge?select=category,title,content&limit=80' },
  fans: { p: 'fans?select=model_id,platform,username,display_name,tier,total_spent,last_purchase_at,sub_status,interests,red_flags,next_action,next_action_date&order=total_spent.desc&limit=80', m: true }
};
const BY = {
  victor: ['pnl', 'tasks', 'stats'], theo: ['plan', 'tasks'], lea: ['recruits'], maya: ['calendar', 'briefs', 'requests', 'trends'],
  iris: ['trends', 'refreels'], hugo: ['steps', 'links', 'accounts'], nora: ['team', 'shifts'], leo: ['sheets'], max: ['pnl', 'payouts', 'costs'],
  clara: ['talent', 'requests'], sasha: ['leaks', 'watch'], oscar: ['pnl', 'experiments'], ines: ['legal'], adrien: ['tax', 'pnl'],
  sacha: ['coach_leads', 'setters'], eva: ['pages', 'stats', 'customs', 'fans']
};
const LIMITS = {
  ines: ' Tu donnes de l\'information juridique, pas un avis d\'avocat : dis ce qui doit être relu par un avocat.',
  adrien: ' Uniquement des solutions légales ; information, pas avis fiscal : dis ce qu\'il faut valider avec un expert-comptable.',
  max: ' Aucun conseil d\'investissement.',
  theo: ' Tu es franc et chaleureux, jamais culpabilisant ni flatteur. Ramène toujours à une action concrète.'
};

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST seulement' }); return; }
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) { res.status(401).json({ error: 'Connecte-toi d\'abord.' }); return; }
  // Vérifie la session et l'appartenance à l'agence (la règle d'accès de la base fait le reste)
  const u = await fetch(`${SUPA}/auth/v1/user`, { headers: { apikey: PUB, Authorization: `Bearer ${token}` } });
  if (!u.ok) { res.status(401).json({ error: 'Session expirée : reconnecte-toi.' }); return; }
  const user = await u.json();
  const member = await rest(token, `app_users?select=role&email=eq.${encodeURIComponent(String(user.email || '').toLowerCase())}`);
  if (!member.length) { res.status(403).json({ error: 'Ton compte n\'a pas accès.' }); return; }
  if (!process.env.ANTHROPIC_API_KEY) { res.status(503).json({ error: 'missing_key' }); return; }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const mode = ['chat', 'task', 'data'].includes(body.mode) ? body.mode : 'chat';
  const slug = String(body.slug || '').replace(/[^a-z]/g, '');
  const message = String(body.message || '').slice(0, mode === 'chat' ? 6000 : 30000);
  const history = mode === 'chat' && Array.isArray(body.history) ? body.history.slice(-12) : [];
  const onlyModel = /^[0-9a-f-]{36}$/.test(String(body.model_id || '')) ? body.model_id : null;
  if (!slug || !message) { res.status(400).json({ error: 'message vide' }); return; }

  const [agent] = await rest(token, `ai_agents?select=*&slug=eq.${slug}`);
  if (!agent) { res.status(404).json({ error: 'agent inconnu' }); return; }
  const keys = [...new Set([...(BY[slug] || []), ...(Array.isArray(body.data) ? body.data : [])])].filter(k => DATA[k]).slice(0, 8);
  const [models, rules, ...extra] = await Promise.all([
    rest(token, 'models?select=id,stage_name,status,management_type,niche,target_audience,monthly_target,revenue_share_pct,situation,content_pillars,brand_voice&status=neq.ended'),
    rest(token, 'knowledge?select=category,title,content&category=in.(rule,decision)&limit=60'),
    ...keys.map(k => rest(token, DATA[k].p + (onlyModel && DATA[k].m ? '&model_id=eq.' + onlyModel : '')))
  ]);
  const names = Object.fromEntries(models.map(m => [m.id, m.stage_name]));
  const swap = rows => (rows || []).map(r => { const o = { ...r }; if (o.model_id) { o.modele = names[o.model_id] || o.model_id; delete o.model_id; } return o; });
  const data = JSON.stringify({ modeles: models.filter(m => !onlyModel || m.id === onlyModel).map(m => ({ nom: m.stage_name, gestion: m.management_type, niche: m.niche, public: m.target_audience, objectif_mensuel: m.monthly_target, part_agence: m.revenue_share_pct, piliers: m.content_pillars, voix: m.brand_voice, situation: m.situation })), ...Object.fromEntries(keys.map((k, i) => [k, swap(extra[i])])) }).slice(0, mode === 'chat' ? 16000 : 40000);
  const ruleTxt = rules.map(k => k.title + ' : ' + k.content).join('\n').slice(0, 7000);
  const intro = `Tu es ${agent.name}, ${agent.role} de Luviano Agency (STEEP AGENCYY LLC, agence de management de créatrices sur OnlyFans et MYM, marchés US et France, dirigée par Archi, qui vend aussi des coachings OFM ; objectif 200 000 $ par mois). Ta mission : ${agent.mission || ''}${LIMITS[slug] || ''}
Tu proposes, Archi valide et envoie : tu n'envoies jamais rien toi-même, tu ne promets jamais de rencontre à un fan, tu ne révèles jamais d'information personnelle réelle d'une créatrice.
Règles de l'agence :
${ruleTxt}
Données actuelles (CRM) : ${data}`;

  // Questions sur les données : l'agent écrit une requête en lecture seule, la base l'exécute avec tes droits, puis il répond
  if (mode === 'data') {
    try {
      const plan = await claude(MODEL, intro + '\nTu traduis la question d\'Archi en UNE requête SQL PostgreSQL en lecture seule sur le schéma public (tables : models, fans, daily_stats, content_requests, custom_orders, tasks, team_members, shifts, recruits, coaching_leads, platform_accounts, tracking_links, model_payouts, finance_entries, recurring_costs, v_pnl_month, v_model_pnl, talent_events, leaks, ref_reels, ref_accounts, daily_posts, media_items, requetes, agent_log). Uniquement SELECT ou WITH, sans point-virgule. Réponds en JSON {"sql": "..."}.', [{ role: 'user', content: message }], 800);
      const sql = String((plan.json || {}).sql || '').trim();
      if (!sql) throw new Error('requête impossible à écrire');
      const r = await fetch(`${SUPA}/rest/v1/rpc/ai_readonly_query`, { method: 'POST', headers: { apikey: PUB, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ q: sql }) });
      const rowsOut = await r.json();
      if (!r.ok) throw new Error('la base a refusé la requête : ' + String(rowsOut?.message || r.status).slice(0, 200));
      const ans = await claude(MODEL, intro + '\nRéponds à Archi en français, avec les chiffres exacts tirés du résultat, en 6 lignes maximum. Si le résultat est vide, dis-le et dis quoi saisir dans le CRM. Réponds en JSON {"reponse": "..."}.', [{ role: 'user', content: 'Question : ' + message + '\nRequête : ' + sql + '\nRésultat : ' + JSON.stringify(rowsOut).slice(0, 20000) }], 1200);
      res.status(200).json({ reponse: (ans.json || {}).reponse || ans.text, sql, usage: addUsage(plan.usage, ans.usage) });
    } catch (e) { res.status(200).json({ reponse: 'Je n\'ai pas pu répondre : ' + String(e.message || e).slice(0, 300) }); }
    return;
  }
  // Tâche ponctuelle lancée depuis un bouton : réponse complète, pas de conversation
  if (mode === 'task') {
    try {
      const out = await claude(MODEL, intro + '\nRéponds en français (sauf si la consigne demande une autre langue), de façon complète, concrète et directement utilisable : titres courts autorisés, pas de remplissage. Les textes à envoyer doivent être prêts à copier. Réponds en JSON {"reponse": "ton texte complet", "actions": []} ; actions possibles : add_day_task {title, category: agence|marketing|coaching|admin|perso, priority 1|2, help_body}, add_task {title, pole, priority 1|2|3}, uniquement si la consigne le demande.', [{ role: 'user', content: message }], 3500);
      const j = out.json || {};
      res.status(200).json({ reponse: j.reponse || out.text, actions: Array.isArray(j.actions) ? j.actions.slice(0, 10) : [], usage: out.usage });
    } catch (e) { res.status(502).json({ error: String(e.message || e).slice(0, 300) }); }
    return;
  }
  const system = intro + `
Tu discutes avec Archi comme un collègue sur une messagerie, en français : 3 phrases maximum (60 mots environ), sans titres, sans gras, sans listes sauf s'il demande le détail. Pas de « Salut Archi », pas de reformulation de sa question. Quand tu proposes un message à envoyer, écris-le court et naturel, prêt à copier. Appuie-toi sur les données ; si une info manque, dis-le et dis quoi saisir.
Tu peux agir dans le CRM avec deux actions : add_task {title, pole: direction|chatting|contenu|trafic|recrutement|talent|equipe|finance|protection|intelligence, priority 1|2|3} et add_day_task {title, category: agence|marketing|coaching|admin|perso, priority 1|2, help_body optionnel : texte prêt à copier}. Utilise-les seulement si Archi le demande ou si c'est clairement utile, jamais en double.
Réponds uniquement en JSON : {"reponse": "ton message à Archi", "actions": [ ... ]}`;

  const msgs = [];
  for (const m of history) {
    const role = m.role === 'archi' ? 'user' : 'assistant';
    const content = String(m.content || '').slice(0, 3000);
    if (!content || content === '…') continue;
    if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += '\n\n' + content;
    else msgs.push({ role, content: role === 'assistant' ? JSON.stringify({ reponse: content, actions: [] }) : content });
  }
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (msgs.length && msgs[msgs.length - 1].role === 'user') msgs[msgs.length - 1].content += '\n\n' + message;
  else msgs.push({ role: 'user', content: message });

  try {
    const out = await claude(MODEL_FAST, system, msgs, 1200);
    const j = out.json || {};
    res.status(200).json({ reponse: String(j.reponse || '').trim() || out.text, actions: Array.isArray(j.actions) ? j.actions.slice(0, 10) : [], usage: out.usage });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e).slice(0, 300) });
  }
}
