// Oscar Weddings department (أوسكار الأفراح) + shared equipment & storage
// Bookings, coverage crew, equipment/memory-card assignment with conflict checks,
// payments (linked to finance) and delivery deadlines (5 days target, 7 days max).
import type { Express } from 'express';
import { getAll, getOne, run, rawQuery } from './pgdb.js';

export const DELIVERY_TARGET_DAYS = 5;
export const DELIVERY_MAX_DAYS = 7;

export const SEGMENTS: Record<string, string> = {
  zaffa: 'زفة / غداء', hafla: 'حفلة', hall: 'صالة', outdoor: 'جلسة تصوير خارجية', short: 'تصوير قصير / محتوى',
};
// Expected footage size (GB) per covered part — editable from the archive page
export const DEFAULT_ESTIMATES: Record<string, [number, number]> = {
  zaffa: [15, 20], hafla: [35, 45], hall: [35, 45], outdoor: [3, 4], short: [10, 10],
};
async function getEstimates(): Promise<Record<string, [number, number]>> {
  try {
    const r = await getOne(`SELECT value FROM app_settings WHERE key = 'wedding_estimates'`);
    return { ...DEFAULT_ESTIMATES, ...(r?.value || {}) };
  } catch { return { ...DEFAULT_ESTIMATES }; }
}
function estimateFor(segmentsJson: any, est: Record<string, [number, number]>) {
  let segs: string[] = [];
  try { segs = Array.isArray(segmentsJson) ? segmentsJson : JSON.parse(segmentsJson || '[]'); } catch {}
  let min = 0, max = 0;
  for (const sg of segs) { const e = est[sg]; if (e) { min += Number(e[0]) || 0; max += Number(e[1]) || 0; } }
  return { est_min_gb: min, est_max_gb: max };
}
export const EQUIPMENT_KINDS: Record<string, { label: string; prefix: string }> = {
  camera: { label: 'كاميرا', prefix: 'CAM' },
  memory: { label: 'كرت ميموري', prefix: 'MC' },
  hard: { label: 'هارد', prefix: 'HDD' },
  laptop: { label: 'لابتوب / جهاز', prefix: 'LAP' },
};
// Memory card cycle inside one booking
export const CARD_STATES = ['assigned', 'used', 'offloaded', 'backed_up', 'formatted'];
const ACTIVE = `status NOT IN ('cancelled')`;

export async function initWeddingsSchema(q: (sql: string) => Promise<any>) {
  await q(`ALTER TABLE team ADD COLUMN IF NOT EXISTS department TEXT DEFAULT 'general'`);
  await q(`
    CREATE TABLE IF NOT EXISTS equipment (
      id SERIAL PRIMARY KEY,
      kind TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      name TEXT,
      model TEXT,
      capacity_gb INTEGER,
      status TEXT DEFAULT 'active',
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS wedding_bookings (
      id SERIAL PRIMARY KEY,
      groom_name TEXT NOT NULL,
      phone TEXT,
      event_date TEXT NOT NULL,
      start_time TEXT,
      end_time TEXT,
      venue TEXT,
      segments TEXT DEFAULT '[]',
      package_notes TEXT,
      total_price REAL DEFAULT 0,
      status TEXT DEFAULT 'tentative',
      delivery_due TEXT,
      delivered_at TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS wedding_crew (
      id SERIAL PRIMARY KEY,
      booking_id INTEGER NOT NULL,
      member_id INTEGER NOT NULL,
      role TEXT DEFAULT 'photo',
      pay_type TEXT DEFAULT 'piece',
      pay_amount REAL DEFAULT 0,
      notes TEXT
    );
    CREATE TABLE IF NOT EXISTS wedding_equipment (
      id SERIAL PRIMARY KEY,
      booking_id INTEGER NOT NULL,
      equipment_id INTEGER NOT NULL,
      card_state TEXT DEFAULT 'assigned',
      notes TEXT
    );
    CREATE TABLE IF NOT EXISTS wedding_archives (
      id SERIAL PRIMARY KEY,
      booking_id INTEGER NOT NULL,
      copy_type TEXT DEFAULT 'primary',
      equipment_id INTEGER NOT NULL,
      path TEXT,
      verified INTEGER DEFAULT 0,
      verified_at TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS wedding_payments (
      id SERIAL PRIMARY KEY,
      booking_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      kind TEXT DEFAULT 'installment',
      date TEXT NOT NULL,
      note TEXT
    );
  `);
  await q(`ALTER TABLE wedding_bookings ADD COLUMN IF NOT EXISTS folder_name TEXT`);
  await q(`
    CREATE TABLE IF NOT EXISTS wedding_archive_items (
      id SERIAL PRIMARY KEY,
      booking_id INTEGER NOT NULL,
      item_key TEXT,
      label TEXT NOT NULL,
      sort INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS wedding_archive_checks (
      id SERIAL PRIMARY KEY,
      archive_id INTEGER NOT NULL,
      item_id INTEGER NOT NULL,
      checked_at TEXT,
      UNIQUE (archive_id, item_id)
    );
  `);
  await q(`ALTER TABLE wedding_archive_items ADD COLUMN IF NOT EXISTS category TEXT`);
  await q(`UPDATE wedding_archive_items SET category = CASE WHEN item_key LIKE '%_raw' THEN 'raw' ELSE 'final' END WHERE category IS NULL`);
  await q(`ALTER TABLE wedding_archives ADD COLUMN IF NOT EXISTS content TEXT DEFAULT 'all'`);
  await q(`ALTER TABLE wedding_archives ADD COLUMN IF NOT EXISTS size_gb REAL`);
  await q(`ALTER TABLE wedding_archives ADD COLUMN IF NOT EXISTS removed_at TEXT`);
  // where the photo session happens (زاوية التصوير) and when
  await q(`ALTER TABLE wedding_bookings ADD COLUMN IF NOT EXISTS shoot_spot TEXT`);
  await q(`ALTER TABLE wedding_bookings ADD COLUMN IF NOT EXISTS shoot_time TEXT`);
  // each crew member reports the state of their own work (editing etc.)
  await q(`ALTER TABLE wedding_crew ADD COLUMN IF NOT EXISTS work_status TEXT DEFAULT 'pending'`);
  await q(`ALTER TABLE wedding_crew ADD COLUMN IF NOT EXISTS status_at TEXT`);
  // people we work with: staff (own login) / freelance (called often, card only) / oncall (rare, emergencies)
  await q(`ALTER TABLE wedding_crew ADD COLUMN IF NOT EXISTS work_note TEXT`);
  // keep a wedding's files (never offered for deletion), equipment nick-names, approximate payment dates
  await q(`ALTER TABLE wedding_bookings ADD COLUMN IF NOT EXISTS keep_files INTEGER DEFAULT 0`);
  await q(`ALTER TABLE wedding_bookings ADD COLUMN IF NOT EXISTS keep_reason TEXT`);
  await q(`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS alias TEXT`);
  await q(`ALTER TABLE wedding_payments ADD COLUMN IF NOT EXISTS date_approx INTEGER DEFAULT 0`);
  // editing progress of every covered part of a wedding
  await q(`CREATE TABLE IF NOT EXISTS wedding_segment_edits (
      id SERIAL PRIMARY KEY, booking_id INTEGER NOT NULL, segment TEXT NOT NULL,
      status TEXT DEFAULT 'pending', editor_group TEXT, note TEXT, updated_at TEXT, updated_by TEXT)`);
  await q(`ALTER TABLE team ADD COLUMN IF NOT EXISTS engagement TEXT DEFAULT 'staff'`);
  await q(`ALTER TABLE team ADD COLUMN IF NOT EXISTS specialty TEXT`);
  await q(`ALTER TABLE team ADD COLUMN IF NOT EXISTS gear TEXT`);
  await q(`ALTER TABLE team ADD COLUMN IF NOT EXISTS rating INTEGER`);
  await q(`ALTER TABLE team ADD COLUMN IF NOT EXISTS admin_notes TEXT`);
  // money handed to a crew member (the cost itself is already booked as an expense when the wedding is shot)
  await q(`
    CREATE TABLE IF NOT EXISTS wedding_crew_payouts (
      id SERIAL PRIMARY KEY,
      member_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      date TEXT,
      note TEXT,
      created_at TEXT
    )`);
  // personal notifications (the bell): one row per person
  await q(`
    CREATE TABLE IF NOT EXISTS inbox (
      id SERIAL PRIMARY KEY,
      member_id INTEGER NOT NULL,
      kind TEXT,
      title TEXT NOT NULL,
      body TEXT,
      link TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      read_at TEXT
    )`);
  await q(`ALTER TABLE equipment ADD COLUMN IF NOT EXISTS reserved_gb REAL DEFAULT 0`);
}

const addDays = (d: string, n: number) => {
  const t = new Date(d + 'T12:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
const today = () => new Date().toLocaleDateString('en-CA'); // local YYYY-MM-DD

function overlaps(a: any, b: any) {
  if (a.event_date !== b.event_date) return false;
  if (!a.start_time || !a.end_time || !b.start_time || !b.end_time) return true; // same day, no times -> treat as clash
  return a.start_time < b.end_time && b.start_time < a.end_time;
}

async function paidTotal(bookingId: number) {
  const r = await getOne('SELECT COALESCE(SUM(amount),0) AS s FROM wedding_payments WHERE booking_id = ?', [bookingId]);
  return Number(r?.s || 0);
}

// Clashes for one booking: same crew member / same equipment on an overlapping booking,
// and memory cards still holding another wedding's footage (not formatted yet).
async function conflictsFor(booking: any) {
  const others = await getAll(`SELECT * FROM wedding_bookings WHERE id <> ? AND event_date = ? AND ${ACTIVE}`, [booking.id, booking.event_date]);
  const clashing = others.filter((o: any) => overlaps(booking, o));
  const out: any[] = [];
  if (clashing.length) {
    const ids = clashing.map((o: any) => o.id);
    const crew = await getAll(`
      SELECT c.member_id, c.booking_id, t.name FROM wedding_crew c JOIN team t ON t.id = c.member_id
      WHERE c.booking_id = ANY(?::int[]) AND c.member_id IN (SELECT member_id FROM wedding_crew WHERE booking_id = ?)`, [ids, booking.id]);
    for (const c of crew) {
      const o = clashing.find((x: any) => x.id === c.booking_id);
      out.push({ type: 'crew', member_id: c.member_id, message: `${c.name} محجوز أيضاً في فرح ${o.groom_name} بنفس الوقت` });
    }
    const eq = await getAll(`
      SELECT we.equipment_id, we.booking_id, e.code FROM wedding_equipment we JOIN equipment e ON e.id = we.equipment_id
      WHERE we.booking_id = ANY(?::int[]) AND we.equipment_id IN (SELECT equipment_id FROM wedding_equipment WHERE booking_id = ?)`, [ids, booking.id]);
    for (const e of eq) {
      const o = clashing.find((x: any) => x.id === e.booking_id);
      out.push({ type: 'equipment', equipment_id: e.equipment_id, message: `${e.code} محجوز أيضاً في فرح ${o.groom_name} بنفس الوقت` });
    }
  }
  const cards = await getAll(`
    SELECT we.equipment_id, e.code, b.groom_name, we.card_state FROM wedding_equipment we
    JOIN equipment e ON e.id = we.equipment_id JOIN wedding_bookings b ON b.id = we.booking_id
    WHERE e.kind = 'memory' AND we.booking_id <> ? AND we.card_state <> 'formatted' AND b.${ACTIVE}
      AND b.event_date < ? AND we.equipment_id IN (SELECT equipment_id FROM wedding_equipment WHERE booking_id = ?)`,
    [booking.id, booking.event_date, booking.id]);
  for (const c of cards) {
    out.push({ type: 'card', equipment_id: c.equipment_id, message: `الكرت ${c.code} ما زال يحمل مادة فرح ${c.groom_name} ولم يُفرمت بعد` });
  }
  return out;
}

// Suggested folder name: 2026-12-05_محمد-سالم_W012
export function suggestFolder(b: any) {
  const name = String(b.groom_name || '').trim().replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-');
  return `${b.event_date}_${name}_W${String(b.id).padStart(3, '0')}`;
}

// none | primary_only | unverified | complete (two verified copies on two different devices)
export function archiveStatus(allCopies: any[]) {
  const copies = allCopies.filter((c) => !c.removed_at);
  if (!copies.length) return 'none';
  const primary = copies.filter((c) => c.copy_type === 'primary');
  const backup = copies.filter((c) => c.copy_type === 'backup');
  if (!primary.length || !backup.length) return 'primary_only';
  const ok = primary.some((p) => p.verified && backup.some((b) => b.verified && b.equipment_id !== p.equipment_id));
  if (ok) return 'complete';
  const sameDevice = primary.every((p) => backup.every((b) => b.equipment_id === p.equipment_id));
  if (sameDevice) return 'same_device';
  return copies.some((c) => (c.items_done || 0) > 0) ? 'partial' : 'unverified';
}

// Raw footage and the ready-to-deliver files are archived and tracked separately
export function archiveStatuses(copies: any[]) {
  const of = (g: string) => archiveStatus(copies.filter((c) => (c.content || 'all') === 'all' || c.content === g));
  const raw = of('raw'), final = of('final');
  const overall = raw === 'complete' && final === 'complete' ? 'complete' : raw === 'none' && final === 'none' ? 'none' : 'partial';
  return { archive_status: overall, archive_status_raw: raw, archive_status_final: final };
}

// The files of one wedding that must reach the archive: raw footage and final edit for each covered part
export async function ensureArchiveItems(bookingId: number) {
  const b = await getOne('SELECT segments FROM wedding_bookings WHERE id = ?', [bookingId]);
  if (!b) return;
  let segs: string[] = [];
  try { segs = JSON.parse(b.segments || '[]'); } catch {}
  const wanted: { key: string; label: string; category: string }[] = [];
  if (!segs.length) wanted.push({ key: 'all_raw', label: 'المادة الخام', category: 'raw' }, { key: 'all_edit', label: 'المونتاج النهائي', category: 'final' });
  for (const sg of segs) {
    if (!SEGMENTS[sg]) continue;
    wanted.push({ key: `${sg}_raw`, label: `${SEGMENTS[sg]} — الخام`, category: 'raw' }, { key: `${sg}_edit`, label: `${SEGMENTS[sg]} — المونتاج`, category: 'final' });
  }
  const have = await getAll('SELECT item_key FROM wedding_archive_items WHERE booking_id = ?', [bookingId]);
  const keys = new Set(have.map((h: any) => h.item_key));
  let sort = have.length;
  for (const w of wanted) {
    if (!keys.has(w.key)) await run('INSERT INTO wedding_archive_items (booking_id, item_key, label, sort, category) VALUES (?, ?, ?, ?, ?)', [bookingId, w.key, w.label, sort++, w.category]);
  }
}

async function archiveItems(bookingId: number) {
  return getAll('SELECT * FROM wedding_archive_items WHERE booking_id = ? ORDER BY sort, id', [bookingId]);
}

async function archivesFor(bookingId: number) {
  const items = await archiveItems(bookingId);
  const copies = await getAll(`SELECT a.*, e.code, e.name, e.kind, e.alias FROM wedding_archives a JOIN equipment e ON e.id = a.equipment_id
    WHERE a.booking_id = ? ORDER BY a.copy_type DESC, a.id`, [bookingId]);
  for (const c of copies) {
    const checks = await getAll('SELECT item_id, checked_at FROM wedding_archive_checks WHERE archive_id = ?', [c.id]);
    const done = new Map(checks.map((k: any) => [k.item_id, k.checked_at]));
    const mine = items.filter((it: any) => !c.content || c.content === 'all' || it.category === c.content);
    c.items = mine.map((it: any) => ({ id: it.id, label: it.label, category: it.category, checked_at: done.get(it.id) || null }));
    c.items_total = c.items.length;
    c.items_done = c.items.filter((it: any) => it.checked_at).length;
    c.verified = c.items_total > 0 && c.items_done === c.items_total ? 1 : 0;
  }
  return copies;
}

async function syncVerified(archiveId: number) {
  const a = await getOne('SELECT * FROM wedding_archives WHERE id = ?', [archiveId]);
  if (!a) return;
  const copies = await archivesFor(a.booking_id);
  const c = copies.find((x: any) => x.id === archiveId);
  const v = c?.verified ? 1 : 0;
  await run('UPDATE wedding_archives SET verified = ?, verified_at = ? WHERE id = ?', [v, v ? (a.verified_at || today()) : null, archiveId]);
}

// Who edits which part by default: party & zaffa → the young men, hall & outdoor session → the girls
export const EDITOR_GROUP_DEFAULT: Record<string, string> = { hafla: 'boys', zaffa: 'boys', hall: 'girls', outdoor: 'girls', short: 'boys' };
export const SEG_EDIT_STATUS: Record<string, string> = { pending: 'لم يبدأ', editing: 'قيد المونتاج', render: 'جاهز بدو ريندر', ready: 'جاهز' };
const segList = (j: any): string[] => { try { return (Array.isArray(j) ? j : JSON.parse(j || '[]')).filter((x: string) => SEGMENTS[x]); } catch { return []; } };
// One row per covered part (missing ones shown as "not started", without writing anything)
async function segmentEdits(b: any) {
  const rows = await getAll('SELECT * FROM wedding_segment_edits WHERE booking_id = ?', [b.id]);
  return segList(b.segments).map((sg) => {
    const r = rows.find((x: any) => x.segment === sg);
    return { segment: sg, label: SEGMENTS[sg], status: r?.status || 'pending', editor_group: r?.editor_group || EDITOR_GROUP_DEFAULT[sg] || null,
      note: r?.note || null, updated_at: r?.updated_at || null, id: r?.id || null };
  });
}

function decorate(b: any, paid: number, est: Record<string, [number, number]> = DEFAULT_ESTIMATES) {
  const due = b.delivery_due || addDays(b.event_date, DELIVERY_TARGET_DAYS);
  const max = addDays(b.event_date, DELIVERY_MAX_DAYS);
  const t = today();
  const open = !['delivered', 'cancelled', 'tentative'].includes(b.status) && b.event_date <= t;
  return {
    ...b,
    segments: (() => { try { return JSON.parse(b.segments || '[]'); } catch { return []; } })(),
    delivery_due: due,
    delivery_max: max,
    paid,
    remaining: Math.max(0, Number(b.total_price || 0) - paid),
    delivery_flag: !open ? null : t > max ? 'overdue' : t > due ? 'late' : 'ok',
    ...estimateFor(b.segments, est),
  };
}

async function syncCrewCost(bookingId: number) {
  // Piece-work crew pay is booked as an expense once the wedding has been shot
  const b = await getOne('SELECT * FROM wedding_bookings WHERE id = ?', [bookingId]);
  if (!b) return;
  const shot = ['shot', 'editing', 'ready', 'delivered'].includes(b.status);
  const crew = await getAll(`SELECT c.*, t.name FROM wedding_crew c JOIN team t ON t.id = c.member_id WHERE c.booking_id = ?`, [bookingId]);
  for (const c of crew) {
    const tag = `[فرح:${bookingId} طاقم:${c.id}]`;
    await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%${tag}`]);
    if (shot && c.pay_type === 'piece' && Number(c.pay_amount) > 0) {
      await run('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)',
        [`تغطية فرح ${b.groom_name} — ${c.name} ${tag}`, c.pay_amount, 'تكلفة_مهمة', b.event_date, 'نظام الأفراح']);
    }
  }
}

// How full each hard drive / laptop is: other files + every wedding copy still on it
// (actual size when entered, otherwise the estimate for raw footage)
export async function storageUsage() {
  const est = await getEstimates();
  const devices = await getAll(`SELECT * FROM equipment WHERE kind IN ('hard','laptop') ORDER BY kind, code`);
  const copies = await getAll(`SELECT a.*, b.segments, b.groom_name, b.event_date FROM wedding_archives a
    JOIN wedding_bookings b ON b.id = a.booking_id WHERE a.removed_at IS NULL`);
  return devices.map((d: any) => {
    let used = Number(d.reserved_gb || 0), estimated = 0;
    for (const c of copies.filter((x: any) => x.equipment_id === d.id)) {
      if (c.size_gb != null) used += Number(c.size_gb);
      else if (c.content !== 'final') { const e = estimateFor(c.segments, est).est_max_gb; used += e; estimated += e; }
    }
    const cap = Number(d.capacity_gb || 0);
    return { id: d.id, code: d.code, name: d.name, kind: d.kind, capacity_gb: cap, reserved_gb: Number(d.reserved_gb || 0),
      used_gb: Math.round(used), estimated_part_gb: Math.round(estimated),
      free_gb: cap ? Math.max(0, Math.round(cap - used)) : null, pct: cap ? Math.min(100, Math.round((used / cap) * 100)) : null };
  });
}

export function registerWeddingRoutes(app: Express, logError: (m: string, p: string, e: any) => void) {
  const fail = (req: any, res: any, e: any) => { logError(req.method, req.path, e); res.status(500).json({ error: 'Server error' }); };
  const CREW_ROLE_LABEL: Record<string, string> = { photo: 'مصور فوتو', video: 'مصور فيديو', assistant: 'مساعد', editor: 'مونتير', other: '' };
  const WORK_STATUS: Record<string, string> = { pending: 'لم يبدأ', in_progress: 'جاري العمل', ready: 'جاهز للتسليم', delivered: 'تم التسليم', issue: 'يوجد خلل' };
  const notify = async (memberIds: number[], kind: string, title: string, body: string, link: string) => {
    for (const m of [...new Set(memberIds)].filter(Boolean)) {
      await run('INSERT INTO inbox (member_id, kind, title, body, link, created_at) VALUES (?, ?, ?, ?, ?, ?)', [m, kind, title, body || null, link || null, new Date().toISOString()]);
    }
  };

  // ---------------- Equipment & storage ----------------
  app.get('/api/equipment', async (req, res) => {
    try {
      const rows = await getAll(`SELECT * FROM equipment ORDER BY kind, code`);
      // where each memory card currently is (latest booking not formatted)
      const cards = await getAll(`
        SELECT DISTINCT ON (we.equipment_id) we.equipment_id, we.card_state, b.id AS booking_id, b.groom_name, b.event_date
        FROM wedding_equipment we JOIN wedding_bookings b ON b.id = we.booking_id
        WHERE b.status <> 'cancelled' ORDER BY we.equipment_id, b.event_date DESC`);
      const byId = new Map(cards.map((c: any) => [c.equipment_id, c]));
      const stored = await getAll(`SELECT equipment_id, COUNT(DISTINCT booking_id) AS n FROM wedding_archives WHERE removed_at IS NULL GROUP BY equipment_id`);
      const storedBy = new Map(stored.map((x: any) => [x.equipment_id, Number(x.n)]));
      const usage = new Map((await storageUsage()).map((u: any) => [u.id, u]));
      res.json(rows.map((r: any) => ({ ...r, last_use: byId.get(r.id) || null, stored_grooms: storedBy.get(r.id) || 0, usage: usage.get(r.id) || null })));
    } catch (e) { fail(req, res, e); }
  });

  app.get('/api/equipment/next-code/:kind', async (req, res) => {
    try {
      const k = EQUIPMENT_KINDS[req.params.kind];
      if (!k) return res.status(400).json({ error: 'نوع غير معروف' });
      const rows = await getAll(`SELECT code FROM equipment WHERE code LIKE ?`, [`${k.prefix}-%`]);
      const max = rows.reduce((m: number, r: any) => Math.max(m, parseInt(String(r.code).split('-')[1]) || 0), 0);
      res.json({ code: `${k.prefix}-${String(max + 1).padStart(2, '0')}` });
    } catch (e) { fail(req, res, e); }
  });

  app.post('/api/equipment', async (req, res) => {
    try {
      const { kind, code, name, model, capacity_gb, status, notes, reserved_gb, alias } = req.body;
      if (!EQUIPMENT_KINDS[kind] || !code) return res.status(400).json({ error: 'النوع والرمز مطلوبان' });
      const exists = await getOne('SELECT id FROM equipment WHERE code = ?', [code.trim()]);
      if (exists) return res.status(409).json({ error: 'هذا الرمز مستخدم لقطعة أخرى' });
      const r = await run('INSERT INTO equipment (kind, code, name, model, capacity_gb, status, notes, reserved_gb, alias) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [kind, code.trim(), name || null, model || null, capacity_gb || null, status || 'active', notes || null, Number(reserved_gb) || 0, alias || null]);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });

  app.put('/api/equipment/:id', async (req, res) => {
    try {
      const { kind, code, name, model, capacity_gb, status, notes, reserved_gb, alias } = req.body;
      const dup = await getOne('SELECT id FROM equipment WHERE code = ? AND id <> ?', [code?.trim(), Number(req.params.id)]);
      if (dup) return res.status(409).json({ error: 'هذا الرمز مستخدم لقطعة أخرى' });
      await run('UPDATE equipment SET kind = ?, code = ?, name = ?, model = ?, capacity_gb = ?, status = ?, notes = ?, reserved_gb = ?, alias = ? WHERE id = ?',
        [kind, code?.trim(), name || null, model || null, capacity_gb || null, status || 'active', notes || null, Number(reserved_gb) || 0, alias || null, Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  app.delete('/api/equipment/:id', async (req, res) => {
    try {
      const used = await getOne('SELECT COUNT(*) AS n FROM wedding_equipment WHERE equipment_id = ?', [Number(req.params.id)]);
      if (Number(used?.n) > 0) return res.status(409).json({ error: 'القطعة مستخدمة في حجوزات سابقة — غيّر حالتها إلى "خارج الخدمة" بدل الحذف' });
      await run('DELETE FROM equipment WHERE id = ?', [Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Bookings ----------------
  app.get('/api/weddings', async (req, res) => {
    try {
      const { from, to } = req.query as any;
      const rows = await getAll(
        `SELECT b.*, (SELECT COALESCE(SUM(amount),0) FROM wedding_payments p WHERE p.booking_id = b.id) AS paid_sum,
           (SELECT COUNT(*) FROM wedding_crew c WHERE c.booking_id = b.id) AS crew_count
         FROM wedding_bookings b WHERE (? = '' OR b.event_date >= ?) AND (? = '' OR b.event_date <= ?)
         ORDER BY b.event_date, b.start_time NULLS LAST`,
        [from || '', from || '', to || '', to || '']);
      const est = await getEstimates();
      const edits = await getAll('SELECT booking_id, segment, status FROM wedding_segment_edits');
      res.json(rows.map((b: any) => ({ ...decorate(b, Number(b.paid_sum), est),
        segment_edits: segList(b.segments).map((sg) => ({ segment: sg, status: edits.find((e: any) => e.booking_id === b.id && e.segment === sg)?.status || 'pending' })) })));
    } catch (e) { fail(req, res, e); }
  });

  app.get('/api/weddings/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const b = await getOne('SELECT * FROM wedding_bookings WHERE id = ?', [id]);
      if (!b) return res.status(404).json({ error: 'غير موجود' });
      const [crew, equipment, payments] = await Promise.all([
        getAll(`SELECT c.*, t.name, t.contract_type, t.department, t.phone, t.engagement FROM wedding_crew c JOIN team t ON t.id = c.member_id WHERE c.booking_id = ? ORDER BY c.id`, [id]),
        getAll(`SELECT we.*, e.kind, e.code, e.name, e.model, e.capacity_gb FROM wedding_equipment we JOIN equipment e ON e.id = we.equipment_id WHERE we.booking_id = ? ORDER BY e.kind, e.code`, [id]),
        getAll(`SELECT * FROM wedding_payments WHERE booking_id = ? ORDER BY date, id`, [id]),
      ]);
      await ensureArchiveItems(id);
      const archives = await archivesFor(id);
      const est = await getEstimates();
      const cardCap = equipment.filter((e: any) => e.kind === 'memory').reduce((n: number, e: any) => n + Number(e.capacity_gb || 0), 0);
      res.json({ ...decorate(b, await paidTotal(id), est), cards_capacity_gb: cardCap, crew, equipment, payments, conflicts: await conflictsFor(b),
        archives, ...archiveStatuses(archives), folder_suggestion: suggestFolder(b), archive_items: await archiveItems(id), segment_edits: await segmentEdits(b) });
    } catch (e) { fail(req, res, e); }
  });

  const bookingFields = (body: any) => [
    body.groom_name, body.phone || null, body.event_date, body.start_time || null, body.end_time || null,
    body.venue || null, JSON.stringify(Array.isArray(body.segments) ? body.segments.filter((s: string) => SEGMENTS[s]) : []),
    body.package_notes || null, Number(body.total_price) || 0, body.delivery_due || null, body.notes || null,
    body.shoot_spot || null, body.shoot_time || null,
  ];

  app.post('/api/weddings', async (req, res) => {
    try {
      if (!req.body.groom_name || !req.body.event_date) return res.status(400).json({ error: 'اسم العريس وتاريخ الفرح مطلوبان' });
      const r = await run(`INSERT INTO wedding_bookings (groom_name, phone, event_date, start_time, end_time, venue, segments, package_notes, total_price, delivery_due, notes, shoot_spot, shoot_time, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [...bookingFields(req.body), req.body.status || 'tentative']);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });

  app.put('/api/weddings/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      await run(`UPDATE wedding_bookings SET groom_name = ?, phone = ?, event_date = ?, start_time = ?, end_time = ?, venue = ?, segments = ?,
        package_notes = ?, total_price = ?, delivery_due = ?, notes = ?, shoot_spot = ?, shoot_time = ? WHERE id = ?`, [...bookingFields(req.body), id]);
      await syncCrewCost(id);
      await ensureArchiveItems(id);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // Editing progress of one part; when every part is ready the booking becomes "ready to deliver"
  app.put('/api/weddings/:id/segment-edit', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const b = await getOne('SELECT * FROM wedding_bookings WHERE id = ?', [id]);
      if (!b) return res.status(404).json({ error: 'غير موجود' });
      const { segment, status, editor_group, note, by } = req.body || {};
      if (!segList(b.segments).includes(segment)) return res.status(400).json({ error: 'هذا الجزء غير مسجّل في تغطية الفرح' });
      if (status && !SEG_EDIT_STATUS[status]) return res.status(400).json({ error: 'حالة غير صالحة' });
      const cur = await getOne('SELECT * FROM wedding_segment_edits WHERE booking_id = ? AND segment = ?', [id, segment]);
      const vals = [status || cur?.status || 'pending', editor_group !== undefined ? (editor_group || null) : (cur?.editor_group || EDITOR_GROUP_DEFAULT[segment] || null),
        note !== undefined ? (note || null) : (cur?.note || null), new Date().toISOString(), by || null];
      if (cur) await run('UPDATE wedding_segment_edits SET status = ?, editor_group = ?, note = ?, updated_at = ?, updated_by = ? WHERE id = ?', [...vals, cur.id]);
      else await run('INSERT INTO wedding_segment_edits (status, editor_group, note, updated_at, updated_by, booking_id, segment) VALUES (?, ?, ?, ?, ?, ?, ?)', [...vals, id, segment]);
      // booking status follows the parts (never moves a delivered / cancelled booking)
      const parts = await segmentEdits(b);
      let next = b.status;
      if (!['delivered', 'cancelled', 'tentative'].includes(b.status)) {
        if (parts.length && parts.every((x) => x.status === 'ready')) next = 'ready';
        else if (parts.some((x) => x.status !== 'pending')) next = 'editing';
        else if (b.status === 'editing' || b.status === 'ready') next = 'shot';
      }
      if (next !== b.status) { await run('UPDATE wedding_bookings SET status = ? WHERE id = ?', [next, id]); await syncCrewCost(id); }
      res.json({ success: true, status: next, parts });
    } catch (e) { fail(req, res, e); }
  });

  app.put('/api/weddings/:id/keep-files', async (req, res) => {
    try {
      const keep = !!req.body?.keep;
      await run('UPDATE wedding_bookings SET keep_files = ?, keep_reason = ? WHERE id = ?', [keep ? 1 : 0, keep ? (req.body.reason || null) : null, Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  app.put('/api/weddings/:id/status', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { status } = req.body;
      const allowed = ['tentative', 'confirmed', 'shot', 'editing', 'ready', 'delivered', 'cancelled'];
      if (!allowed.includes(status)) return res.status(400).json({ error: 'حالة غير صالحة' });
      const b = await getOne('SELECT * FROM wedding_bookings WHERE id = ?', [id]);
      if (!b) return res.status(404).json({ error: 'غير موجود' });
      if (status === 'delivered') {
        const remaining = Number(b.total_price || 0) - (await paidTotal(id));
        if (remaining > 0.001) return res.status(409).json({ error: `لا يمكن التسليم قبل سداد كامل المبلغ — المتبقي ${remaining}` });
      }
      await run('UPDATE wedding_bookings SET status = ?, delivered_at = ? WHERE id = ?', [status, status === 'delivered' ? today() : null, id]);
      await syncCrewCost(id);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  app.delete('/api/weddings/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%[فرح:${id} %`]);
      await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%[فرح:${id}]%`]);
      await run('DELETE FROM wedding_archive_checks WHERE archive_id IN (SELECT id FROM wedding_archives WHERE booking_id = ?)', [id]);
      for (const t of ['wedding_crew', 'wedding_equipment', 'wedding_payments', 'wedding_archives', 'wedding_archive_items']) await run(`DELETE FROM ${t} WHERE booking_id = ?`, [id]);
      await run('DELETE FROM wedding_bookings WHERE id = ?', [id]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Crew ----------------
  app.post('/api/weddings/:id/crew', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { member_id, role, pay_type, pay_amount, notes } = req.body;
      if (!member_id) return res.status(400).json({ error: 'اختر عضو الفريق' });
      const r = await run('INSERT INTO wedding_crew (booking_id, member_id, role, pay_type, pay_amount, notes) VALUES (?, ?, ?, ?, ?, ?)',
        [id, Number(member_id), role || 'photo', pay_type || 'piece', Number(pay_amount) || 0, notes || null]);
      await syncCrewCost(id);
      const b = await getOne('SELECT * FROM wedding_bookings WHERE id = ?', [id]);
      const who = await getOne('SELECT engagement FROM team WHERE id = ?', [Number(member_id)]);
      if ((who?.engagement || 'staff') === 'staff') await notify([Number(member_id)], 'wedding_assigned', `تم تعيينك ${CREW_ROLE_LABEL[role || 'photo'] || ''} في فرح ${b.groom_name}`,
        [b.event_date, b.start_time && `الساعة ${b.start_time}`, b.venue && `الصالة: ${b.venue}`, b.shoot_spot && `زاوية التصوير: ${b.shoot_spot}`].filter(Boolean).join(' · '),
        '/team-dashboard');
      res.json({ id: r.id, conflicts: (await conflictsFor(b)).filter((c: any) => c.member_id === Number(member_id)) });
    } catch (e) { fail(req, res, e); }
  });

  app.put('/api/wedding-crew/:id', async (req, res) => {
    try {
      const c = await getOne('SELECT * FROM wedding_crew WHERE id = ?', [Number(req.params.id)]);
      if (!c) return res.status(404).json({ error: 'غير موجود' });
      const { role, pay_type, pay_amount, notes } = req.body;
      await run('UPDATE wedding_crew SET role = ?, pay_type = ?, pay_amount = ?, notes = ? WHERE id = ?',
        [role || c.role, pay_type || c.pay_type, Number(pay_amount) || 0, notes ?? c.notes, c.id]);
      await syncCrewCost(c.booking_id);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // a crew member updates the state of their own work; the management is notified
  app.put('/api/wedding-crew/:id/work-status', async (req, res) => {
    try {
      const { status, actor_id, note } = req.body || {};
      if (status === 'issue' && !String(note || '').trim()) return res.status(400).json({ error: 'اكتب ما هو الخلل' });
      if (!WORK_STATUS[status]) return res.status(400).json({ error: 'حالة غير صالحة' });
      const c = await getOne(`SELECT c.*, t.name, b.groom_name, b.event_date FROM wedding_crew c JOIN team t ON t.id = c.member_id
        JOIN wedding_bookings b ON b.id = c.booking_id WHERE c.id = ?`, [Number(req.params.id)]);
      if (!c) return res.status(404).json({ error: 'غير موجود' });
      await run('UPDATE wedding_crew SET work_status = ?, status_at = ?, work_note = ? WHERE id = ?', [status, new Date().toISOString(), note ? String(note).trim() : null, c.id]);
      const managers = await getAll(`SELECT id FROM team WHERE type = 'admin' AND COALESCE(department, 'general') IN ('general', 'weddings')`);
      await notify(managers.map((m: any) => Number(m.id)).filter((m: number) => m !== Number(actor_id) && m !== Number(c.member_id)),
        'wedding_work_status', `${c.name}: ${WORK_STATUS[status]} — فرح ${c.groom_name}`,
        [note ? `📝 ${String(note).trim()}` : '', `${CREW_ROLE_LABEL[c.role] || ''} · ${c.event_date}`].filter(Boolean).join(' — '), `/weddings/bookings/${c.booking_id}`);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // what a crew member may see about a booking they work on: the brief only (no prices, no client phone, no payments)
  app.get('/api/my/booking/:crewId', async (req, res) => {
    try {
      const me = Number(req.query.member);
      const c = await getOne('SELECT * FROM wedding_crew WHERE id = ?', [Number(req.params.crewId)]);
      if (!c || (me && Number(c.member_id) !== me)) return res.status(404).json({ error: 'غير موجود' });
      const b = await getOne(`SELECT id, groom_name, event_date, start_time, end_time, venue, shoot_spot, shoot_time, segments, notes, delivery_due, status
        FROM wedding_bookings WHERE id = ?`, [c.booking_id]);
      if (!b) return res.status(404).json({ error: 'غير موجود' });
      const crew = await getAll(`SELECT t.name, w.role FROM wedding_crew w JOIN team t ON t.id = w.member_id WHERE w.booking_id = ? ORDER BY w.id`, [c.booking_id]);
      res.json({ ...b, crew_id: c.id, my_role: c.role, work_status: c.work_status || 'pending', work_note: c.work_note, status_at: c.status_at, crew });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Collaborators (freelance / on-call cards) ----------------
  const SHOT = `('shot','editing','ready','delivered')`;
  const earnedSql = `COALESCE((SELECT SUM(c.pay_amount) FROM wedding_crew c JOIN wedding_bookings b ON b.id = c.booking_id
      WHERE c.member_id = t.id AND c.pay_type = 'piece' AND b.status IN ${SHOT}), 0)`;
  const paidSql = `COALESCE((SELECT SUM(p.amount) FROM wedding_crew_payouts p WHERE p.member_id = t.id), 0)`;
  app.get('/api/collaborators', async (req, res) => {
    try {
      const rows = await getAll(`SELECT t.id, t.name, t.phone, t.role, t.engagement, t.specialty, t.gear, t.rating, t.admin_notes, t.piece_price, t.avatar, t.avatar_icon,
          (SELECT COUNT(*) FROM wedding_crew c WHERE c.member_id = t.id) AS jobs,
          (SELECT MAX(b.event_date) FROM wedding_crew c JOIN wedding_bookings b ON b.id = c.booking_id WHERE c.member_id = t.id) AS last_job,
          ${earnedSql} AS earned, ${paidSql} AS paid
        FROM team t WHERE COALESCE(t.engagement, 'staff') <> 'staff' ORDER BY t.engagement, t.name`);
      res.json(rows.map((r: any) => ({ ...r, earned: Number(r.earned), paid: Number(r.paid), balance: Number(r.earned) - Number(r.paid) })));
    } catch (e) { fail(req, res, e); }
  });
  app.post('/api/collaborators', async (req, res) => {
    try {
      const b = req.body || {};
      if (!String(b.name || '').trim()) return res.status(400).json({ error: 'اكتب الاسم' });
      const engagement = ['freelance', 'oncall', 'staff'].includes(b.engagement) ? b.engagement : 'oncall';
      const r = await run(`INSERT INTO team (name, phone, role, type, contract_type, piece_price, engagement, specialty, gear, rating, admin_notes, department)
        VALUES (?, ?, ?, 'member', 'piecework', ?, ?, ?, ?, ?, ?, 'weddings')`,
        [String(b.name).trim(), b.phone || null, b.role || b.specialty || null, b.piece_price === '' || b.piece_price == null ? null : Number(b.piece_price),
          engagement, b.specialty || null, b.gear || null, b.rating ? Number(b.rating) : null, b.admin_notes || null]);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.put('/api/collaborators/:id', async (req, res) => {
    try {
      const t = await getOne('SELECT * FROM team WHERE id = ?', [Number(req.params.id)]);
      if (!t) return res.status(404).json({ error: 'غير موجود' });
      const b = req.body || {};
      const v = (k: string) => (b[k] === undefined ? t[k] : b[k] === '' ? null : b[k]);
      await run(`UPDATE team SET name = ?, phone = ?, role = ?, piece_price = ?, engagement = ?, specialty = ?, gear = ?, rating = ?, admin_notes = ? WHERE id = ?`,
        [v('name') || t.name, v('phone'), v('role'), v('piece_price') == null ? null : Number(v('piece_price')), v('engagement') || 'oncall',
          v('specialty'), v('gear'), v('rating') == null ? null : Number(v('rating')), v('admin_notes'), t.id]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });
  // one person's card: jobs and dues (works for staff too)
  app.get('/api/collaborators/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const t = await getOne(`SELECT t.*, ${earnedSql} AS earned, ${paidSql} AS paid FROM team t WHERE t.id = ?`, [id]);
      if (!t) return res.status(404).json({ error: 'غير موجود' });
      delete t.password; delete t.salary;
      const jobs = await getAll(`SELECT c.id AS crew_id, c.role, c.pay_type, c.pay_amount, c.work_status, b.id AS booking_id, b.groom_name, b.event_date, b.venue, b.status
        FROM wedding_crew c JOIN wedding_bookings b ON b.id = c.booking_id WHERE c.member_id = ? ORDER BY b.event_date DESC`, [id]);
      const payouts = await getAll('SELECT * FROM wedding_crew_payouts WHERE member_id = ? ORDER BY date DESC, id DESC', [id]);
      res.json({ ...t, earned: Number(t.earned), paid: Number(t.paid), balance: Number(t.earned) - Number(t.paid), jobs, payouts });
    } catch (e) { fail(req, res, e); }
  });
  app.post('/api/collaborators/:id/payouts', async (req, res) => {
    try {
      const amount = Number(req.body?.amount);
      if (!(amount > 0)) return res.status(400).json({ error: 'اكتب المبلغ' });
      const r = await run('INSERT INTO wedding_crew_payouts (member_id, amount, date, note, created_at) VALUES (?, ?, ?, ?, ?)',
        [Number(req.params.id), amount, req.body.date || new Date().toISOString().slice(0, 10), req.body.note || null, new Date().toISOString()]);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });
  app.delete('/api/crew-payouts/:id', async (req, res) => {
    try { await run('DELETE FROM wedding_crew_payouts WHERE id = ?', [Number(req.params.id)]); res.json({ success: true }); }
    catch (e) { fail(req, res, e); }
  });

  // the weddings a person is assigned to (for "my page")
  app.get('/api/my/wedding-work/:memberId', async (req, res) => {
    try {
      const rows = await getAll(`SELECT c.id AS crew_id, c.role, c.work_status, c.work_note, c.status_at, b.id AS booking_id, b.groom_name, b.event_date,
          b.start_time, b.end_time, b.venue, b.shoot_spot, b.shoot_time, b.notes, b.status AS booking_status, b.delivery_due, b.segments
        FROM wedding_crew c JOIN wedding_bookings b ON b.id = c.booking_id
        WHERE c.member_id = ? AND b.status <> 'cancelled' AND (c.work_status IS DISTINCT FROM 'delivered' OR b.event_date >= ?)
        ORDER BY b.event_date`, [Number(req.params.memberId), new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)]);
      res.json(rows);
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Personal notifications (bell) ----------------
  app.get('/api/inbox/:memberId', async (req, res) => {
    try {
      const id = Number(req.params.memberId);
      const items = await getAll('SELECT * FROM inbox WHERE member_id = ? ORDER BY id DESC LIMIT 40', [id]);
      const u = await getOne('SELECT COUNT(*) AS n FROM inbox WHERE member_id = ? AND read_at IS NULL', [id]);
      res.json({ items, unread: Number(u?.n || 0) });
    } catch (e) { fail(req, res, e); }
  });
  app.put('/api/inbox/:memberId/read-all', async (req, res) => {
    try { await run('UPDATE inbox SET read_at = ? WHERE member_id = ? AND read_at IS NULL', [new Date().toISOString(), Number(req.params.memberId)]); res.json({ success: true }); }
    catch (e) { fail(req, res, e); }
  });
  app.put('/api/inbox/item/:id/read', async (req, res) => {
    try { await run('UPDATE inbox SET read_at = ? WHERE id = ? AND read_at IS NULL', [new Date().toISOString(), Number(req.params.id)]); res.json({ success: true }); }
    catch (e) { fail(req, res, e); }
  });

  app.delete('/api/wedding-crew/:id', async (req, res) => {
    try {
      const c = await getOne('SELECT * FROM wedding_crew WHERE id = ?', [Number(req.params.id)]);
      if (c) {
        await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%[فرح:${c.booking_id} طاقم:${c.id}]`]);
        await run('DELETE FROM wedding_crew WHERE id = ?', [c.id]);
      }
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Equipment on a booking ----------------
  app.post('/api/weddings/:id/equipment', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const eqId = Number(req.body.equipment_id);
      const dup = await getOne('SELECT id FROM wedding_equipment WHERE booking_id = ? AND equipment_id = ?', [id, eqId]);
      if (dup) return res.status(409).json({ error: 'القطعة مضافة لهذا الفرح مسبقاً' });
      const r = await run('INSERT INTO wedding_equipment (booking_id, equipment_id) VALUES (?, ?)', [id, eqId]);
      const b = await getOne('SELECT * FROM wedding_bookings WHERE id = ?', [id]);
      res.json({ id: r.id, conflicts: (await conflictsFor(b)).filter((c: any) => c.equipment_id === eqId) });
    } catch (e) { fail(req, res, e); }
  });

  app.put('/api/wedding-equipment/:id', async (req, res) => {
    try {
      const { card_state, notes, force } = req.body;
      if (card_state && !CARD_STATES.includes(card_state)) return res.status(400).json({ error: 'حالة غير صالحة' });
      const row = await getOne('SELECT * FROM wedding_equipment WHERE id = ?', [Number(req.params.id)]);
      if (!row) return res.status(404).json({ error: 'غير موجود' });
      if (card_state === 'backed_up' && !force) {
        const st = archiveStatuses(await archivesFor(row.booking_id)).archive_status_raw;
        if (st !== 'complete') return res.status(409).json({ error: 'المادة الخام لم تصل بعد كاملة إلى نسختين على جهازين مختلفين (راجع قسم الأرشيف — الخام)', needs_force: true });
      }
      if (card_state === 'formatted' && row.card_state !== 'backed_up' && !force) {
        return res.status(409).json({ error: 'لا تُفرمت الكرت قبل تأكيد النسخة الاحتياطية على جهاز ثانٍ', needs_force: true });
      }
      await run('UPDATE wedding_equipment SET card_state = ?, notes = ? WHERE id = ?', [card_state || row.card_state, notes ?? row.notes, row.id]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  app.delete('/api/wedding-equipment/:id', async (req, res) => {
    try { await run('DELETE FROM wedding_equipment WHERE id = ?', [Number(req.params.id)]); res.json({ success: true }); }
    catch (e) { fail(req, res, e); }
  });

  // ---------------- Payments (linked to finance as income) ----------------
  app.post('/api/weddings/:id/payments', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { amount, kind, date, note, date_approx } = req.body;
      if (!(Number(amount) > 0)) return res.status(400).json({ error: 'أدخل مبلغاً صحيحاً' });
      const b = await getOne('SELECT * FROM wedding_bookings WHERE id = ?', [id]);
      if (!b) return res.status(404).json({ error: 'غير موجود' });
      const d = date || today();
      const r = await run('INSERT INTO wedding_payments (booking_id, amount, kind, date, note, date_approx) VALUES (?, ?, ?, ?, ?, ?)', [id, Number(amount), kind || 'installment', d, note || null, date_approx ? 1 : 0]);
      const label = kind === 'deposit' ? 'عربون' : kind === 'final' ? 'دفعة نهائية' : 'دفعة';
      await run('INSERT INTO expenses (title, amount, category, date, created_by) VALUES (?, ?, ?, ?, ?)',
        [`${label} فرح ${b.groom_name} [فرح:${id}] [دفعة:${r.id}]`, Number(amount), 'إيرادات_مشروع', d, 'نظام الأفراح']);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });

  app.delete('/api/wedding-payments/:id', async (req, res) => {
    try {
      const pid = Number(req.params.id);
      await run(`DELETE FROM expenses WHERE title LIKE ?`, [`%[دفعة:${pid}]`]);
      await run('DELETE FROM wedding_payments WHERE id = ?', [pid]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Archive (where each groom's files live) ----------------
  app.put('/api/weddings/:id/folder', async (req, res) => {
    try {
      const name = String(req.body.folder_name || '').trim();
      await run('UPDATE wedding_bookings SET folder_name = ? WHERE id = ?', [name || null, Number(req.params.id)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  app.post('/api/weddings/:id/archives', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { copy_type, equipment_id, path, verified, notes } = req.body;
      if (!equipment_id) return res.status(400).json({ error: 'اختر الهارد أو الجهاز' });
      const eq = await getOne('SELECT kind FROM equipment WHERE id = ?', [Number(equipment_id)]);
      if (!eq || !['hard', 'laptop'].includes(eq.kind)) return res.status(400).json({ error: 'الأرشفة تكون على هارد أو جهاز فقط' });
      const b = await getOne('SELECT * FROM wedding_bookings WHERE id = ?', [id]);
      if (b && !b.folder_name) await run('UPDATE wedding_bookings SET folder_name = ? WHERE id = ?', [suggestFolder(b), id]);
      await ensureArchiveItems(id);
      const content = req.body.content === 'raw' ? 'raw' : 'final';
      const size = req.body.size_gb === '' || req.body.size_gb == null ? null : Number(req.body.size_gb);
      const r = await run(`INSERT INTO wedding_archives (booking_id, copy_type, equipment_id, path, verified, verified_at, notes, content, size_gb) VALUES (?, ?, ?, ?, 0, NULL, ?, ?, ?)`,
        [id, copy_type === 'backup' ? 'backup' : 'primary', Number(equipment_id), path || null, notes || null, content, size]);
      if (verified) {
        for (const it of (await archiveItems(id)).filter((x: any) => x.category === content)) await run('INSERT INTO wedding_archive_checks (archive_id, item_id, checked_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', [r.id, it.id, today()]);
        await syncVerified(r.id);
      }
      const copies = await archivesFor(id);
      res.json({ id: r.id, ...archiveStatuses(copies) });
    } catch (e) { fail(req, res, e); }
  });

  app.put('/api/wedding-archives/:id', async (req, res) => {
    try {
      const a = await getOne('SELECT * FROM wedding_archives WHERE id = ?', [Number(req.params.id)]);
      if (!a) return res.status(404).json({ error: 'غير موجود' });
      const size = req.body.size_gb === undefined ? a.size_gb : (req.body.size_gb === '' || req.body.size_gb === null ? null : Number(req.body.size_gb));
      await run('UPDATE wedding_archives SET path = ?, equipment_id = ?, copy_type = ?, notes = ?, size_gb = ? WHERE id = ?', [
        req.body.path ?? a.path, Number(req.body.equipment_id ?? a.equipment_id), req.body.copy_type ?? a.copy_type, req.body.notes ?? a.notes, size, a.id]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // Confirm (or un-confirm) that one file reached this copy. item_id 'all' confirms every file.
  app.put('/api/wedding-archives/:id/check', async (req, res) => {
    try {
      const a = await getOne('SELECT * FROM wedding_archives WHERE id = ?', [Number(req.params.id)]);
      if (!a) return res.status(404).json({ error: 'غير موجود' });
      const { item_id, done } = req.body;
      const ids = item_id === 'all'
        ? (await archiveItems(a.booking_id)).filter((i: any) => !a.content || a.content === 'all' || i.category === a.content).map((i: any) => i.id)
        : [Number(item_id)];
      for (const iid of ids) {
        if (done) await run('INSERT INTO wedding_archive_checks (archive_id, item_id, checked_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', [a.id, iid, today()]);
        else await run('DELETE FROM wedding_archive_checks WHERE archive_id = ? AND item_id = ?', [a.id, iid]);
      }
      await syncVerified(a.id);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  app.post('/api/weddings/:id/archive-items', async (req, res) => {
    try {
      const label = String(req.body.label || '').trim();
      if (!label) return res.status(400).json({ error: 'اكتب اسم الملف' });
      const n = await getOne('SELECT COUNT(*) AS n FROM wedding_archive_items WHERE booking_id = ?', [Number(req.params.id)]);
      const category = req.body.category === 'raw' ? 'raw' : 'final';
      const r = await run('INSERT INTO wedding_archive_items (booking_id, item_key, label, sort, category) VALUES (?, ?, ?, ?, ?)', [Number(req.params.id), `custom_${Date.now()}`, label, Number(n?.n || 0), category]);
      for (const c of await getAll('SELECT id FROM wedding_archives WHERE booking_id = ?', [Number(req.params.id)])) await syncVerified(c.id);
      res.json({ id: r.id });
    } catch (e) { fail(req, res, e); }
  });

  app.delete('/api/wedding-archive-items/:id', async (req, res) => {
    try {
      const it = await getOne('SELECT * FROM wedding_archive_items WHERE id = ?', [Number(req.params.id)]);
      if (it) {
        await run('DELETE FROM wedding_archive_checks WHERE item_id = ?', [it.id]);
        await run('DELETE FROM wedding_archive_items WHERE id = ?', [it.id]);
        for (const c of await getAll('SELECT id FROM wedding_archives WHERE booking_id = ?', [it.booking_id])) await syncVerified(c.id);
      }
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  app.delete('/api/wedding-archives/:id', async (req, res) => {
    try {
      await run('DELETE FROM wedding_archive_checks WHERE archive_id = ?', [Number(req.params.id)]);
      await run('DELETE FROM wedding_archives WHERE id = ?', [Number(req.params.id)]);
      res.json({ success: true });
    }
    catch (e) { fail(req, res, e); }
  });

  app.get('/api/archive-overview', async (req, res) => {
    try {
      const bookings = await getAll(`SELECT * FROM wedding_bookings WHERE status <> 'cancelled' AND (event_date <= ? OR status IN ('shot','editing','ready','delivered'))
        ORDER BY event_date DESC`, [today()]);
      const all: any[] = [];
      const rows = [];
      for (const b of bookings) {
        await ensureArchiveItems(b.id);
        const copies = await archivesFor(b.id);
        all.push(...copies);
        rows.push({ id: b.id, groom_name: b.groom_name, event_date: b.event_date, status: b.status, keep_files: !!b.keep_files, keep_reason: b.keep_reason,
          folder_name: b.folder_name || suggestFolder(b), folder_saved: !!b.folder_name, copies, ...archiveStatuses(copies) });
      }
      const est = await getEstimates();
      const usage = await storageUsage();
      const upcoming = await getAll(`SELECT * FROM wedding_bookings WHERE status NOT IN ('cancelled') AND event_date > ? AND event_date <= ? ORDER BY event_date`, [today(), addDays(today(), 7)]);
      const upcomingRows = upcoming.map((b: any) => ({ id: b.id, groom_name: b.groom_name, event_date: b.event_date, ...estimateFor(b.segments, est) }));
      for (const r of rows as any[]) Object.assign(r, estimateFor(bookings.find((b: any) => b.id === r.id)?.segments, est));
      // delivered weddings whose files can now be cleared (never the ones marked "keep files")
      const to_delete = (rows as any[]).filter((r) => r.status === 'delivered' && !r.keep_files && r.copies.some((c: any) => !c.removed_at))
        .map((r) => ({ id: r.id, groom_name: r.groom_name, event_date: r.event_date, copies: r.copies.filter((c: any) => !c.removed_at).map((c: any) => ({ id: c.id, code: c.code, alias: c.alias, path: c.path, copy_type: c.copy_type })) }));
      res.json({ rows, to_delete, upcoming: upcomingRows, estimates: est, segments: SEGMENTS,
        devices: usage.map((d: any) => {
          const list = all.filter((a: any) => a.equipment_id === d.id).map((a: any) => {
            const b = bookings.find((x: any) => x.id === a.booking_id);
            return { id: a.id, booking_id: a.booking_id, groom_name: b?.groom_name, event_date: b?.event_date, keep_files: !!b?.keep_files, copy_type: a.copy_type, content: a.content,
              verified: a.verified, path: a.path, items_done: a.items_done, items_total: a.items_total, size_gb: a.size_gb, removed_at: a.removed_at };
          });
          return { ...d, grooms: new Set(list.filter((x: any) => !x.removed_at).map((x: any) => x.booking_id)).size, list };
        }) });
    } catch (e) { fail(req, res, e); }
  });

  // Files deleted from a device (e.g. working drive cleared after delivery) — frees its space
  app.put('/api/wedding-archives/:id/removed', async (req, res) => {
    try {
      const a = await getOne('SELECT * FROM wedding_archives WHERE id = ?', [Number(req.params.id)]);
      if (!a) return res.status(404).json({ error: 'غير موجود' });
      if (req.body.removed) {
        const bk = await getOne('SELECT keep_files, keep_reason FROM wedding_bookings WHERE id = ?', [a.booking_id]);
        if (bk?.keep_files && !req.body.force) {
          return res.status(409).json({ error: `ملفات هذا الفرح محفوظة ولا تُحذف${bk.keep_reason ? ` (${bk.keep_reason})` : ''}`, needs_force: true });
        }
        const copies = await archivesFor(a.booking_id);
        const others = copies.filter((c: any) => c.id !== a.id && !c.removed_at && c.verified &&
          ((c.content || 'all') === 'all' || (a.content || 'all') === 'all' || c.content === a.content));
        if (!others.length && !req.body.force) {
          return res.status(409).json({ error: 'لا توجد نسخة أخرى مكتملة لهذه الملفات — الحذف سيُفقدها نهائياً', needs_force: true });
        }
      }
      await run('UPDATE wedding_archives SET removed_at = ? WHERE id = ?', [req.body.removed ? today() : null, a.id]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  app.get('/api/wedding-estimates', async (req, res) => {
    try { res.json({ estimates: await getEstimates(), labels: SEGMENTS }); } catch (e) { fail(req, res, e); }
  });
  app.put('/api/wedding-estimates', async (req, res) => {
    try {
      const clean: Record<string, [number, number]> = {};
      for (const k of Object.keys(SEGMENTS)) {
        const v = req.body?.[k];
        if (Array.isArray(v)) clean[k] = [Math.max(0, Number(v[0]) || 0), Math.max(0, Number(v[1]) || 0)];
      }
      await rawQuery(`INSERT INTO app_settings (key, value, updated_at) VALUES ('wedding_estimates', $1, NOW())
        ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW()`, [JSON.stringify(clean)]);
      res.json({ success: true });
    } catch (e) { fail(req, res, e); }
  });

  // ---------------- Dashboard overview ----------------
  app.get('/api/weddings-overview', async (req, res) => {
    try {
      const t = today();
      const weekEnd = addDays(t, 7);
      const est = await getEstimates();
      const week = await getAll(`SELECT * FROM wedding_bookings WHERE event_date >= ? AND event_date <= ? AND ${ACTIVE} ORDER BY event_date, start_time NULLS LAST`, [t, weekEnd]);
      const weekFull = [];
      for (const b of week) {
        const crew = await getAll(`SELECT c.role, t.name FROM wedding_crew c JOIN team t ON t.id = c.member_id WHERE c.booking_id = ?`, [b.id]);
        const equipment = await getAll(`SELECT e.kind, e.code, e.capacity_gb FROM wedding_equipment we JOIN equipment e ON e.id = we.equipment_id WHERE we.booking_id = ? ORDER BY e.kind, e.code`, [b.id]);
        const cardCap = equipment.filter((e: any) => e.kind === 'memory').reduce((n: number, e: any) => n + Number(e.capacity_gb || 0), 0);
        weekFull.push({ ...decorate(b, await paidTotal(b.id), est), cards_capacity_gb: cardCap, crew, equipment, conflicts: await conflictsFor(b) });
      }
      const open = await getAll(`SELECT * FROM wedding_bookings WHERE status IN ('confirmed','shot','editing','ready') AND event_date <= ? ORDER BY event_date`, [t]);
      const deliveries = [];
      for (const b of open) deliveries.push(decorate(b, await paidTotal(b.id), est));
      const cards = await getAll(`
        SELECT we.id, we.card_state, e.code, e.capacity_gb, b.groom_name, b.event_date, b.id AS booking_id
        FROM wedding_equipment we JOIN equipment e ON e.id = we.equipment_id JOIN wedding_bookings b ON b.id = we.booking_id
        WHERE e.kind = 'memory' AND we.card_state IN ('used','offloaded') AND b.${ACTIVE} ORDER BY b.event_date`);
      const unpaid = await getAll(`
        SELECT b.id, b.groom_name, b.event_date, b.total_price, COALESCE(SUM(p.amount),0) AS paid
        FROM wedding_bookings b LEFT JOIN wedding_payments p ON p.booking_id = b.id
        WHERE b.${ACTIVE} AND b.status <> 'delivered' GROUP BY b.id HAVING b.total_price - COALESCE(SUM(p.amount),0) > 0 ORDER BY b.event_date`);
      const shotRows = await getAll(`SELECT id FROM wedding_bookings WHERE status IN ('shot','editing','ready','delivered')`);
      let noBackup = 0;
      for (const r of shotRows) if (archiveStatuses(await archivesFor(r.id)).archive_status !== 'complete') noBackup++;
      const storage = await storageUsage();
      res.json({ today: t, week: weekFull, deliveries, cards, no_backup: noBackup, storage,
        week_est_max_gb: weekFull.reduce((n: number, w: any) => n + w.est_max_gb, 0), unpaid: unpaid.map((u: any) => ({ ...u, remaining: Number(u.total_price) - Number(u.paid) })) });
    } catch (e) { fail(req, res, e); }
  });
}
