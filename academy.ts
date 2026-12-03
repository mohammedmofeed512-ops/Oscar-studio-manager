// Oscar Academy department (أوسكار أكاديمي)
// Courses with sections, students, fees/discounts, payments (linked to finance as income),
// course costs (linked to finance as expenses), marketing budget, duration and session hours.
import type { Express } from 'express';
import { getAll, getOne, run } from './pgdb.js';

export const COURSE_STATUSES = ['planned', 'marketing', 'registration', 'running', 'finished', 'cancelled'];
export const COST_CATEGORIES: Record<string, { label: string; finance: string }> = {
  internet: { label: 'إنترنت', finance: 'general' },
  electricity: { label: 'كهرباء', finance: 'general' },
  marketing: { label: 'تسويق', finance: 'marketing' },
  venue: { label: 'حجز قاعات / مساحات تدريبية', finance: 'rent' },
  rewards: { label: 'مكافآت', finance: 'مكافآت' },
  certificates: { label: 'شهادات', finance: 'general' },
  hospitality: { label: 'ضيافة', finance: 'hospitality' },
  materials: { label: 'مواد وأدوات', finance: 'equipment' },
  other: { label: 'أخرى', finance: 'general' },
};

const today = () => new Date().toLocaleDateString('en-CA');

export async function initAcademySchema(q: (sql: string) => Promise<any>) {
  await q(`
    CREATE TABLE IF NOT EXISTS academy_courses (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      trainer TEXT,
      status TEXT DEFAULT 'planned',
      start_date TEXT,
      end_date TEXT,
      sessions_count INTEGER DEFAULT 0,
      session_hours REAL DEFAULT 0,
      fee REAL DEFAULT 0,
      marketing_done INTEGER DEFAULT 0,
      marketing_budget REAL DEFAULT 0,
      marketing_notes TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS academy_sections (
      id SERIAL PRIMARY KEY,
      course_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      schedule TEXT,
      location TEXT,
      capacity INTEGER,
      trainer TEXT
    );
    CREATE TABLE IF NOT EXISTS academy_students (
      id SERIAL PRIMARY KEY,
      course_id INTEGER NOT NULL,
      section_id INTEGER,
      name TEXT NOT NULL,
      phone TEXT,
      fee REAL,
      discount REAL DEFAULT 0,
      discount_reason TEXT,
      status TEXT DEFAULT 'active',
      certificate INTEGER DEFAULT 0,
      notes TEXT,
      joined_at TEXT
    );
    CREATE TABLE IF NOT EXISTS academy_payments (
      id SERIAL PRIMARY KEY,
      course_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      kind TEXT DEFAULT 'installment',
      date TEXT NOT NULL,
      note TEXT
    );
    CREATE TABLE IF NOT EXISTS academy_costs (
      id SERIAL PRIMARY KEY,
      course_id INTEGER NOT NULL,
      category TEXT DEFAULT 'other',
      title TEXT,
      amount REAL NOT NULL,
      date TEXT,
      note TEXT
    );
  `);
}

// Fee due from one student after discount (withdrawn students owe only what they already paid)
function studentDue(s: any, courseFee: number) {
  const fee = s.fee != null ? Number(s.fee) : courseFee;
  return Math.max(0, fee - Number(s.discount || 0));
}

async function courseSummary(c: any) {
  const [students, payments, costs, sections] = await Promise.all([
    getAll('SELECT * FROM academy_students WHERE course_id = ? ORDER BY name', [c.id]),
    getAll('SELECT * FROM academy_payments WHERE course_id = ?', [c.id]),
    getAll('SELECT * FROM academy_costs WHERE course_id = ?', [c.id]),
    getAll('SELECT * FROM academy_sections WHERE course_id = ? ORDER BY id', [c.id]),
  ]);
  const courseFee = Number(c.fee || 0);
  const paidBy = new Map<number, number>();
  for (const p of payments) paidBy.set(p.student_id, (paidBy.get(p.student_id) || 0) + Number(p.amount));
  let expected = 0, collected = 0, discounts = 0, full = 0, partial = 0, unpaid = 0;
  const active = students.filter((s: any) => s.status !== 'withdrawn');
  for (const s of students) {
    const paid = paidBy.get(s.id) || 0;
    collected += paid;
    if (s.status === 'withdrawn') continue;
    const due = studentDue(s, courseFee);
    expected += due;
    discounts += Number(s.discount || 0);
    if (paid >= due && due > 0) full++; else if (paid > 0) partial++; else unpaid++;
  }
  const costByCat: Record<string, number> = {};
  for (const k of costs) costByCat[k.category] = (costByCat[k.category] || 0) + Number(k.amount);
  const totalCosts = costs.reduce((n: number, k: any) => n + Number(k.amount), 0);
  const marketingSpent = costByCat.marketing || 0;
  return {
    students_count: active.length,
    withdrawn_count: students.length - active.length,
    sections_count: sections.length,
    sections: sections.map((sec: any) => ({ ...sec, students: active.filter((s: any) => s.section_id === sec.id).length })),
    unassigned: active.filter((s: any) => !s.section_id).length,
    total_hours: Number(c.sessions_count || 0) * Number(c.session_hours || 0),
    expected, collected, outstanding: Math.max(0, expected - collected), discounts,
    paid_full: full, paid_partial: partial, unpaid,
    costs_total: totalCosts, costs_by_category: costByCat,
    marketing_spent: marketingSpent,
    marketing_remaining: Number(c.marketing_budget || 0) - marketingSpent,
    profit: collected - totalCosts,
    expected_profit: expected - totalCosts,
  };
}

export function registerAcademyRoutes(app: Express, logError: (m: string, p: string, e: any) => void) {
  const fail = (req: any, res: any, e: any) => { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); };

  const courseFields = (b: any) => [
    b.name, b.description || null, b.trainer || null, b.status || 'planned', b.start_date || null, b.end_date || null,
    Number(b.sessions_count) || 0, Number(b.session_hours) || 0, Number(b.fee) || 0,
    b.marketing_done ? 1 : 0, Number(b.marketing_budget) || 0, b.marketing_notes || null, b.notes || null,
  ];

  // ---------------- Courses ----------------
  app.get('/api/academy/courses', async (req, res) => {
    try {
      const rows = await getAll(`SELECT * FROM academy_courses ORDER BY COALESCE(start_date, created_at) DESC`);
      const out = [];
      for (const c of rows) out.push({ ...c, ...(await courseSummary(c)) });
      res.json(out);
    } catch (e) { fail(req, res, e); }
  });

  app.get('/api/academy/courses/:id', async (req, res) => {
    try {
      const c = await getOne('SELECT * FROM academy_courses WHERE id = ?', [Number(req.params.id)]);
      if (!c) return res.status(404).json({ error: 'غير موجودة' });
      const summary = await courseSummary(c);
      const students = await getAll('SELECT * FROM academy_students WHERE course_id = ? ORDER BY section_id NULLS LAST, name', [c.id]);
      const payments = await getAll('SELECT * FROM academy_payments WHERE course_id = ? ORDER BY date, id', [c.id]);
      const costs = await getAll('SELECT * FROM academy_costs WHERE course_id = ? ORDER BY date, id', [c.id]);
      const paidBy = new Map<number, number>();
      for (const p of payments) paidBy.set(p.student_id, (paidBy.get(p.student_id) || 0) + Number(p.amount));
      const st = students.map((s: any) => {
        const due = studentDue(s, Number(c.fee || 0));
        const paid = paidBy.get(s.id) || 0;
        return { ...s, due, paid, remaining: s.status === 'withdrawn' ? 0 : Math.max(0, due - paid),
          pay_status: s.status === 'withdrawn' ? 'withdrawn' : paid >= due && due > 0 ? 'full' : paid > 0 ? 'partial' : 'unpaid',
          payments: payments.filter((p: any) => p.student_id === s.id) };
      });
      res.json({ ...c, ...summary, students: st, costs });
    } catch (e) { fail(req, res, e); }
  });

  app.post('/api/academy/courses', async (req, res) => {
    try {
      if (!req.body.name) return res.status(400).json({ error: 'اسم الدورة مطلوب' });
      const r = await run(`INSERT INTO academy_courses (name, description, trainer, status, start_date, end_date, sessions_count, session_hours, fee,
        marketing_done, marketing_budget, marketing_notes, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, courseFields(req.body));
      // sections requested at creation
      const n = Math.max(0, Math.min(20, Number(req.body.sections_count) || 0));
      const letters = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح', 'ط', 'ي'];
      for (let i = 0; i < n; i++) await run('INSERT INTO academy_sections (course_id, name) VALUES (?, ?)', [r.id, `شعبة ${letters[i] || i + 1}`]);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });

  app.put('/api/academy/courses/:id', async (req, res) => {
    try {
      await run(`UPDATE academy_courses SET name = ?, description = ?, trainer = ?, status = ?, start_date = ?, end_date = ?, sessions_count = ?,
        session_hours = ?, fee = ?, marketing_done = ?, marketing_budget = ?, marketing_notes = ?, notes = ? WHERE id = ?`,
        [...courseFields(req.body), Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  app.delete('/api/academy/courses/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%[دورة:${id} %`]);
      for (const t of ['academy_sections', 'academy_students', 'academy_payments', 'academy_costs']) await run(`DELETE FROM ${t} WHERE course_id = ?`, [id]);
      await run('DELETE FROM academy_courses WHERE id = ?', [id]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Sections (الشعب) ----------------
  app.post('/api/academy/courses/:id/sections', async (req, res) => {
    try {
      const { name, schedule, location, capacity, trainer } = req.body;
      if (!name) return res.status(400).json({ error: 'اسم الشعبة مطلوب' });
      const r = await run('INSERT INTO academy_sections (course_id, name, schedule, location, capacity, trainer) VALUES (?, ?, ?, ?, ?, ?)',
        [Number(req.params.id), name, schedule || null, location || null, Number(capacity) || null, trainer || null]);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.put('/api/academy/sections/:id', async (req, res) => {
    try {
      const { name, schedule, location, capacity, trainer } = req.body;
      await run('UPDATE academy_sections SET name = ?, schedule = ?, location = ?, capacity = ?, trainer = ? WHERE id = ?',
        [name, schedule || null, location || null, Number(capacity) || null, trainer || null, Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });
  app.delete('/api/academy/sections/:id', async (req, res) => {
    try {
      await run('UPDATE academy_students SET section_id = NULL WHERE section_id = ?', [Number(req.params.id)]);
      await run('DELETE FROM academy_sections WHERE id = ?', [Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Students ----------------
  const studentFields = (b: any) => [
    b.section_id ? Number(b.section_id) : null, b.name, b.phone || null,
    b.fee === '' || b.fee == null ? null : Number(b.fee), Number(b.discount) || 0, b.discount_reason || null,
    b.status || 'active', b.certificate ? 1 : 0, b.notes || null,
  ];
  app.post('/api/academy/courses/:id/students', async (req, res) => {
    try {
      if (!req.body.name) return res.status(400).json({ error: 'اسم الطالب مطلوب' });
      const r = await run(`INSERT INTO academy_students (section_id, name, phone, fee, discount, discount_reason, status, certificate, notes, course_id, joined_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [...studentFields(req.body), Number(req.params.id), req.body.joined_at || today()]);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.put('/api/academy/students/:id', async (req, res) => {
    try {
      await run(`UPDATE academy_students SET section_id = ?, name = ?, phone = ?, fee = ?, discount = ?, discount_reason = ?, status = ?, certificate = ?, notes = ?
        WHERE id = ?`, [...studentFields(req.body), Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });
  app.delete('/api/academy/students/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const paid = await getOne('SELECT COUNT(*) AS n FROM academy_payments WHERE student_id = ?', [id]);
      if (Number(paid?.n) > 0 && !req.query.force) return res.status(409).json({ error: 'للطالب دفعات مسجلة — الأفضل تغيير حالته إلى "منسحب" بدل الحذف', needs_force: true });
      for (const p of await getAll('SELECT id FROM academy_payments WHERE student_id = ?', [id])) await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%[قسط:${p.id}]`]);
      await run('DELETE FROM academy_payments WHERE student_id = ?', [id]);
      await run('DELETE FROM academy_students WHERE id = ?', [id]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Student payments (income) ----------------
  app.post('/api/academy/students/:id/payments', async (req, res) => {
    try {
      const s = await getOne('SELECT s.*, c.name AS course_name FROM academy_students s JOIN academy_courses c ON c.id = s.course_id WHERE s.id = ?', [Number(req.params.id)]);
      if (!s) return res.status(404).json({ error: 'غير موجود' });
      const amount = Number(req.body.amount);
      if (!(amount > 0)) return res.status(400).json({ error: 'أدخل مبلغاً صحيحاً' });
      const d = req.body.date || today();
      const kind = ['deposit', 'installment', 'full'].includes(req.body.kind) ? req.body.kind : 'installment';
      const r = await run('INSERT INTO academy_payments (course_id, student_id, amount, kind, date, note) VALUES (?, ?, ?, ?, ?, ?)', [s.course_id, s.id, amount, kind, d, req.body.note || null]);
      const label = kind === 'full' ? 'رسوم كاملة' : kind === 'deposit' ? 'دفعة أولى' : 'قسط';
      await run('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)',
        [`${label} — ${s.name} — دورة ${s.course_name} [دورة:${s.course_id} ] [قسط:${r.id}]`, amount, 'إيرادات_مشروع', d, 'نظام الأكاديمي']);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.delete('/api/academy/payments/:id', async (req, res) => {
    try {
      await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%[قسط:${Number(req.params.id)}]`]);
      await run('DELETE FROM academy_payments WHERE id = ?', [Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Course costs (expenses) ----------------
  app.post('/api/academy/courses/:id/costs', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const c = await getOne('SELECT name FROM academy_courses WHERE id = ?', [id]);
      if (!c) return res.status(404).json({ error: 'غير موجودة' });
      const amount = Number(req.body.amount);
      if (!(amount > 0)) return res.status(400).json({ error: 'أدخل مبلغاً صحيحاً' });
      const cat = COST_CATEGORIES[req.body.category] ? req.body.category : 'other';
      const d = req.body.date || today();
      const r = await run('INSERT INTO academy_costs (course_id, category, title, amount, date, note) VALUES (?, ?, ?, ?, ?, ?)', [id, cat, req.body.title || null, amount, d, req.body.note || null]);
      await run('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)',
        [`${COST_CATEGORIES[cat].label}${req.body.title ? ` — ${req.body.title}` : ''} — دورة ${c.name} [دورة:${id} تكلفة:${r.id}]`, amount, COST_CATEGORIES[cat].finance, d, 'نظام الأكاديمي']);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.delete('/api/academy/costs/:id', async (req, res) => {
    try {
      await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%تكلفة:${Number(req.params.id)}]`]);
      await run('DELETE FROM academy_costs WHERE id = ?', [Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Overview ----------------
  app.get('/api/academy/overview', async (req, res) => {
    try {
      const courses = await getAll(`SELECT * FROM academy_courses WHERE status <> 'cancelled' ORDER BY COALESCE(start_date, created_at)`);
      const list = [];
      for (const c of courses) list.push({ ...c, ...(await courseSummary(c)) });
      const open = list.filter((c) => c.status !== 'finished');
      const debtors = await getAll(`
        SELECT s.id, s.name, s.phone, c.id AS course_id, c.name AS course_name, COALESCE(s.fee, c.fee) - COALESCE(s.discount,0) AS due,
          COALESCE((SELECT SUM(amount) FROM academy_payments p WHERE p.student_id = s.id),0) AS paid
        FROM academy_students s JOIN academy_courses c ON c.id = s.course_id
        WHERE s.status <> 'withdrawn' AND c.status <> 'cancelled'`);
      res.json({
        courses: list,
        totals: {
          running: list.filter((c) => c.status === 'running').length,
          open: open.length,
          students: open.reduce((n, c) => n + c.students_count, 0),
          collected: open.reduce((n, c) => n + c.collected, 0),
          outstanding: open.reduce((n, c) => n + c.outstanding, 0),
          costs: open.reduce((n, c) => n + c.costs_total, 0),
        },
        debtors: debtors.map((d: any) => ({ ...d, remaining: Number(d.due) - Number(d.paid) })).filter((d: any) => d.remaining > 0)
          .sort((a: any, b: any) => b.remaining - a.remaining).slice(0, 15),
      });
    } catch (e) { fail(req, res, e); }
  });
}
