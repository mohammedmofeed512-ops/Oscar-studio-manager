// Oscar Production department (أوسكار الإنتاج)
// 1) The studio's own social media accounts: monthly targets vs actual (reach, views, engagement,
//    contacts, posts, reels, ads) and which accounts are falling behind.
// 2) Clients (local and external / freelance) and their jobs: shooting, editing, design, motion,
//    social media management... with prices in any currency and payments linked to finance.
import type { Express } from 'express';
import { getAll, getOne, run } from './pgdb.js';

export const PLATFORMS: Record<string, string> = {
  instagram: 'إنستغرام', facebook: 'فيسبوك', tiktok: 'تيك توك', youtube: 'يوتيوب', snapchat: 'سناب شات', x: 'X / تويتر', linkedin: 'لينكدإن', other: 'أخرى',
};
export const PAGES: Record<string, string> = { weddings: 'صفحة الأفراح', academy: 'صفحة الأكاديمي', production: 'صفحة الإنتاج', general: 'الحساب العام للاستوديو' };
export const METRICS: Record<string, string> = {
  reach: 'الوصول', views: 'المشاهدات', engagement: 'التفاعل', contacts: 'التواصل / الرسائل', followers_gain: 'متابعون جدد',
  posts: 'منشورات', reels: 'ريلز', ads: 'إعلانات',
};
export const SERVICES: Record<string, string> = {
  shooting: 'تصوير', editing: 'مونتاج', design: 'تصميم', motion: 'موشن جرافيك', social: 'إدارة حسابات سوشيال ميديا',
  content: 'صناعة محتوى', other: 'أخرى',
};
export const JOB_STATUSES = ['new', 'in_progress', 'review', 'delivered', 'closed', 'cancelled'];
export const CLIENT_CHANNELS: Record<string, string> = {
  direct: 'مباشر', referral: 'توصية', instagram: 'إنستغرام', whatsapp: 'واتساب', upwork: 'Upwork', fiverr: 'Fiverr',
  mostaql: 'مستقل', khamsat: 'خمسات', other: 'أخرى',
};

const today = () => new Date().toLocaleDateString('en-CA');
const thisMonth = () => today().slice(0, 7);

export async function initProductionSchema(q: (sql: string) => Promise<any>) {
  await q(`
    CREATE TABLE IF NOT EXISTS social_accounts (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      platform TEXT DEFAULT 'instagram',
      page TEXT DEFAULT 'general',
      handle TEXT,
      url TEXT,
      active INTEGER DEFAULT 1,
      target_reach INTEGER DEFAULT 0,
      target_views INTEGER DEFAULT 0,
      target_engagement INTEGER DEFAULT 0,
      target_contacts INTEGER DEFAULT 0,
      target_followers_gain INTEGER DEFAULT 0,
      target_posts INTEGER DEFAULT 0,
      target_reels INTEGER DEFAULT 0,
      target_ads INTEGER DEFAULT 0,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS social_stats (
      id SERIAL PRIMARY KEY,
      account_id INTEGER NOT NULL,
      month TEXT NOT NULL,
      reach INTEGER DEFAULT 0,
      views INTEGER DEFAULT 0,
      engagement INTEGER DEFAULT 0,
      contacts INTEGER DEFAULT 0,
      followers INTEGER,
      followers_gain INTEGER DEFAULT 0,
      posts INTEGER DEFAULT 0,
      reels INTEGER DEFAULT 0,
      stories INTEGER DEFAULT 0,
      ads INTEGER DEFAULT 0,
      ads_spend REAL DEFAULT 0,
      notes TEXT,
      updated_at TEXT,
      UNIQUE (account_id, month)
    );
    CREATE TABLE IF NOT EXISTS prod_clients (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      kind TEXT DEFAULT 'local',
      country TEXT,
      phone TEXT,
      email TEXT,
      channel TEXT DEFAULT 'direct',
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS prod_jobs (
      id SERIAL PRIMARY KEY,
      client_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      service TEXT DEFAULT 'other',
      status TEXT DEFAULT 'new',
      price REAL DEFAULT 0,
      currency TEXT DEFAULT 'ILS',
      rate REAL DEFAULT 1,
      start_date TEXT,
      due_date TEXT,
      assignee_id INTEGER,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS prod_job_payments (
      id SERIAL PRIMARY KEY,
      job_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      date TEXT,
      note TEXT
    );
  `);
}

const pad = (n: number) => String(n).padStart(2, '0');
function monthInfo(month: string) {
  const [y, m] = month.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const t = today();
  const current = t.startsWith(month);
  const past = month < thisMonth();
  const day = current ? Number(t.slice(8, 10)) : past ? days : 0;
  return { days, day, current, past, pace: days ? day / days : 0 };
}
function shiftMonth(month: string, d: number) {
  const [y, m] = month.split('-').map(Number);
  const dt = new Date(y, m - 1 + d, 1);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`;
}

// Progress of one account in one month against its targets
export function evaluate(acc: any, st: any, month: string) {
  const info = monthInfo(month);
  const createdMonth = String(acc.created_at || '').slice(0, 7);
  const metrics = Object.keys(METRICS).map((k) => {
    const target = Number(acc[`target_${k}`] || 0);
    const actual = Number(st?.[k] || 0);
    const pct = target ? Math.round((actual / target) * 100) : null;
    const expected = target ? Math.round(target * info.pace) : 0;
    const behind = target > 0 && (info.past ? actual < target : info.current && actual < expected * 0.85);
    return { key: k, label: METRICS[k], target, actual, pct, expected, behind };
  });
  const tracked = metrics.filter((m) => m.target > 0);
  const score = tracked.length ? Math.round(tracked.reduce((n, m) => n + Math.min(100, m.pct || 0), 0) / tracked.length) : null;
  const publishing = metrics.filter((m) => ['posts', 'reels'].includes(m.key) && m.behind).map((m) => m.label);
  const results = metrics.filter((m) => ['reach', 'views', 'engagement', 'contacts', 'followers_gain'].includes(m.key) && m.behind).map((m) => m.label);
  let status: string;
  if (!st && createdMonth && month < createdMonth) status = 'not_created';
  else if (!tracked.length) status = 'no_targets';
  else if (!st && (info.past || info.day > 7)) status = 'no_data';
  else if (!st) status = 'early';
  else if (info.past) status = tracked.every((m) => m.actual >= m.target) ? 'achieved' : 'missed';
  else status = tracked.every((m) => m.actual >= m.target) ? 'achieved' : metrics.some((m) => m.behind) ? 'behind' : 'on_track';
  return { metrics, score, status, behind_publishing: publishing, behind_results: results, pace: Math.round(info.pace * 100), month };
}

async function syncJobIncome(paymentId: number) {
  const p = await getOne(`SELECT p.*, j.title, j.currency, j.rate, c.name AS client_name FROM prod_job_payments p
    JOIN prod_jobs j ON j.id = p.job_id JOIN prod_clients c ON c.id = j.client_id WHERE p.id = ?`, [paymentId]);
  await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%[إنتاج:دفعة:${paymentId}]`]);
  if (!p) return;
  const ils = Number(p.amount) * (Number(p.rate) || 1);
  const cur = p.currency && p.currency !== 'ILS' ? ` (${p.amount} ${p.currency})` : '';
  await run('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)',
    [`عمل لعميل: ${p.client_name} — ${p.title}${cur} [إنتاج:دفعة:${paymentId}]`, Math.round(ils * 100) / 100, 'إيرادات_مشروع', p.date || today(), 'نظام الإنتاج']);
}

async function jobsWithTotals(where = '', params: any[] = []) {
  const jobs = await getAll(`SELECT j.*, c.name AS client_name, c.kind AS client_kind, t.name AS assignee_name,
      COALESCE((SELECT SUM(amount) FROM prod_job_payments p WHERE p.job_id = j.id),0) AS paid
    FROM prod_jobs j JOIN prod_clients c ON c.id = j.client_id LEFT JOIN team t ON t.id = j.assignee_id ${where}
    ORDER BY CASE j.status WHEN 'new' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'review' THEN 2 WHEN 'delivered' THEN 3 ELSE 4 END, j.due_date NULLS LAST`, params);
  return jobs.map((j: any) => ({ ...j, paid: Number(j.paid), remaining: Math.max(0, Number(j.price || 0) - Number(j.paid)),
    overdue: !!j.due_date && j.due_date < today() && !['delivered', 'closed', 'cancelled'].includes(j.status) }));
}

export function registerProductionRoutes(app: Express, logError: (m: string, p: string, e: any) => void) {
  const fail = (req: any, res: any, e: any) => { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); };

  app.get('/api/production/meta', (_req, res) => res.json({ platforms: PLATFORMS, pages: PAGES, metrics: METRICS, services: SERVICES, channels: CLIENT_CHANNELS }));

  // ---------------- Social accounts ----------------
  const accFields = (b: any) => [b.name, PLATFORMS[b.platform] ? b.platform : 'other', PAGES[b.page] ? b.page : 'general', b.handle || null, b.url || null,
    b.active === false || b.active === 0 ? 0 : 1,
    ...Object.keys(METRICS).map((k) => Number(b[`target_${k}`]) || 0), b.notes || null];
  const accCols = `name, platform, page, handle, url, active, ${Object.keys(METRICS).map((k) => `target_${k}`).join(', ')}, notes`;

  app.get('/api/production/accounts', async (req, res) => {
    try { res.json(await getAll('SELECT * FROM social_accounts ORDER BY page, platform, name')); } catch (e) { fail(req, res, e); }
  });
  app.post('/api/production/accounts', async (req, res) => {
    try {
      if (!req.body.name) return res.status(400).json({ error: 'اسم الحساب مطلوب' });
      const f = accFields(req.body);
      const r = await run(`INSERT INTO social_accounts (${accCols}) VALUES (${f.map(() => '?').join(', ')})`, f);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.put('/api/production/accounts/:id', async (req, res) => {
    try {
      const f = accFields(req.body);
      await run(`UPDATE social_accounts SET ${accCols.split(', ').map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...f, Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });
  app.delete('/api/production/accounts/:id', async (req, res) => {
    try {
      await run('DELETE FROM social_stats WHERE account_id = ?', [Number(req.params.id)]);
      await run('DELETE FROM social_accounts WHERE id = ?', [Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // monthly numbers (one row per account per month — saving again updates it)
  const statCols = ['reach', 'views', 'engagement', 'contacts', 'followers', 'followers_gain', 'posts', 'reels', 'stories', 'ads', 'ads_spend'];
  app.put('/api/production/accounts/:id/stats/:month', async (req, res) => {
    try {
      const month = req.params.month;
      if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: 'شهر غير صالح' });
      const vals = statCols.map((k) => (req.body[k] === '' || req.body[k] == null ? (k === 'followers' ? null : 0) : Number(req.body[k])));
      await run(`INSERT INTO social_stats (account_id, month, ${statCols.join(', ')}, notes, updated_at) VALUES (?, ?, ${statCols.map(() => '?').join(', ')}, ?, ?)
        ON CONFLICT (account_id, month) DO UPDATE SET ${statCols.map((k) => `${k} = EXCLUDED.${k}`).join(', ')}, notes = EXCLUDED.notes, updated_at = EXCLUDED.updated_at`,
        [Number(req.params.id), month, ...vals, req.body.notes || null, today()]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  app.get('/api/production/accounts/:id/history', async (req, res) => {
    try {
      const acc = await getOne('SELECT * FROM social_accounts WHERE id = ?', [Number(req.params.id)]);
      if (!acc) return res.status(404).json({ error: 'غير موجود' });
      const end = thisMonth();
      const months = Array.from({ length: 6 }, (_, i) => shiftMonth(end, -5 + i));
      const stats = await getAll('SELECT * FROM social_stats WHERE account_id = ? AND month >= ? ORDER BY month', [acc.id, months[0]]);
      res.json({ account: acc, months: months.map((m) => { const st = stats.find((s: any) => s.month === m) || null; return { month: m, stats: st, ...evaluate(acc, st, m) }; }) });
    } catch (e) { fail(req, res, e); }
  });

  // Dashboard for one month: every account with its progress + who needs attention
  app.get('/api/production/overview', async (req, res) => {
    try {
      const month = /^\d{4}-\d{2}$/.test(String(req.query.month || '')) ? String(req.query.month) : thisMonth();
      const accounts = await getAll('SELECT * FROM social_accounts WHERE active = 1 ORDER BY page, platform, name');
      const stats = await getAll('SELECT * FROM social_stats WHERE month = ?', [month]);
      const prevStats = await getAll('SELECT * FROM social_stats WHERE month = ?', [shiftMonth(month, -1)]);
      const rows = accounts.filter((a: any) => String(a.created_at || '').slice(0, 7) <= month || stats.some((s: any) => s.account_id === a.id)).map((a: any) => {
        const st = stats.find((s: any) => s.account_id === a.id) || null;
        const prev = prevStats.find((s: any) => s.account_id === a.id) || null;
        return { ...a, stats: st, prev, ...evaluate(a, st, month) };
      });
      const count = (s: string) => rows.filter((r: any) => r.status === s).length;
      const sum = (k: string) => stats.reduce((n: number, s: any) => n + Number(s[k] || 0), 0);
      const jobs = await jobsWithTotals(`WHERE j.status NOT IN ('closed','cancelled')`);
      res.json({
        month, pace: monthInfo(month).pace, accounts: rows,
        summary: { total: rows.length, achieved: count('achieved'), on_track: count('on_track'), behind: count('behind') + count('missed'),
          no_data: count('no_data'), no_targets: count('no_targets'),
          reach: sum('reach'), views: sum('views'), engagement: sum('engagement'), contacts: sum('contacts'),
          posts: sum('posts'), reels: sum('reels'), ads: sum('ads'), ads_spend: sum('ads_spend') },
        attention: rows.filter((r: any) => ['behind', 'missed', 'no_data'].includes(r.status)).sort((a: any, b: any) => (a.score ?? -1) - (b.score ?? -1)),
        jobs: { open: jobs.length, overdue: jobs.filter((j: any) => j.overdue).length, outstanding: jobs.reduce((n: number, j: any) => n + j.remaining * (Number(j.rate) || 1), 0) },
      });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Clients ----------------
  const clientFields = (b: any) => [b.name, b.kind === 'external' ? 'external' : 'local', b.country || null, b.phone || null, b.email || null,
    CLIENT_CHANNELS[b.channel] ? b.channel : 'direct', b.notes || null];
  app.get('/api/production/clients', async (req, res) => {
    try {
      const clients = await getAll('SELECT * FROM prod_clients ORDER BY name');
      const jobs = await jobsWithTotals();
      res.json(clients.map((c: any) => {
        const js = jobs.filter((j: any) => j.client_id === c.id);
        return { ...c, jobs_count: js.length, open_jobs: js.filter((j: any) => !['closed', 'cancelled', 'delivered'].includes(j.status)).length,
          total_ils: js.filter((j: any) => j.status !== 'cancelled').reduce((n: number, j: any) => n + Number(j.price || 0) * (Number(j.rate) || 1), 0),
          paid_ils: js.reduce((n: number, j: any) => n + j.paid * (Number(j.rate) || 1), 0) };
      }));
    } catch (e) { fail(req, res, e); }
  });
  app.post('/api/production/clients', async (req, res) => {
    try {
      if (!req.body.name) return res.status(400).json({ error: 'اسم العميل مطلوب' });
      const r = await run('INSERT INTO prod_clients (name, kind, country, phone, email, channel, notes) VALUES (?, ?, ?, ?, ?, ?, ?)', clientFields(req.body));
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.put('/api/production/clients/:id', async (req, res) => {
    try {
      await run('UPDATE prod_clients SET name = ?, kind = ?, country = ?, phone = ?, email = ?, channel = ?, notes = ? WHERE id = ?', [...clientFields(req.body), Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });
  app.delete('/api/production/clients/:id', async (req, res) => {
    try {
      const n = await getOne('SELECT COUNT(*) AS n FROM prod_jobs WHERE client_id = ?', [Number(req.params.id)]);
      if (Number(n?.n) > 0) return res.status(409).json({ error: 'للعميل أعمال مسجلة — احذفها أولاً' });
      await run('DELETE FROM prod_clients WHERE id = ?', [Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Jobs ----------------
  app.get('/api/production/jobs', async (req, res) => {
    try {
      const jobs = await jobsWithTotals();
      const pays = await getAll('SELECT * FROM prod_job_payments ORDER BY date, id');
      res.json(jobs.map((j: any) => ({ ...j, payments: pays.filter((p: any) => p.job_id === j.id) })));
    } catch (e) { fail(req, res, e); }
  });
  const jobFields = (b: any) => [Number(b.client_id), b.title, SERVICES[b.service] ? b.service : 'other', JOB_STATUSES.includes(b.status) ? b.status : 'new',
    Number(b.price) || 0, (b.currency || 'ILS').toUpperCase(), b.currency && b.currency.toUpperCase() !== 'ILS' ? Number(b.rate) || 1 : 1,
    b.start_date || null, b.due_date || null, b.assignee_id ? Number(b.assignee_id) : null, b.notes || null];
  app.post('/api/production/jobs', async (req, res) => {
    try {
      if (!req.body.client_id || !req.body.title) return res.status(400).json({ error: 'العميل وعنوان العمل مطلوبان' });
      const r = await run('INSERT INTO prod_jobs (client_id, title, service, status, price, currency, rate, start_date, due_date, assignee_id, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', jobFields(req.body));
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.put('/api/production/jobs/:id', async (req, res) => {
    try {
      await run('UPDATE prod_jobs SET client_id = ?, title = ?, service = ?, status = ?, price = ?, currency = ?, rate = ?, start_date = ?, due_date = ?, assignee_id = ?, notes = ? WHERE id = ?',
        [...jobFields(req.body), Number(req.params.id)]);
      for (const p of await getAll('SELECT id FROM prod_job_payments WHERE job_id = ?', [Number(req.params.id)])) await syncJobIncome(p.id);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });
  app.put('/api/production/jobs/:id/status', async (req, res) => {
    try {
      if (!JOB_STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'حالة غير صالحة' });
      await run('UPDATE prod_jobs SET status = ? WHERE id = ?', [req.body.status, Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });
  app.delete('/api/production/jobs/:id', async (req, res) => {
    try {
      for (const p of await getAll('SELECT id FROM prod_job_payments WHERE job_id = ?', [Number(req.params.id)])) {
        await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%[إنتاج:دفعة:${p.id}]`]);
      }
      await run('DELETE FROM prod_job_payments WHERE job_id = ?', [Number(req.params.id)]);
      await run('DELETE FROM prod_jobs WHERE id = ?', [Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });
  app.post('/api/production/jobs/:id/payments', async (req, res) => {
    try {
      const amount = Number(req.body.amount);
      if (!(amount > 0)) return res.status(400).json({ error: 'أدخل مبلغاً صحيحاً' });
      const r = await run('INSERT INTO prod_job_payments (job_id, amount, date, note) VALUES (?, ?, ?, ?)', [Number(req.params.id), amount, req.body.date || today(), req.body.note || null]);
      await syncJobIncome(r.id);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.delete('/api/production/job-payments/:id', async (req, res) => {
    try {
      await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%[إنتاج:دفعة:${Number(req.params.id)}]`]);
      await run('DELETE FROM prod_job_payments WHERE id = ?', [Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });
}
