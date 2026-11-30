// Conversation avec un agent IA du CRM.
// La clé Anthropic vit seulement dans Vercel (ANTHROPIC_API_KEY) ; la page n'y a jamais accès.
// Seuls les membres de l'agence (comptes dans app_users) peuvent appeler cette route.
const SUPA = 'https://frrxlyvojrzphjkyimuk.supabase.co';
const PUB = 'sb_publishable_PfWYm02hxyl97_FipUKTGw_UwZE3J-Z';
const MODEL = process.env.AI_MODEL || 'claude-sonnet-5-5';

async function rest(token, path) {
  const r = await fetch(`${SUPA}/rest/v1/${path}`, { headers: { apikey: PUB, Authorization: `Bearer ${token}` } });
  if (!r.ok) return [];
  return r.json();
}

// Données utiles à chaque agent : uniquement ce qui sert à son métier
const BY = {
  victor: ['v_pnl_month?select=*&order=month.desc&limit=3', 'tasks?select=title,pole,priority,due_date,status&status=in.(todo,doing)&order=priority&limit=40', 'daily_stats?select=model_id,stat_date,gross_revenue,net_revenue&order=stat_date.desc&limit=40'],
  theo: ['daily_plan?select=title,done,priority,category,day&order=day.desc&limit=40'],
  lea: ['recruits?select=id,handle,platform,instagram,stage,agency_status,niche,followers,score,next_action&stage=neq.lost&order=updated_at.desc&limit=60'],
  maya: ['content_calendar?select=planned_for,platform,stream,idea,status,model_id&order=planned_for.desc&limit=40', 'reel_briefs?select=title,status,model_id&order=created_at.desc&limit=20', 'content_requests?select=title,kind,status,due_date,model_id&status=in.(todo,redo,to_check)&limit=40'],
  iris: ['trends?select=title,niche,stream,platform,kind,status&order=captured_on.desc&limit=30', 'ref_accounts?select=handle,platform,avg_views,model_id'],
  hugo: ['launch_steps?select=title,platform,due_date,status,model_id&status=neq.done&limit=40', 'tracking_links?select=name,source_platform,clicks,subs,spenders,revenue,cost', 'platform_accounts?select=platform,handle,launch_status,health,followers,model_id'],
  nora: ['team_members?select=display_name,role,status,availability&role=neq.owner', 'shifts?select=member_id,starts_at,ends_at,status,revenue&order=starts_at.desc&limit=40'],
  leo: ['chat_sheets?select=model_id,persona,personality,prices,dos,donts'],
  max: ['v_pnl_month?select=*&order=month.desc&limit=6', 'model_payouts?select=*&order=created_at.desc&limit=20', 'recurring_costs?select=*'],
  clara: ['talent_events?select=model_id,kind,event_date,summary,satisfaction,next_action,status&order=event_date.desc&limit=30'],
  sasha: ['leaks?select=site,status,model_id,detected_at&order=detected_at.desc&limit=30', 'security_checks?select=*&limit=60'],
  oscar: ['v_pnl_month?select=*&order=month.desc&limit=6', 'experiments?select=title,hypothesis,metric,status,result,decision'],
  ines: ['legal_docs?select=doc_type,title,party,status,model_id&order=created_at.desc&limit=30'],
  adrien: ['tax_deadlines?select=title,jurisdiction,due_date,status&order=due_date&limit=30', 'v_pnl_month?select=*&order=month.desc&limit=6'],
  sacha: ['coaching_leads?select=handle,stage,source,offer_total,first_payment,second_paid&order=updated_at.desc&limit=40', 'coaching_setters?select=name,status,weekly_call_target,calls_manual,sales_manual'],
  eva: ['paid_pages?select=model_id,platform,bio,sub_price,promo,welcome_msg,notes', 'daily_stats?select=model_id,platform,stat_date,gross_revenue,new_subs,active_fans&order=stat_date.desc&limit=60', 'custom_orders?select=fan,model_id,price,status,deadline&limit=30']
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
  const slug = String(body.slug || '').replace(/[^a-z]/g, '');
  const message = String(body.message || '').slice(0, 6000);
  const history = Array.isArray(body.history) ? body.history.slice(-12) : [];
  if (!slug || !message) { res.status(400).json({ error: 'message vide' }); return; }

  const [agent] = await rest(token, `ai_agents?select=*&slug=eq.${slug}`);
  if (!agent) { res.status(404).json({ error: 'agent inconnu' }); return; }
  const [models, rules, ...extra] = await Promise.all([
    rest(token, 'models?select=id,stage_name,status,management_type,niche,target_audience,monthly_target,situation&status=neq.ended'),
    rest(token, 'knowledge?select=category,title,content&category=in.(rule,decision)&limit=60'),
    ...(BY[slug] || []).map(p => rest(token, p))
  ]);
  const names = Object.fromEntries(models.map(m => [m.id, m.stage_name]));
  const swap = rows => (rows || []).map(r => { const o = { ...r }; if (o.model_id) { o.modele = names[o.model_id] || o.model_id; delete o.model_id; } return o; });
  const data = JSON.stringify({ modeles: models.map(m => ({ nom: m.stage_name, gestion: m.management_type, niche: m.niche, public: m.target_audience, objectif: m.monthly_target, situation: m.situation })), donnees: extra.map(swap) }).slice(0, 16000);
  const ruleTxt = rules.map(k => k.title + ' : ' + k.content).join('\n').slice(0, 7000);

  const system = `Tu es ${agent.name}, ${agent.role} de Luviano Agency (agence de management de créatrices sur OnlyFans et MYM, dirigée par Archi, qui vend aussi des coachings OFM ; objectif 200 000 $ par mois). Ta mission : ${agent.mission || ''}${LIMITS[slug] || ''}
Tu discutes avec Archi comme un collègue sur une messagerie, en français : 3 phrases maximum (60 mots environ), sans titres, sans gras, sans listes sauf s'il demande le détail. Pas de « Salut Archi », pas de reformulation de sa question. Quand tu proposes un message à envoyer, écris-le court et naturel, prêt à copier. Appuie-toi sur les données ; si une info manque, dis-le et dis quoi saisir. Tu proposes, Archi valide et envoie : tu n'envoies jamais de message toi-même.
Règles de l'agence :
${ruleTxt}
Données actuelles (CRM) : ${data}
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
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: 1200, system, messages: msgs })
    });
    const j = await r.json();
    if (!r.ok) { res.status(502).json({ error: 'L\'IA a refusé la demande : ' + String(j?.error?.message || r.status).slice(0, 200) }); return; }
    const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').trim();
    let out = { reponse: text, actions: [] };
    const m = text.match(/\{[\s\S]*\}/);
    if (m) { try { const p = JSON.parse(m[0]); out = { reponse: String(p.reponse || '').trim() || text, actions: Array.isArray(p.actions) ? p.actions.slice(0, 10) : [] }; } catch { /* texte brut */ } }
    res.status(200).json({ ...out, usage: j.usage || null });
  } catch (e) {
    res.status(502).json({ error: 'IA injoignable : ' + String(e.message || e).slice(0, 200) });
  }
}
