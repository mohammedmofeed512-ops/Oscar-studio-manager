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
  // who paid it (a team member out of pocket → owed back) and from which money account
  await q(`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS paid_by INTEGER`);
  await q(`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS from_account INTEGER`);
  await q(`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS reimbursed_at TEXT`);
  await q(`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS reimbursed_from INTEGER`);
  await q(`ALTER TABLE expenses ADD COLUMN IF NOT EXISTS logged_at TEXT`);
  // money accounts (owners only): bank, wallets, cash — balance = last snapshot ± later movements
  await q(`CREATE TABLE IF NOT EXISTS fin_accounts (id SERIAL PRIMARY KEY, name TEXT NOT NULL, kind TEXT DEFAULT 'bank', sort INTEGER DEFAULT 0, active INTEGER DEFAULT 1, created_at TEXT)`);
  await q(`CREATE TABLE IF NOT EXISTS fin_balance_updates (id SERIAL PRIMARY KEY, account_id INTEGER NOT NULL, amount REAL NOT NULL, at TEXT NOT NULL, by_name TEXT, note TEXT)`);
  await q(`CREATE TABLE IF NOT EXISTS fin_transfers (id SERIAL PRIMARY KEY, from_account INTEGER NOT NULL, to_account INTEGER NOT NULL, amount REAL NOT NULL, date TEXT, at TEXT NOT NULL, by_name TEXT, note TEXT)`);
}

// Current balance of every money account: its latest snapshot, then every movement recorded after it
export async function accountBalances() {
  const accounts = await getAll(`SELECT * FROM fin_accounts WHERE COALESCE(active, 1) = 1 ORDER BY sort, id`);
  const out = [];
  for (const a of accounts) {
    const snap = (await getAll(`SELECT * FROM fin_balance_updates WHERE account_id = ? ORDER BY at DESC, id DESC LIMIT 1`, [a.id]))[0];
    const since = snap?.at || '';
    const n = async (sql: string, p: any[]) => Number((await getAll(sql, p))[0]?.v || 0);
    const tin = await n(`SELECT COALESCE(SUM(amount),0) AS v FROM fin_transfers WHERE to_account = ? AND at > ?`, [a.id, since]);
    const tout = await n(`SELECT COALESCE(SUM(amount),0) AS v FROM fin_transfers WHERE from_account = ? AND at > ?`, [a.id, since]);
    const spent = await n(`SELECT COALESCE(SUM(amount),0) AS v FROM expenses WHERE from_account = ? AND COALESCE(logged_at, date || 'T23:59') > ? AND category NOT IN ('إيرادات_مشروع','إيرادات_مهمة')`, [a.id, since]);
    const received = await n(`SELECT COALESCE(SUM(amount),0) AS v FROM expenses WHERE from_account = ? AND COALESCE(logged_at, date || 'T23:59') > ? AND category IN ('إيرادات_مشروع','إيرادات_مهمة')`, [a.id, since]);
    const repaid = await n(`SELECT COALESCE(SUM(amount),0) AS v FROM expenses WHERE reimbursed_from = ? AND reimbursed_at > ?`, [a.id, since]);
    const moved = tin - tout - spent + received - repaid;
    out.push({ ...a, snapshot: snap ? Number(snap.amount) : null, snapshot_at: snap?.at || null, snapshot_by: snap?.by_name || null,
      moved: r2(moved), balance: r2((snap ? Number(snap.amount) : 0) + moved) });
  }
  return { accounts: out, total: r2(out.reduce((t, a) => t + a.balance, 0)) };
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
  const now = () => new Date().toISOString();
  const bad = (res: any, m: string) => res.status(400).json({ error: m });

  // ---- Money accounts & balances (owners only — the server never sends these rows to anyone else)
  app.get('/api/balances', async (req, res) => {
    try { res.json(await accountBalances()); } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/balances/accounts', async (req, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      if (!name) return bad(res, 'اكتب اسم الحساب');
      const kind = ['bank', 'wallet', 'cash'].includes(req.body.kind) ? req.body.kind : 'bank';
      const sort = Number((await getAll('SELECT COALESCE(MAX(sort),0) AS m FROM fin_accounts'))[0]?.m || 0) + 1;
      const r = await run('INSERT INTO fin_accounts (name, kind, sort, active, created_at) VALUES (?, ?, ?, 1, ?)', [name, kind, sort, now()]);
      res.json({ id: r.id });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });
  app.put('/api/balances/accounts/:id', async (req, res) => {
    try {
      const a = (await getAll('SELECT * FROM fin_accounts WHERE id = ?', [Number(req.params.id)]))[0];
      if (!a) return res.status(404).json({ error: 'غير موجود' });
      const b = req.body || {};
      await run('UPDATE fin_accounts SET name = ?, kind = ?, sort = ?, active = ? WHERE id = ?',
        [b.name ?? a.name, b.kind ?? a.kind, b.sort ?? a.sort, b.active === undefined ? a.active : (b.active ? 1 : 0), a.id]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/balances/update', async (req, res) => {
    try {
      const { account_id, amount, note, by_name } = req.body || {};
      if (!account_id || amount === '' || amount == null || isNaN(Number(amount))) return bad(res, 'اختر الحساب واكتب الرصيد');
      const r = await run('INSERT INTO fin_balance_updates (account_id, amount, at, by_name, note) VALUES (?, ?, ?, ?, ?)',
        [Number(account_id), Number(amount), now(), by_name || null, note || null]);
      res.json({ id: r.id });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });
  app.post('/api/balances/transfer', async (req, res) => {
    try {
      const { from_account, to_account, amount, date, note, by_name } = req.body || {};
      if (!from_account || !to_account || Number(from_account) === Number(to_account)) return bad(res, 'اختر حسابين مختلفين');
      if (!(Number(amount) > 0)) return bad(res, 'اكتب المبلغ');
      const r = await run('INSERT INTO fin_transfers (from_account, to_account, amount, date, at, by_name, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [Number(from_account), Number(to_account), Number(amount), date || today(), now(), by_name || null, note || null]);
      res.json({ id: r.id });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });
  app.delete('/api/balances/:kind/:id', async (req, res) => {
    try {
      const t = req.params.kind === 'update' ? 'fin_balance_updates' : req.params.kind === 'transfer' ? 'fin_transfers' : null;
      if (!t) return res.status(404).json({ error: 'غير موجود' });
      await run(`DELETE FROM ${t} WHERE id = ?`, [Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });
  // Everything that happened on one account, newest first
  app.get('/api/balances/:id/history', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const names = Object.fromEntries((await getAll('SELECT id, name FROM fin_accounts')).map((a: any) => [a.id, a.name]));
      const ups = (await getAll('SELECT * FROM fin_balance_updates WHERE account_id = ?', [id])).map((u: any) => ({ type: 'update', id: u.id, at: u.at, amount: Number(u.amount), by_name: u.by_name, note: u.note, label: 'تحديث الرصيد' }));
      const trs = (await getAll('SELECT * FROM fin_transfers WHERE from_account = ? OR to_account = ?', [id, id])).map((t: any) => {
        const out = Number(t.from_account) === id;
        return { type: 'transfer', id: t.id, at: t.at, date: t.date, amount: out ? -Number(t.amount) : Number(t.amount), by_name: t.by_name, note: t.note,
          label: out ? `تحويل إلى ${names[t.to_account] || '—'}` : `تحويل من ${names[t.from_account] || '—'}` };
      });
      const exs = (await getAll(`SELECT * FROM expenses WHERE from_account = ? OR reimbursed_from = ?`, [id, id])).map((e: any) => {
        const income = INCOME_CATS.includes(e.category);
        if (Number(e.reimbursed_from) === id && Number(e.from_account) !== id) return { type: 'repay', id: e.id, at: e.reimbursed_at, amount: -Number(e.amount), label: `سداد مستحق: ${e.title}` };
        return { type: 'expense', id: e.id, at: e.logged_at || `${e.date}T23:59`, date: e.date, amount: income ? Number(e.amount) : -Number(e.amount), label: e.title };
      });
      res.json([...ups, ...trs, ...exs].sort((a, b) => String(b.at).localeCompare(String(a.at))));
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

  // ---- Money a team member paid out of pocket for the studio, still owed back to them
  app.get('/api/reimbursements', async (req, res) => {
    try {
      const rows = await getAll(`SELECT e.id, e.title, e.amount, e.date, e.paid_by, e.reimbursed_at, t.name AS paid_by_name
        FROM expenses e LEFT JOIN team t ON t.id = e.paid_by WHERE e.paid_by IS NOT NULL AND e.reimbursed_at IS NULL ORDER BY e.date`);
      res.json(rows);
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });
  app.put('/api/reimbursements/:id', async (req, res) => {
    try {
      const undo = !!req.body?.undo;
      await run('UPDATE expenses SET reimbursed_at = ?, reimbursed_from = ? WHERE id = ?',
        [undo ? null : now(), undo || !req.body?.account_id ? null : Number(req.body.account_id), Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); }
  });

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
