// Cloud backup to Supabase.
// The app always works fully offline on the local database. When internet is
// available, a full snapshot of the data is pushed to Supabase every few minutes
// (only when something changed). Snapshots can be listed and restored later.
//
// Needs in .env:  SUPABASE_URL, SUPABASE_KEY (anon/publishable), CLOUD_BACKUP_TOKEN
import crypto from 'crypto';
import os from 'os';
import { getAll, rawQuery, withTransaction } from './pgdb.js';

export const CLOUD_TABLES = [
  'projects', 'tasks', 'team', 'expenses', 'goals',
  'evaluations', 'trainee_evaluations', 'notifications',
  'project_updates', 'project_items', 'marketing_strategies',
  'sponsored_ads', 'reels_schedule', 'tasbeeh_records',
  'login_streaks', 'user_badges', 'user_selected_badges',
  'admin_evaluations', 'company_feedback', 'app_settings',
  'equipment', 'wedding_bookings', 'wedding_crew', 'wedding_equipment', 'wedding_payments', 'wedding_archives', 'wedding_archive_items', 'wedding_archive_checks',
  'academy_courses', 'academy_sections', 'academy_students', 'academy_payments', 'academy_costs',
  'academy_addons', 'academy_student_addons', 'recorded_courses', 'recorded_sales', 'recorded_marketing',
  'social_accounts', 'social_stats', 'prod_clients', 'prod_jobs', 'prod_job_payments',
];

const URL_ = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const KEY = process.env.SUPABASE_KEY || '';
const TOKEN = process.env.CLOUD_BACKUP_TOKEN || '';
const INTERVAL_MIN = Number(process.env.CLOUD_SYNC_MINUTES || 5);

export const cloudStatus = {
  enabled: Boolean(URL_ && KEY && TOKEN),
  online: false,
  lastSyncAt: null as string | null,
  lastCheckAt: null as string | null,
  lastError: null as string | null,
  pending: true,
};

let lastPushedHash: string | null = null;
let running = false;

async function rpc(fn: string, body: any, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : null;
  } finally {
    clearTimeout(t);
  }
}

async function buildSnapshot() {
  const data: Record<string, any[]> = {};
  for (const table of CLOUD_TABLES) {
    try { data[table] = await getAll(`SELECT * FROM ${table} ORDER BY id`); } catch { data[table] = []; }
  }
  const hash = crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
  return { data, hash };
}

export async function syncNow(): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  if (!cloudStatus.enabled) return { ok: false, error: 'cloud backup not configured' };
  if (running) return { ok: true, skipped: true };
  running = true;
  cloudStatus.lastCheckAt = new Date().toISOString();
  try {
    const { data, hash } = await buildSnapshot();
    if (hash === lastPushedHash) {
      cloudStatus.pending = false;
      cloudStatus.online = true;
      return { ok: true, skipped: true };
    }
    await rpc('oscar_push_snapshot', {
      p_token: TOKEN, p_data: { ...data, _export_date: [{ date: new Date().toISOString() }] },
      p_hash: hash, p_device: os.hostname(),
    }, 60000);
    lastPushedHash = hash;
    cloudStatus.online = true;
    cloudStatus.pending = false;
    cloudStatus.lastError = null;
    cloudStatus.lastSyncAt = new Date().toISOString();
    console.log('[Cloud] Snapshot uploaded to Supabase');
    return { ok: true };
  } catch (e: any) {
    const wasOnline = cloudStatus.online;
    cloudStatus.online = false;
    cloudStatus.pending = true;
    cloudStatus.lastError = e?.name === 'AbortError' ? 'timeout' : (e?.message || String(e));
    if (wasOnline || !cloudStatus.lastCheckAt) console.log('[Cloud] Offline or failed, will retry later:', cloudStatus.lastError);
    return { ok: false, error: cloudStatus.lastError || 'failed' };
  } finally {
    running = false;
  }
}

export async function listCloudSnapshots() {
  return rpc('oscar_list_snapshots', { p_token: TOKEN });
}

// Replace all local data with a cloud snapshot (id = null -> latest)
export async function restoreFromCloud(id: number | null) {
  const snap = await rpc('oscar_get_snapshot', { p_token: TOKEN, p_id: id }, 60000);
  if (!snap) throw new Error('snapshot not found');
  await withTransaction(async (client) => {
    for (const table of CLOUD_TABLES) {
      const rows: any[] = snap[table];
      if (!Array.isArray(rows)) continue;
      await client.query(`DELETE FROM ${table}`);
      for (const row of rows) {
        const cols = Object.keys(row);
        if (!cols.length) continue;
        const values = cols.map((c) => (row[c] !== null && typeof row[c] === 'object' && !(row[c] instanceof Date) ? JSON.stringify(row[c]) : row[c]));
        await client.query(
          `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')})`,
          values,
        );
      }
      await client.query(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM ${table}), 1))`);
    }
  });
  lastPushedHash = null;
}

export function startCloudSync() {
  if (!cloudStatus.enabled) {
    console.log('[Cloud] Cloud backup disabled (set SUPABASE_URL, SUPABASE_KEY, CLOUD_BACKUP_TOKEN in .env)');
    return;
  }
  console.log(`[Cloud] Cloud backup on: every ${INTERVAL_MIN} min when internet is available`);
  setTimeout(() => syncNow(), 5000);
  setInterval(() => syncNow(), INTERVAL_MIN * 60 * 1000);
}

// Used by the status endpoint
export async function localDataSummary() {
  const r = await rawQuery(`SELECT (SELECT COUNT(*) FROM team) AS team, (SELECT COUNT(*) FROM projects) AS projects, (SELECT COUNT(*) FROM tasks) AS tasks`);
  return r.rows[0];
}
