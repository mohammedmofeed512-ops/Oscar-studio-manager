// Studio-wide accounting by activity (weddings / academy / production / general)
// + an audit that rebuilds what every department SHOULD have in the ledger from its own records
//   and compares it with what IS in the ledger (missing, wrong amount, leftovers).
import type { Express } from 'express';
import { getAll, run, rawQuery } from './pgdb.js';

export const INCOME_CATS = ['إيرادات_مشروع', 'إيرادات_مهمة'];
// A reward is booked as an expense when granted ('مكافآت'); paying it out later is only a cash
// movement of the same money, so it must not be counted a second time.
export const NON_PL_CATS = ['مكافآت_مصروفة'];

export const DEPARTMENTS: Record<string, string> = {
  weddings: 'الأفراح', academy: 'الأكاديمي', production: 'الإنتاج', general: 'عام / مشترك',
};

// Which activity a ledger row belongs to
export const DEPT_SQL = `(CASE
  WHEN e.department IS NOT NULL AND e.department <> '' THEN e.department
  WHEN e.created_by = 'نظام الأفراح' THEN 'weddings'
  WHEN e.created_by = 'نظام الأكاديمي' THEN 'academy'
  WHEN e.created_by = 'نظام الإنتاج' THEN 'production'
  WHEN e.project_id IS NOT NULL OR e.title LIKE '%[مشروع:%' OR e.title LIKE '%[قطعة:%' OR e.title LIKE '%[مهمة:%' OR e.title LIKE '%[تكلفة_مهمة:%' THEN 'production'
  ELSE 'general' END)`;

const today = () => new Date().toLocaleDateString('en-CA');
const r2 = (n: any) => Math.round(Number(n || 0) * 100) / 100;

export async function initFinanceSchema(q: (sql: string) => Promise<any>) {
  await q(`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS department TEXT`);
}

function range(q: any) {
  if (q.from && q.to) return { from: String(q.from), to: String(q.to) };
  if (q.year && /^\d{4}$/.test(q.year)) return { from: `${q.year}-01-01`, to: `${q.year}-12-31` };
  const m = /^\d{4}-\d{2}$/.test(q.month || '') ? q.month : today().slice(0, 7);
  return { from: `${m}-01`, to: `${m}-31` };
}

export async function departmentTotals(from: string, to: string) {
  const rows = await getAll(`SELECT ${DEPT_SQL} AS dept, e.category, SUM(e.amount) AS total, COUNT(*) AS n
    FROM expenses e WHERE e.date >= ? AND e.date <= ? GROUP BY 1, 2`, [from, to]);
  const out: Record<string, any> = {};
  for (const k of Object.keys(DEPARTMENTS)) out[k] = { key: k, label: DEPARTMENTS[k], income: 0, expenses: 0, net: 0, by_category: {} as Record<string, number> };
  for (const r of rows) {
    const d = out[r.dept] || out.general;
    const v = Number(r.total || 0);
    if (NON_PL_CATS.includes(r.category)) continue;
    if (INCOME_CATS.includes(r.category)) d.income += v; else { d.expenses += v; d.by_category[r.category || 'general'] = (d.by_category[r.category || 'general'] || 0) + v; }
  }
  const list = Object.values(out).map((d: any) => ({ ...d, income: r2(d.income), expenses: r2(d.expenses), net: r2(d.income - d.expenses) }));
  const total = { income: r2(list.reduce((n, d) => n + d.income, 0)), expenses: r2(list.reduce((n, d) => n + d.expenses, 0)) };
  return { from, to, departments: list, total: { ...total, net: r2(total.income - total.expenses) } };
}

type Expected = { key: string; dept: string; source: string; title: string; amount: number; category: string; date: string; created_by: string };

// What the ledger should contain, rebuilt from each department's own records
async function expectedRows(): Promise<Expected[]> {
  const out: Expected[] = [];
  // Weddings: payments (income) + piece-work crew for weddings that were shot (expense)
  for (const p of await getAll(`SELECT p.*, b.groom_name FROM wedding_payments p JOIN wedding_bookings b ON b.id = p.booking_id`)) {
    const label = p.kind === 'deposit' ? 'عربون' : p.kind === 'final' ? 'دفعة نهائية' : 'دفعة';
    out.push({ key: `[دفعة:${p.id}]`, dept: 'weddings', source: `دفعة فرح ${p.groom_name}`, title: `${label} فرح ${p.groom_name} [فرح:${p.booking_id}] [دفعة:${p.id}]`,
      amount: r2(p.amount), category: 'إيرادات_مشروع', date: p.date, created_by: 'نظام الأفراح' });
  }
  for (const c of await getAll(`SELECT c.*, t.name, b.groom_name, b.event_date FROM wedding_crew c JOIN team t ON t.id = c.member_id
      JOIN wedding_bookings b ON b.id = c.booking_id WHERE b.status IN ('shot','editing','ready','delivered') AND c.pay_type = 'piece' AND c.pay_amount > 0`)) {
    out.push({ key: `[فرح:${c.booking_id} طاقم:${c.id}]`, dept: 'weddings', source: `أجر ${c.name} — فرح ${c.groom_name}`,
      title: `تغطية فرح ${c.groom_name} — ${c.name} [فرح:${c.booking_id} طاقم:${c.id}]`, amount: r2(c.pay_amount), category: 'تكلفة_مهمة', date: c.event_date, created_by: 'نظام الأفراح' });
  }
  // Academy: student payments, course costs, recorded-course sales and marketing
  const COST: Record<string, [string, string]> = {
    internet: ['إنترنت', 'general'], electricity: ['كهرباء', 'general'], marketing: ['تسويق', 'marketing'], venue: ['حجز قاعات / مساحات تدريبية', 'rent'],
    rewards: ['مكافآت', 'مكافآت'], certificates: ['شهادات', 'general'], hospitality: ['ضيافة', 'hospitality'], materials: ['مواد وأدوات', 'equipment'], other: ['أخرى', 'general'],
  };
  for (const p of await getAll(`SELECT p.*, s.name, c.name AS course_name FROM academy_payments p JOIN academy_students s ON s.id = p.student_id JOIN academy_courses c ON c.id = p.course_id`)) {
    const label = p.kind === 'full' ? 'رسوم كاملة' : p.kind === 'deposit' ? 'دفعة أولى' : 'قسط';
    out.push({ key: `[قسط:${p.id}]`, dept: 'academy', source: `قسط ${p.name} — ${p.course_name}`, title: `${label} — ${p.name} — دورة ${p.course_name} [دورة:${p.course_id} ] [قسط:${p.id}]`,
      amount: r2(p.amount), category: 'إيرادات_مشروع', date: p.date, created_by: 'نظام الأكاديمي' });
  }
  for (const k of await getAll(`SELECT k.*, c.name AS course_name FROM academy_costs k JOIN academy_courses c ON c.id = k.course_id`)) {
    const [label, cat] = COST[k.category] || COST.other;
    out.push({ key: `تكلفة:${k.id}]`, dept: 'academy', source: `${label} — ${k.course_name}`, title: `${label}${k.title ? ` — ${k.title}` : ''} — دورة ${k.course_name} [دورة:${k.course_id} تكلفة:${k.id}]`,
      amount: r2(k.amount), category: cat, date: k.date, created_by: 'نظام الأكاديمي' });
  }
  const CH: Record<string, string> = { instagram: 'إنستغرام', facebook: 'فيسبوك', whatsapp: 'واتساب', tiktok: 'تيك توك', youtube: 'يوتيوب', website: 'الموقع الإلكتروني', platform: 'منصة تعليمية', referral: 'توصية / معارف', direct: 'مباشر في الاستوديو', other: 'أخرى' };
  for (const x of await getAll(`SELECT x.*, c.name AS course_name FROM recorded_sales x JOIN recorded_courses c ON c.id = x.course_id WHERE x.paid > 0`)) {
    out.push({ key: `بيع:${x.id}]`, dept: 'academy', source: `بيع "${x.course_name}" — ${x.buyer_name}`, title: `بيع دورة مسجلة "${x.course_name}" — ${x.buyer_name} (${CH[x.channel] || x.channel}) [مسجلة:${x.course_id} بيع:${x.id}]`,
      amount: r2(x.paid), category: 'إيرادات_مشروع', date: x.date, created_by: 'نظام الأكاديمي' });
  }
  for (const m of await getAll(`SELECT m.*, c.name AS course_name FROM recorded_marketing m JOIN recorded_courses c ON c.id = m.course_id`)) {
    out.push({ key: `تسويق:${m.id}]`, dept: 'academy', source: `تسويق "${m.course_name}"`, title: `تسويق دورة مسجلة "${m.course_name}" — ${CH[m.channel] || m.channel}${m.title ? ` — ${m.title}` : ''} [مسجلة:${m.course_id} تسويق:${m.id}]`,
      amount: r2(m.amount), category: 'marketing', date: m.date, created_by: 'نظام الأكاديمي' });
  }
  // Production: client job payments (converted to ILS)
  for (const p of await getAll(`SELECT p.*, j.title, j.currency, j.rate, c.name AS client_name FROM prod_job_payments p JOIN prod_jobs j ON j.id = p.job_id JOIN prod_clients c ON c.id = j.client_id`)) {
    const cur = p.currency && p.currency !== 'ILS' ? ` (${p.amount} ${p.currency})` : '';
    out.push({ key: `[إنتاج:دفعة:${p.id}]`, dept: 'production', source: `دفعة ${p.client_name} — ${p.title}`, title: `عمل لعميل: ${p.client_name} — ${p.title}${cur} [إنتاج:دفعة:${p.id}]`,
      amount: r2(Number(p.amount) * (Number(p.rate) || 1)), category: 'إيرادات_مشروع', date: p.date, created_by: 'نظام الإنتاج' });
  }
  return out;
}

const SYSTEMS = ['نظام الأفراح', 'نظام الأكاديمي', 'نظام الإنتاج'];

export async function auditLedger() {
  const expected = await expectedRows();
  const ledger = await getAll(`SELECT * FROM expenses WHERE created_by IN (${SYSTEMS.map(() => '?').join(', ')})`, SYSTEMS);
  const used = new Set<number>();
  const issues: any[] = [];
  for (const x of expected) {
    const matches = ledger.filter((l: any) => l.created_by === x.created_by && String(l.title).includes(x.key));
    if (!matches.length) { issues.push({ type: 'missing', dept: x.dept, source: x.source, expected: x.amount }); continue; }
    matches.forEach((m: any) => used.add(m.id));
    const total = r2(matches.reduce((n: number, m: any) => n + Number(m.amount), 0));
    if (matches.length > 1) issues.push({ type: 'duplicate', dept: x.dept, source: x.source, expected: x.amount, found: total, count: matches.length });
    else if (total !== x.amount) issues.push({ type: 'amount', dept: x.dept, source: x.source, expected: x.amount, found: total });
    else if (matches[0].category !== x.category) issues.push({ type: 'category', dept: x.dept, source: x.source, expected: x.category, found: matches[0].category });
  }
  for (const l of ledger) {
    if (!used.has(l.id)) issues.push({ type: 'orphan', dept: l.created_by === 'نظام الأفراح' ? 'weddings' : l.created_by === 'نظام الأكاديمي' ? 'academy' : 'production', source: l.title, found: r2(l.amount) });
  }
  // module totals vs ledger totals (all time)
  const sum = (dept: string, inc: boolean) => r2(expected.filter((x) => x.dept === dept && INCOME_CATS.includes(x.category) === inc).reduce((n, x) => n + x.amount, 0));
  const lsum = (dept: string, inc: boolean) => r2(ledger.filter((l: any) => (l.created_by === 'نظام الأفراح' ? 'weddings' : l.created_by === 'نظام الأكاديمي' ? 'academy' : 'production') === dept && INCOME_CATS.includes(l.category) === inc)
    .reduce((n: number, l: any) => n + Number(l.amount), 0));
  const checks = ['weddings', 'academy', 'production'].map((d) => ({
    dept: d, label: DEPARTMENTS[d],
    module_income: sum(d, true), ledger_income: lsum(d, true), module_expenses: sum(d, false), ledger_expenses: lsum(d, false),
    ok: sum(d, true) === lsum(d, true) && sum(d, false) === lsum(d, false),
  }));
  const reward = await getAll(`SELECT COALESCE(SUM(amount),0) AS s FROM expenses WHERE category = 'مكافآت_مصروفة'`);
  return { ok: issues.length === 0, issues, checks, expected_count: expected.length, ledger_count: ledger.length,
    notes: Number(reward[0]?.s || 0) > 0 ? [`صرف المكافآت (${r2(reward[0].s)} ₪) لا يُحسب مصروفاً مرة ثانية، لأن المكافأة سُجّلت مصروفاً عند منحها.`] : [] };
}

// Rebuild every department-generated ledger row from the department records
export async function repairLedger() {
  const expected = await expectedRows();
  await rawQuery(`DELETE FROM expenses WHERE created_by IN ($1, $2, $3)`, SYSTEMS);
  for (const x of expected) {
    await run('INSERT INTO expenses (title, amount, category, date, created_by, department) VALUES (?, ?, ?, ?, ?, ?)',
      [x.title, x.amount, x.category, x.date || today(), x.created_by, x.dept]);
  }
  return { rebuilt: expected.length };
}

export function registerFinanceRoutes(app: Express, logError: (m: string, p: string, e: any) => void) {
  const fail = (req: any, res: any, e: any) => { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); };

  app.get('/api/finance/departments', async (req, res) => {
    try { const { from, to } = range(req.query); res.json(await departmentTotals(from, to)); } catch (e) { fail(req, res, e); }
  });
  // last 6 months per department, for trends
  app.get('/api/finance/departments/trend', async (req, res) => {
    try {
      const months: string[] = [];
      const d = new Date(); d.setDate(1);
      for (let i = 5; i >= 0; i--) { const t = new Date(d.getFullYear(), d.getMonth() - i, 1); months.push(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`); }
      const out = [];
      for (const m of months) out.push({ month: m, ...(await departmentTotals(`${m}-01`, `${m}-31`)) });
      res.json(out);
    } catch (e) { fail(req, res, e); }
  });
  app.get('/api/finance/audit', async (req, res) => {
    try { res.json(await auditLedger()); } catch (e) { fail(req, res, e); }
  });
  app.post('/api/finance/audit/repair', async (req, res) => {
    try { const r = await repairLedger(); res.json({ ...r, audit: await auditLedger() }); } catch (e) { fail(req, res, e); }
  });
}
