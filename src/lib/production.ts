// Labels for the Production department (أوسكار الإنتاج)
export const ACCOUNT_STATUS: Record<string, { label: string; color: string; dot: string }> = {
  achieved: { label: 'حقق التارجت', color: 'bg-green-100 text-green-800', dot: '#22c55e' },
  on_track: { label: 'ضمن المسار', color: 'bg-blue-100 text-blue-800', dot: '#3b82f6' },
  behind: { label: 'متأخر عن التارجت', color: 'bg-red-100 text-red-700', dot: '#ef4444' },
  missed: { label: 'لم يحقق التارجت', color: 'bg-red-100 text-red-700', dot: '#ef4444' },
  no_data: { label: 'لم تُسجّل أرقام الشهر', color: 'bg-amber-100 text-amber-800', dot: '#f59e0b' },
  early: { label: 'بداية الشهر — لا أرقام بعد', color: 'bg-gray-100 text-gray-600', dot: '#9ca3af' },
  no_targets: { label: 'بلا تارجت', color: 'bg-gray-100 text-gray-600', dot: '#9ca3af' },
  not_created: { label: '—', color: 'bg-gray-50 text-gray-400', dot: '#e5e7eb' },
};

export const JOB_STATUSES: Record<string, { label: string; color: string }> = {
  new: { label: 'جديد', color: 'bg-gray-100 text-gray-700' },
  in_progress: { label: 'قيد التنفيذ', color: 'bg-blue-100 text-blue-800' },
  review: { label: 'مراجعة العميل', color: 'bg-purple-100 text-purple-800' },
  delivered: { label: 'تم التسليم', color: 'bg-teal-100 text-teal-800' },
  closed: { label: 'مغلق ومدفوع', color: 'bg-green-100 text-green-800' },
  cancelled: { label: 'ملغي', color: 'bg-red-50 text-red-700' },
};
export const JOB_FLOW = ['new', 'in_progress', 'review', 'delivered', 'closed'];

export const CURRENCIES: Record<string, string> = { ILS: '₪ شيكل', USD: '$ دولار', SAR: 'ريال سعودي', AED: 'درهم إماراتي', QAR: 'ريال قطري', KWD: 'دينار كويتي', JOD: 'دينار أردني', EUR: '€ يورو' };

export const fmtNum = (n: any) => {
  const v = Number(n || 0);
  return v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : v >= 10_000 ? `${Math.round(v / 1000)}K` : v.toLocaleString('en');
};
export const curMoney = (n: any, cur = 'ILS') => cur === 'ILS' ? `${Number(n || 0).toLocaleString('en')} ₪` : `⁦${Number(n || 0).toLocaleString('en')} ${cur}⁩`;

export const thisMonth = () => new Date().toLocaleDateString('en-CA').slice(0, 7);
export const shiftMonth = (m: string, d: number) => {
  const [y, mo] = m.split('-').map(Number);
  const t = new Date(y, mo - 1 + d, 1);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`;
};
export const monthLabel = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('ar', { month: 'long', year: 'numeric' });
