import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://frrxlyvojrzphjkyimuk.supabase.co';
export const sb = createClient(SUPABASE_URL, 'sb_publishable_PfWYm02hxyl97_FipUKTGw_UwZE3J-Z');

export async function rows(q) {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data || [];
}

export const fmtMoney = n => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(Number(n || 0));
export const fmtNum = n => {
  const v = Number(n || 0);
  if (v >= 1e6) return (v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace('.', ',') + ' M';
  if (v >= 1e4) return Math.round(v / 1e3) + ' k';
  return new Intl.NumberFormat('fr-FR').format(v);
};
export const ymd = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
export const today = () => ymd(new Date());
export const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
export const dayLabel = s => {
  const t = today();
  if (s === t) return "Aujourd'hui";
  if (s === addDays(t, 1)) return 'Demain';
  if (s === addDays(t, -1)) return 'Hier';
  return new Date(s + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
};
export const safeUrl = u => (/^https:\/\//.test(String(u || '')) ? u : null);
export const isEnglish = m => /america|los_angeles|new_york|chicago|denver/i.test(m?.timezone || '') || /\bUS\b|LA|Los Angeles|Australia|USA/i.test(m?.niche || '');

export const KIND = { reel: 'Reel', script: 'Script', photo: 'Photos', story: 'Stories', custom: 'Custom', other: 'Autre' };
export const STATUS = {
  todo: { l: 'À faire', c: 'gray' },
  to_check: { l: 'À vérifier', c: 'blue' },
  redo: { l: 'À refaire', c: 'amber' },
  approved: { l: 'Validé', c: 'green' },
  posted: { l: 'Publié', c: 'green' },
  cancelled: { l: 'Annulé', c: 'gray' }
};
export const isLate = r => ['todo', 'redo'].includes(r.status) && r.due_date && r.due_date < today();
