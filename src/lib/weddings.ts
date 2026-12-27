// Labels, colours and small helpers for the Weddings department (أوسكار الأفراح)

export const DEPARTMENTS = [
  { id: 'all', label: 'الكل' },
  { id: 'weddings', label: 'الأفراح' },
  { id: 'academy', label: 'الأكاديمي' },
  { id: 'production', label: 'الإنتاج' },
] as const;

export const TEAM_DEPARTMENTS: Record<string, string> = {
  general: 'عام',
  weddings: 'أوسكار الأفراح',
  academy: 'أوسكار أكاديمي',
  production: 'أوسكار الإنتاج',
};

export const STATUSES: Record<string, { label: string; color: string; dot: string }> = {
  tentative: { label: 'حجز مبدئي', color: 'bg-gray-100 text-gray-700 border-gray-300', dot: '#9ca3af' },
  confirmed: { label: 'مؤكد', color: 'bg-blue-100 text-blue-800 border-blue-300', dot: '#3b82f6' },
  shot: { label: 'تم التصوير', color: 'bg-amber-100 text-amber-800 border-amber-300', dot: '#f59e0b' },
  editing: { label: 'قيد المونتاج', color: 'bg-purple-100 text-purple-800 border-purple-300', dot: '#8b5cf6' },
  ready: { label: 'جاهز للتسليم', color: 'bg-teal-100 text-teal-800 border-teal-300', dot: '#14b8a6' },
  delivered: { label: 'تم التسليم', color: 'bg-green-100 text-green-800 border-green-300', dot: '#22c55e' },
  cancelled: { label: 'ملغي', color: 'bg-red-50 text-red-700 border-red-200', dot: '#ef4444' },
};
export const STATUS_FLOW = ['tentative', 'confirmed', 'shot', 'editing', 'ready', 'delivered'];

export const SEGMENTS: Record<string, string> = {
  zaffa: 'زفة / غداء', hafla: 'حفلة', hall: 'صالة', outdoor: 'جلسة تصوير خارجية', short: 'تصوير قصير / محتوى',
};

export const gb = (n: any) => {
  const v = Number(n || 0);
  // \u2066…\u2069 keeps "51–67 GB" in left-to-right order inside Arabic text
  return '\u2066' + (v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)} TB` : `${Math.round(v)} GB`) + '\u2069';
};
export const estRange = (min: number, max: number) => (!max ? '—' : min === max ? gb(max) : `\u2066${min}–${max} GB\u2069`);

export const CREW_ROLES: Record<string, string> = {
  photo: 'مصور فوتو', video: 'مصور فيديو', assistant: 'مساعد', editor: 'مونتير', other: 'أخرى',
};

// state of each crew member's own work (reported by them from "my page")
export const WORK_STATUS: Record<string, { label: string; color: string }> = {
  pending: { label: 'لم يبدأ', color: 'bg-gray-100 text-gray-600 border-gray-200' },
  in_progress: { label: 'جاري العمل', color: 'bg-blue-100 text-blue-700 border-blue-200' },
  ready: { label: 'جاهز للتسليم', color: 'bg-amber-100 text-amber-800 border-amber-200' },
  delivered: { label: 'تم التسليم', color: 'bg-green-100 text-green-700 border-green-200' },
  issue: { label: 'يوجد خلل', color: 'bg-red-100 text-red-700 border-red-200' },
};

export const PAY_TYPES: Record<string, string> = { piece: 'بالقطعة', employee: 'موظف (ضمن الراتب)' };

export const PAYMENT_KINDS: Record<string, string> = { deposit: 'عربون', installment: 'دفعة', final: 'دفعة نهائية' };

export const EQUIPMENT_KINDS: Record<string, { label: string; plural: string; prefix: string; hint: string }> = {
  camera: { label: 'كاميرا', plural: 'الكاميرات', prefix: 'CAM', hint: 'مثال: CAM-01 — ملصق على الكاميرا' },
  memory: { label: 'كرت ميموري', plural: 'كروت الميموري', prefix: 'MC', hint: 'مثال: MC-01 — اكتب السعة بالجيجا' },
  hard: { label: 'هارد', plural: 'الهاردات', prefix: 'HDD', hint: 'مثال: HDD-01 (أو SSD-01 للهارد السريع)' },
  laptop: { label: 'لابتوب / جهاز', plural: 'اللابتوبات والأجهزة', prefix: 'LAP', hint: 'مثال: LAP-01 (أو PC-01 للجهاز المكتبي)' },
};

export const EQUIPMENT_STATUS: Record<string, string> = { active: 'جاهز', maintenance: 'في الصيانة', retired: 'خارج الخدمة' };

export const CARD_STATES: Record<string, { label: string; color: string }> = {
  assigned: { label: 'مخصص للفرح', color: 'bg-gray-100 text-gray-700' },
  used: { label: 'عليه مادة — لم يُفرّغ', color: 'bg-red-100 text-red-700' },
  offloaded: { label: 'فُرّغ على جهاز', color: 'bg-amber-100 text-amber-800' },
  backed_up: { label: 'نسخة احتياطية مؤكدة', color: 'bg-blue-100 text-blue-800' },
  formatted: { label: 'فُرمت — جاهز', color: 'bg-green-100 text-green-800' },
};
export const CARD_FLOW = ['assigned', 'used', 'offloaded', 'backed_up', 'formatted'];

export const DELIVERY_FLAGS: Record<string, { label: string; color: string }> = {
  ok: { label: 'ضمن المدة', color: 'text-green-700' },
  late: { label: 'تجاوز 5 أيام', color: 'text-amber-600' },
  overdue: { label: 'تجاوز 7 أيام!', color: 'text-red-600 font-bold' },
};

export const todayStr = () => new Date().toLocaleDateString('en-CA');

export function daysBetween(a: string, b: string) {
  return Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86400000);
}

export function fmtDate(d?: string | null) {
  if (!d) return '—';
  return new Date(d + 'T12:00:00').toLocaleDateString('ar', { weekday: 'long', day: 'numeric', month: 'long' });
}

export const money = (n: any) => `${Number(n || 0).toLocaleString('en')} ₪`;

export async function api<T = any>(url: string, method = 'GET', body?: any): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'حدث خطأ'), { data, status: res.status });
  return data;
}

export function getDepartment(): string {
  try { return localStorage.getItem('studio_department') || 'all'; } catch { return 'all'; }
}
export function setDepartment(d: string) {
  try { localStorage.setItem('studio_department', d); } catch {}
  window.dispatchEvent(new Event('studio-department-changed'));
}

export const ARCHIVE_STATUS: Record<string, { label: string; color: string }> = {
  none: { label: 'لم يُؤرشف', color: 'bg-red-100 text-red-700' },
  primary_only: { label: 'نسخة واحدة فقط', color: 'bg-amber-100 text-amber-800' },
  same_device: { label: 'النسختان على نفس الجهاز!', color: 'bg-red-100 text-red-700' },
  unverified: { label: 'لم يُؤكَّد أي ملف بعد', color: 'bg-blue-100 text-blue-800' },
  partial: { label: 'بعض الملفات فقط', color: 'bg-amber-100 text-amber-800' },
  complete: { label: 'محمي — نسختان مؤكدتان', color: 'bg-green-100 text-green-800' },
};
export const COPY_TYPES: Record<string, string> = { primary: 'النسخة الأصلية (ملف العمل)', backup: 'النسخة الاحتياطية' };

// how a person works with us
export const ENGAGEMENTS: Record<string, { label: string; short: string; color: string }> = {
  staff: { label: 'موظف دائم', short: 'دائم', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  freelance: { label: 'متعاون بالقطعة', short: 'متعاون', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  oncall: { label: 'خدمة طوارئ', short: 'طوارئ', color: 'bg-rose-50 text-rose-700 border-rose-200' },
};
export const SPECIALTIES = ['مصور فوتو', 'مصور فيديو', 'مونتير', 'مصور درون', 'مساعد', 'إضاءة', 'أخرى'];

// WhatsApp link with a ready message (local numbers starting with 0 are sent as +970)
export const waLink = (phone: string, text: string) => {
  let d = String(phone || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1); else if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '970' + d.slice(1);
  return d ? `https://wa.me/${d}?text=${encodeURIComponent(text)}` : '';
};
export const bookingBrief = (b: any, role?: string) => [
  `السلام عليكم، ${role ? `نحتاجك ${role} ` : ''}في فرح ${b.groom_name}`,
  `📅 ${fmtDate(b.event_date)}${b.start_time ? ` · ${b.start_time}${b.end_time ? `–${b.end_time}` : ''}` : ''}`,
  b.venue && `🏛 الصالة: ${b.venue}`,
  b.shoot_spot && `📍 زاوية التصوير: ${b.shoot_spot}${b.shoot_time ? ` (${b.shoot_time})` : ''}`,
  b.notes && `📝 ملاحظات: ${b.notes}`,
  '— Oscar Studio',
].filter(Boolean).join('\n');

// Editing progress of each covered part
export const SEG_EDIT_STATUS: Record<string, { label: string; hex: string; row: string }> = {
  pending: { label: 'لم يبدأ', hex: '#d1d5db', row: 'border-gray-200' },
  editing: { label: 'قيد المونتاج', hex: '#3b82f6', row: 'border-blue-200 bg-blue-50/40' },
  render: { label: 'جاهز بدو ريندر', hex: '#f59e0b', row: 'border-amber-200 bg-amber-50/40' },
  ready: { label: 'جاهز', hex: '#22c55e', row: 'border-green-200 bg-green-50/40' },
};
export const EDITOR_GROUPS: Record<string, string> = { boys: 'الشباب', girls: 'البنات' };
