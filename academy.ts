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

export const SALES_CHANNELS: Record<string, string> = {
  instagram: 'إنستغرام', facebook: 'فيسبوك', whatsapp: 'واتساب', tiktok: 'تيك توك', youtube: 'يوتيوب',
  website: 'الموقع الإلكتروني', platform: 'منصة تعليمية', referral: 'توصية / معارف', direct: 'مباشر في الاستوديو', other: 'أخرى',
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
    CREATE TABLE IF NOT EXISTS academy_addons (
      id SERIAL PRIMARY KEY,
      course_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      price REAL DEFAULT 0,
      notes TEXT
    );
    CREATE TABLE IF NOT EXISTS academy_student_addons (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL,
      addon_id INTEGER NOT NULL,
      UNIQUE (student_id, addon_id)
    );
    CREATE TABLE IF NOT EXISTS recorded_courses (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      trainer TEXT,
      price REAL DEFAULT 0,
      platform TEXT,
      link TEXT,
      hours REAL,
      status TEXT DEFAULT 'active',
      marketing_budget REAL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS recorded_sales (
      id SERIAL PRIMARY KEY,
      course_id INTEGER NOT NULL,
      buyer_name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      channel TEXT DEFAULT 'other',
      price REAL DEFAULT 0,
      paid REAL DEFAULT 0,
      date TEXT,
      note TEXT
    );
    CREATE TABLE IF NOT EXISTS recorded_marketing (
      id SERIAL PRIMARY KEY,
      course_id INTEGER NOT NULL,
      channel TEXT DEFAULT 'other',
      title TEXT,
      amount REAL NOT NULL,
      date TEXT
    );
  `);
  await q(`ALTER TABLE academy_sections ADD COLUMN IF NOT EXISTS min_students INTEGER`);
  await q(`ALTER TABLE academy_courses ADD COLUMN IF NOT EXISTS section_min INTEGER`);
  await q(`ALTER TABLE academy_courses ADD COLUMN IF NOT EXISTS section_max INTEGER`);
  for (const col of ['email', 'address', 'guardian_phone', 'source']) {
    await q(`ALTER TABLE academy_students ADD COLUMN IF NOT EXISTS ${col} TEXT`);
  }
}

// Fee due from one student after discount (withdrawn students owe only what they already paid)
function studentDue(s: any, courseFee: number, addonsTotal = 0) {
  const fee = s.fee != null ? Number(s.fee) : courseFee;
  return Math.max(0, fee + addonsTotal - Number(s.discount || 0));
}

async function addonTotals(courseId: number) {
  const rows = await getAll(`SELECT sa.student_id, sa.addon_id, a.price FROM academy_student_addons sa
    JOIN academy_addons a ON a.id = sa.addon_id WHERE a.course_id = ?`, [courseId]);
  const total = new Map<number, number>(), ids = new Map<number, number[]>();
  for (const r of rows) {
    total.set(r.student_id, (total.get(r.student_id) || 0) + Number(r.price || 0));
    ids.set(r.student_id, [...(ids.get(r.student_id) || []), r.addon_id]);
  }
  return { total, ids };
}

// below_min | ok | full (and how many seats are left / missing)
function sectionState(sec: any, count: number) {
  const max = sec.capacity ? Number(sec.capacity) : null;
  const min = sec.min_students ? Number(sec.min_students) : null;
  const state = max != null && count >= max ? 'full' : min != null && count < min ? 'below_min' : 'ok';
  return { students: count, state, seats_left: max != null ? Math.max(0, max - count) : null, missing_to_min: min != null ? Math.max(0, min - count) : 0 };
}

async function courseSummary(c: any) {
  const [students, payments, costs, sections] = await Promise.all([
    getAll('SELECT * FROM academy_students WHERE course_id = ? ORDER BY name', [c.id]),
    getAll('SELECT * FROM academy_payments WHERE course_id = ?', [c.id]),
    getAll('SELECT * FROM academy_costs WHERE course_id = ?', [c.id]),
    getAll('SELECT * FROM academy_sections WHERE course_id = ? ORDER BY id', [c.id]),
  ]);
  const courseFee = Number(c.fee || 0);
  const addons = await addonTotals(c.id);
  const paidBy = new Map<number, number>();
  for (const p of payments) paidBy.set(p.student_id, (paidBy.get(p.student_id) || 0) + Number(p.amount));
  let expected = 0, collected = 0, discounts = 0, full = 0, partial = 0, unpaid = 0;
  const active = students.filter((s: any) => s.status !== 'withdrawn');
  for (const s of students) {
    const paid = paidBy.get(s.id) || 0;
    collected += paid;
    if (s.status === 'withdrawn') continue;
    const due = studentDue(s, courseFee, addons.total.get(s.id) || 0);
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
    sections: sections.map((sec: any) => ({ ...sec, ...sectionState(sec, active.filter((s: any) => s.section_id === sec.id).length) })),
    sections_full: sections.filter((sec: any) => sectionState(sec, active.filter((s: any) => s.section_id === sec.id).length).state === 'full').length,
    sections_below_min: sections.filter((sec: any) => sectionState(sec, active.filter((s: any) => s.section_id === sec.id).length).state === 'below_min').length,
    capacity_total: sections.reduce((n: number, sec: any) => n + Number(sec.capacity || 0), 0),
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
    Number(b.section_min) || null, Number(b.section_max) || null,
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
      const ad = await addonTotals(c.id);
      const addonsList = await getAll('SELECT * FROM academy_addons WHERE course_id = ? ORDER BY id', [c.id]);
      const st = students.map((s: any) => {
        const due = studentDue(s, Number(c.fee || 0), ad.total.get(s.id) || 0);
        const paid = paidBy.get(s.id) || 0;
        return { ...s, due, paid, remaining: s.status === 'withdrawn' ? 0 : Math.max(0, due - paid),
          pay_status: s.status === 'withdrawn' ? 'withdrawn' : paid >= due && due > 0 ? 'full' : paid > 0 ? 'partial' : 'unpaid',
          payments: payments.filter((p: any) => p.student_id === s.id), addon_ids: ad.ids.get(s.id) || [], addons_total: ad.total.get(s.id) || 0 };
      });
      const addons = addonsList.map((a: any) => ({ ...a, subscribers: st.filter((x: any) => x.status !== 'withdrawn' && x.addon_ids.includes(a.id)).length }));
      res.json({ ...c, ...summary, students: st, costs, addons });
    } catch (e) { fail(req, res, e); }
  });

  app.post('/api/academy/courses', async (req, res) => {
    try {
      if (!req.body.name) return res.status(400).json({ error: 'اسم الدورة مطلوب' });
      const r = await run(`INSERT INTO academy_courses (name, description, trainer, status, start_date, end_date, sessions_count, session_hours, fee,
        marketing_done, marketing_budget, marketing_notes, notes, section_min, section_max) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, courseFields(req.body));
      // sections requested at creation
      const n = Math.max(0, Math.min(20, Number(req.body.sections_count) || 0));
      const letters = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح', 'ط', 'ي'];
      for (let i = 0; i < n; i++) await run('INSERT INTO academy_sections (course_id, name, min_students, capacity) VALUES (?, ?, ?, ?)',
        [r.id, `شعبة ${letters[i] || i + 1}`, Number(req.body.section_min) || null, Number(req.body.section_max) || null]);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });

  app.put('/api/academy/courses/:id', async (req, res) => {
    try {
      await run(`UPDATE academy_courses SET name = ?, description = ?, trainer = ?, status = ?, start_date = ?, end_date = ?, sessions_count = ?,
        session_hours = ?, fee = ?, marketing_done = ?, marketing_budget = ?, marketing_notes = ?, notes = ?, section_min = ?, section_max = ? WHERE id = ?`,
        [...courseFields(req.body), Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  app.delete('/api/academy/courses/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%[دورة:${id} %`]);
      await run('DELETE FROM academy_student_addons WHERE addon_id IN (SELECT id FROM academy_addons WHERE course_id = ?)', [id]);
      for (const t of ['academy_sections', 'academy_students', 'academy_payments', 'academy_costs', 'academy_addons']) await run(`DELETE FROM ${t} WHERE course_id = ?`, [id]);
      await run('DELETE FROM academy_courses WHERE id = ?', [id]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Sections (الشعب) ----------------
  app.post('/api/academy/courses/:id/sections', async (req, res) => {
    try {
      const { name, schedule, location, capacity, trainer, min_students } = req.body;
      if (!name) return res.status(400).json({ error: 'اسم الشعبة مطلوب' });
      const c = await getOne('SELECT section_min, section_max FROM academy_courses WHERE id = ?', [Number(req.params.id)]);
      const r = await run('INSERT INTO academy_sections (course_id, name, schedule, location, capacity, trainer, min_students) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [Number(req.params.id), name, schedule || null, location || null, Number(capacity) || c?.section_max || null, trainer || null, Number(min_students) || c?.section_min || null]);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.put('/api/academy/sections/:id', async (req, res) => {
    try {
      const { name, schedule, location, capacity, trainer, min_students } = req.body;
      await run('UPDATE academy_sections SET name = ?, schedule = ?, location = ?, capacity = ?, trainer = ?, min_students = ? WHERE id = ?',
        [name, schedule || null, location || null, Number(capacity) || null, trainer || null, Number(min_students) || null, Number(req.params.id)]);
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
    b.email || null, b.address || null, b.guardian_phone || null, b.source || null,
  ];
  // refuse to put a student in a full section unless confirmed
  const checkSeat = async (sectionId: any, studentId: number | null, force: boolean) => {
    if (!sectionId || force) return null;
    const sec = await getOne('SELECT * FROM academy_sections WHERE id = ?', [Number(sectionId)]);
    if (!sec?.capacity) return null;
    const n = await getOne(`SELECT COUNT(*) AS n FROM academy_students WHERE section_id = ? AND status <> 'withdrawn' AND id <> ?`, [sec.id, studentId || 0]);
    return Number(n?.n) >= Number(sec.capacity) ? `${sec.name} ممتلئة (${sec.capacity} طالب)` : null;
  };
  const saveAddons = async (studentId: number, ids: any) => {
    if (!Array.isArray(ids)) return;
    await run('DELETE FROM academy_student_addons WHERE student_id = ?', [studentId]);
    for (const a of ids) await run('INSERT INTO academy_student_addons (student_id, addon_id) VALUES (?, ?) ON CONFLICT DO NOTHING', [studentId, Number(a)]);
  };
  app.post('/api/academy/courses/:id/students', async (req, res) => {
    try {
      if (!req.body.name) return res.status(400).json({ error: 'اسم الطالب مطلوب' });
      const full = await checkSeat(req.body.section_id, null, !!req.body.force);
      if (full) return res.status(409).json({ error: full, needs_force: true });
      const r = await run(`INSERT INTO academy_students (section_id, name, phone, fee, discount, discount_reason, status, certificate, notes, email, address, guardian_phone, source, course_id, joined_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [...studentFields(req.body), Number(req.params.id), req.body.joined_at || today()]);
      await saveAddons(r.id, req.body.addon_ids);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.put('/api/academy/students/:id', async (req, res) => {
    try {
      const full = await checkSeat(req.body.section_id, Number(req.params.id), !!req.body.force);
      if (full) return res.status(409).json({ error: full, needs_force: true });
      await run(`UPDATE academy_students SET section_id = ?, name = ?, phone = ?, fee = ?, discount = ?, discount_reason = ?, status = ?, certificate = ?, notes = ?,
        email = ?, address = ?, guardian_phone = ?, source = ? WHERE id = ?`, [...studentFields(req.body), Number(req.params.id)]);
      await saveAddons(Number(req.params.id), req.body.addon_ids);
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
      await run('DELETE FROM academy_student_addons WHERE student_id = ?', [id]);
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

  // ---------------- Course add-ons (ملحقات الدورة) ----------------
  app.post('/api/academy/courses/:id/addons', async (req, res) => {
    try {
      if (!req.body.name) return res.status(400).json({ error: 'اسم الملحق مطلوب' });
      const r = await run('INSERT INTO academy_addons (course_id, name, price, notes) VALUES (?, ?, ?, ?)', [Number(req.params.id), req.body.name, Number(req.body.price) || 0, req.body.notes || null]);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.put('/api/academy/addons/:id', async (req, res) => {
    try { await run('UPDATE academy_addons SET name = ?, price = ?, notes = ? WHERE id = ?', [req.body.name, Number(req.body.price) || 0, req.body.notes || null, Number(req.params.id)]); res.json({ success: true }); }
    catch (e) { fail(req, res, e); }
  });
  app.delete('/api/academy/addons/:id', async (req, res) => {
    try {
      await run('DELETE FROM academy_student_addons WHERE addon_id = ?', [Number(req.params.id)]);
      await run('DELETE FROM academy_addons WHERE id = ?', [Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Recorded courses (الدورات المسجلة) ----------------
  const recordedSummary = async (c: any) => {
    const sales = await getAll('SELECT * FROM recorded_sales WHERE course_id = ? ORDER BY date DESC, id DESC', [c.id]);
    const marketing = await getAll('SELECT * FROM recorded_marketing WHERE course_id = ? ORDER BY date DESC, id DESC', [c.id]);
    const byChannel: Record<string, { sales: number; revenue: number; marketing: number }> = {};
    const ch = (k: string) => (byChannel[k] ||= { sales: 0, revenue: 0, marketing: 0 });
    for (const x of sales) { ch(x.channel).sales++; ch(x.channel).revenue += Number(x.paid || 0); }
    for (const m of marketing) ch(m.channel).marketing += Number(m.amount || 0);
    const revenue = sales.reduce((n: number, x: any) => n + Number(x.paid || 0), 0);
    const owed = sales.reduce((n: number, x: any) => n + Math.max(0, Number(x.price || 0) - Number(x.paid || 0)), 0);
    const mk = marketing.reduce((n: number, m: any) => n + Number(m.amount || 0), 0);
    return { sales, marketing, by_channel: byChannel, sales_count: sales.length, revenue, owed, marketing_spent: mk,
      marketing_remaining: Number(c.marketing_budget || 0) - mk, profit: revenue - mk };
  };

  app.get('/api/academy/recorded', async (req, res) => {
    try {
      const rows = await getAll('SELECT * FROM recorded_courses ORDER BY created_at DESC');
      const out = [];
      for (const c of rows) { const { sales, marketing, ...sum } = await recordedSummary(c); out.push({ ...c, ...sum }); }
      const byChannel: Record<string, { sales: number; revenue: number; marketing: number }> = {};
      for (const c of out) for (const [k, v] of Object.entries(c.by_channel as any)) {
        const t = (byChannel[k] ||= { sales: 0, revenue: 0, marketing: 0 });
        t.sales += (v as any).sales; t.revenue += (v as any).revenue; t.marketing += (v as any).marketing;
      }
      res.json({ courses: out, totals: {
        courses: out.length, active: out.filter((c) => c.status === 'active').length,
        sales: out.reduce((n, c) => n + c.sales_count, 0), revenue: out.reduce((n, c) => n + c.revenue, 0),
        owed: out.reduce((n, c) => n + c.owed, 0),
        marketing_budget: out.reduce((n, c) => n + Number(c.marketing_budget || 0), 0),
        marketing_spent: out.reduce((n, c) => n + c.marketing_spent, 0),
      }, by_channel: byChannel, channels: SALES_CHANNELS });
    } catch (e) { fail(req, res, e); }
  });

  app.get('/api/academy/recorded/:id', async (req, res) => {
    try {
      const c = await getOne('SELECT * FROM recorded_courses WHERE id = ?', [Number(req.params.id)]);
      if (!c) return res.status(404).json({ error: 'غير موجودة' });
      res.json({ ...c, ...(await recordedSummary(c)), channels: SALES_CHANNELS });
    } catch (e) { fail(req, res, e); }
  });

  const recFields = (b: any) => [b.name, b.description || null, b.trainer || null, Number(b.price) || 0, b.platform || null, b.link || null,
    Number(b.hours) || null, b.status || 'active', Number(b.marketing_budget) || 0];
  app.post('/api/academy/recorded', async (req, res) => {
    try {
      if (!req.body.name) return res.status(400).json({ error: 'اسم الدورة مطلوب' });
      const r = await run('INSERT INTO recorded_courses (name, description, trainer, price, platform, link, hours, status, marketing_budget) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', recFields(req.body));
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.put('/api/academy/recorded/:id', async (req, res) => {
    try {
      await run('UPDATE recorded_courses SET name = ?, description = ?, trainer = ?, price = ?, platform = ?, link = ?, hours = ?, status = ?, marketing_budget = ? WHERE id = ?', [...recFields(req.body), Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });
  app.delete('/api/academy/recorded/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%[مسجلة:${id} %`]);
      await run('DELETE FROM recorded_sales WHERE course_id = ?', [id]);
      await run('DELETE FROM recorded_marketing WHERE course_id = ?', [id]);
      await run('DELETE FROM recorded_courses WHERE id = ?', [id]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // a sale: income = what the buyer actually paid
  const syncSaleIncome = async (saleId: number) => {
    const x = await getOne('SELECT s.*, c.name AS course_name FROM recorded_sales s JOIN recorded_courses c ON c.id = s.course_id WHERE s.id = ?', [saleId]);
    await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%بيع:${saleId}]`]);
    if (x && Number(x.paid) > 0) {
      await run('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)',
        [`بيع دورة مسجلة "${x.course_name}" — ${x.buyer_name} (${SALES_CHANNELS[x.channel] || x.channel}) [مسجلة:${x.course_id} بيع:${saleId}]`, Number(x.paid), 'إيرادات_مشروع', x.date || today(), 'نظام الأكاديمي']);
    }
  };
  const saleFields = (b: any, c: any) => [b.buyer_name, b.phone || null, b.email || null, SALES_CHANNELS[b.channel] ? b.channel : 'other',
    b.price === '' || b.price == null ? Number(c?.price || 0) : Number(b.price), b.paid === '' || b.paid == null ? (b.price === '' || b.price == null ? Number(c?.price || 0) : Number(b.price)) : Number(b.paid),
    b.date || today(), b.note || null];
  app.post('/api/academy/recorded/:id/sales', async (req, res) => {
    try {
      const c = await getOne('SELECT * FROM recorded_courses WHERE id = ?', [Number(req.params.id)]);
      if (!c) return res.status(404).json({ error: 'غير موجودة' });
      if (!req.body.buyer_name) return res.status(400).json({ error: 'اسم المشتري مطلوب' });
      const r = await run('INSERT INTO recorded_sales (buyer_name, phone, email, channel, price, paid, date, note, course_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [...saleFields(req.body, c), c.id]);
      await syncSaleIncome(r.id);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.put('/api/academy/recorded-sales/:id', async (req, res) => {
    try {
      const x = await getOne('SELECT * FROM recorded_sales WHERE id = ?', [Number(req.params.id)]);
      if (!x) return res.status(404).json({ error: 'غير موجود' });
      const c = await getOne('SELECT * FROM recorded_courses WHERE id = ?', [x.course_id]);
      await run('UPDATE recorded_sales SET buyer_name = ?, phone = ?, email = ?, channel = ?, price = ?, paid = ?, date = ?, note = ? WHERE id = ?', [...saleFields({ ...x, ...req.body }, c), x.id]);
      await syncSaleIncome(x.id);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });
  app.delete('/api/academy/recorded-sales/:id', async (req, res) => {
    try {
      await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%بيع:${Number(req.params.id)}]`]);
      await run('DELETE FROM recorded_sales WHERE id = ?', [Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  app.post('/api/academy/recorded/:id/marketing', async (req, res) => {
    try {
      const c = await getOne('SELECT * FROM recorded_courses WHERE id = ?', [Number(req.params.id)]);
      if (!c) return res.status(404).json({ error: 'غير موجودة' });
      const amount = Number(req.body.amount);
      if (!(amount > 0)) return res.status(400).json({ error: 'أدخل مبلغاً صحيحاً' });
      const ch = SALES_CHANNELS[req.body.channel] ? req.body.channel : 'other';
      const d = req.body.date || today();
      const r = await run('INSERT INTO recorded_marketing (course_id, channel, title, amount, date) VALUES (?, ?, ?, ?, ?)', [c.id, ch, req.body.title || null, amount, d]);
      await run('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)',
        [`تسويق دورة مسجلة "${c.name}" — ${SALES_CHANNELS[ch]}${req.body.title ? ` — ${req.body.title}` : ''} [مسجلة:${c.id} تسويق:${r.id}]`, amount, 'marketing', d, 'نظام الأكاديمي']);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.delete('/api/academy/recorded-marketing/:id', async (req, res) => {
    try {
      await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%تسويق:${Number(req.params.id)}]`]);
      await run('DELETE FROM recorded_marketing WHERE id = ?', [Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- All students & buyers (سجل الطلاب) ----------------
  app.get('/api/academy/students', async (req, res) => {
    try {
      const live = await getAll(`SELECT s.*, c.name AS course_name, c.fee AS course_fee, sec.name AS section_name,
          COALESCE((SELECT SUM(amount) FROM academy_payments p WHERE p.student_id = s.id),0) AS paid,
          COALESCE((SELECT SUM(a.price) FROM academy_student_addons sa JOIN academy_addons a ON a.id = sa.addon_id WHERE sa.student_id = s.id),0) AS addons_total
        FROM academy_students s JOIN academy_courses c ON c.id = s.course_id LEFT JOIN academy_sections sec ON sec.id = s.section_id
        ORDER BY s.name`);
      const rec = await getAll(`SELECT x.*, c.name AS course_name FROM recorded_sales x JOIN recorded_courses c ON c.id = x.course_id ORDER BY x.buyer_name`);
      res.json([
        ...live.map((s: any) => {
          const due = studentDue(s, Number(s.course_fee || 0), Number(s.addons_total || 0));
          return { kind: 'live', id: s.id, course_id: s.course_id, name: s.name, phone: s.phone, email: s.email, address: s.address,
            guardian_phone: s.guardian_phone, source: s.source, course_name: s.course_name, section_name: s.section_name, status: s.status,
            due, paid: Number(s.paid), remaining: s.status === 'withdrawn' ? 0 : Math.max(0, due - Number(s.paid)), date: s.joined_at };
        }),
        ...rec.map((x: any) => ({ kind: 'recorded', id: x.id, course_id: x.course_id, name: x.buyer_name, phone: x.phone, email: x.email,
          source: x.channel, course_name: x.course_name, due: Number(x.price), paid: Number(x.paid), remaining: Math.max(0, Number(x.price) - Number(x.paid)), date: x.date })),
      ]);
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
      const recCount = await getOne('SELECT COUNT(*) AS n FROM recorded_courses', []);
      const recSales = await getOne('SELECT COUNT(*) AS n, COALESCE(SUM(paid),0) AS revenue FROM recorded_sales', []);
      res.json({
        recorded: { courses: Number(recCount?.n || 0), sales: Number(recSales?.n || 0), revenue: Number(recSales?.revenue || 0) },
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
