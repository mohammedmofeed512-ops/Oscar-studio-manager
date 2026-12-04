// Offline-first engine: runs the studio API inside the browser on a local database,
// and keeps it in sync with the cloud (Supabase) whenever there is internet.
import { db, rawQuery, initSchema } from './pgdb-browser';
import { initWeddingsSchema } from '../../weddings';
import { initAcademySchema } from '../../academy';
import { initProductionSchema } from '../../production';
import { initFinanceSchema } from '../../finance';
import { registerApiRoutes } from '../../routes';
import { createApp } from './miniExpress';
import { SUPABASE_URL, SUPABASE_KEY, LOGIN_DOMAIN, DEVICE_RANGE } from './config';

const LOCAL_ONLY = new Set(['studio_backups', '_outbox', '_meta']);

// ---------------------------------------------------------------- session
export type Session = { access_token: string; refresh_token: string; expires_at: number; user_id: string };
const SKEY = 'oscar_session';
export const getSession = (): Session | null => { try { return JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch { return null; } };
const saveSession = (s: Session | null) => { s ? localStorage.setItem(SKEY, JSON.stringify(s)) : localStorage.removeItem(SKEY); };

async function authCall(path: string, body: any, token?: string) {
  const r = await fetchNet(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: path.startsWith('user') ? 'PUT' : 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error_description || d.msg || d.message || 'auth error');
  return d;
}
const toSession = (d: any): Session => ({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Date.now() + (d.expires_in || 3600) * 1000, user_id: d.user?.id });

export async function signIn(username: string, password: string) {
  const d = await authCall('token?grant_type=password', { email: `${username.trim().toLowerCase()}@${LOGIN_DOMAIN}`, password })
    .catch((e) => { throw new Error(/invalid/i.test(e.message) ? 'اسم المستخدم أو كلمة السر غير صحيحة' : e.message); });
  saveSession(toSession(d));
}
async function validToken(): Promise<string> {
  let s = getSession();
  if (!s) throw new Error('not signed in');
  if (Date.now() > s.expires_at - 60_000) {
    const d = await authCall('token?grant_type=refresh_token', { refresh_token: s.refresh_token });
    s = toSession(d); saveSession(s);
  }
  return s.access_token;
}
export async function changePassword(newPassword: string) {
  await authCall('user', { password: newPassword }, await validToken());
  await rpc('oscar_password_changed', {});
}
export function signOutLocal() { saveSession(null); localStorage.removeItem('oscar_me'); }

// ---------------------------------------------------------------- network
const nativeFetch = window.fetch.bind(window);
export const fetchNet = nativeFetch;
export async function rpc(fn: string, args: any) {
  const r = await nativeFetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${await validToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(d?.message || `rpc ${fn} ${r.status}`);
  return d;
}

// ---------------------------------------------------------------- local db
async function meta(key: string): Promise<any> {
  const r = await db.query<{ value: any }>('SELECT value FROM _meta WHERE key = $1', [key]);
  return r.rows[0]?.value ?? null;
}
async function setMeta(key: string, value: any) {
  await db.query('INSERT INTO _meta (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [key, JSON.stringify(value)]);
}

let tables: string[] = [];
const columns = new Map<string, string[]>();

async function setupTracking() {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS _meta (key TEXT PRIMARY KEY, value JSONB);
    CREATE TABLE IF NOT EXISTS _outbox (seq BIGSERIAL PRIMARY KEY, tbl TEXT NOT NULL, pk BIGINT NOT NULL, op TEXT NOT NULL, at TIMESTAMPTZ DEFAULT NOW());
    CREATE OR REPLACE FUNCTION _track() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF coalesce(current_setting('oscar.applying', true), '') = '1' THEN RETURN NULL; END IF;
      INSERT INTO _outbox (tbl, pk, op) VALUES (TG_TABLE_NAME, CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END, TG_OP);
      RETURN NULL;
    END $$;
  `);
  const r = await db.query<{ table_name: string }>(`
    SELECT c.table_name FROM information_schema.columns c JOIN information_schema.tables t
      ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'id' AND t.table_type = 'BASE TABLE'`);
  tables = r.rows.map((x) => x.table_name).filter((t) => !LOCAL_ONLY.has(t));
  for (const t of tables) {
    await db.exec(`DROP TRIGGER IF EXISTS _track ON "${t}"; CREATE TRIGGER _track AFTER INSERT OR UPDATE OR DELETE ON "${t}" FOR EACH ROW EXECUTE FUNCTION _track();`);
    const c = await db.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`, [t]);
    columns.set(t, c.rows.map((x) => x.column_name));
  }
}

// keep this device's new ids inside its own range so devices never collide
async function applyIdRange(device: number) {
  const lo = device * DEVICE_RANGE, hi = lo + DEVICE_RANGE;
  for (const t of tables) {
    const s = await db.query<{ seq: string | null }>(`SELECT pg_get_serial_sequence($1, 'id') AS seq`, [t]);
    const seq = s.rows[0]?.seq; if (!seq) continue;
    const m = await db.query<{ mx: number | null }>(`SELECT max(id)::int AS mx FROM "${t}" WHERE id >= $1 AND id < $2`, [lo, hi]);
    await db.query(`SELECT setval($1, $2, $3)`, [seq, m.rows[0]?.mx ?? lo, m.rows[0]?.mx != null]);
  }
}

// ---------------------------------------------------------------- sync
export const syncState = { online: navigator.onLine, syncing: false, lastSync: null as string | null, pending: 0, error: null as string | null, rejected: 0 };
const listeners = new Set<() => void>();
export const onSyncChange = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const emit = () => listeners.forEach((f) => f());

async function countPending() {
  const r = await db.query<{ n: number }>('SELECT count(DISTINCT (tbl, pk))::int AS n FROM _outbox');
  syncState.pending = r.rows[0]?.n || 0;
}

async function push(device: number) {
  for (;;) {
    const ob = await db.query<{ tbl: string; pk: string; maxseq: string }>(
      'SELECT tbl, pk, max(seq) AS maxseq FROM _outbox GROUP BY tbl, pk ORDER BY max(seq) LIMIT 300');
    if (!ob.rows.length) return;
    const changes: any[] = [];
    for (const o of ob.rows) {
      const r = await db.query<{ j: any }>(`SELECT to_jsonb(x) AS j FROM "${o.tbl}" x WHERE id = $1`, [o.pk]);
      const row = r.rows[0]?.j;
      changes.push(row ? { tbl: o.tbl, pk: Number(o.pk), data: row } : { tbl: o.tbl, pk: Number(o.pk), deleted: true });
    }
    const res = await rpc('oscar_sync_push', { p_device: device, p_changes: changes });
    syncState.rejected += res?.rejected || 0;
    for (const o of ob.rows) await db.query('DELETE FROM _outbox WHERE tbl = $1 AND pk = $2 AND seq <= $3', [o.tbl, o.pk, o.maxseq]);
  }
}

async function applyRows(rows: any[]) {
  await db.transaction(async (tx) => {
    await tx.query(`SELECT set_config('oscar.applying', '1', true)`);
    for (const r of rows) {
      const cols = columns.get(r.tbl);
      if (!cols) continue; // table unknown on this version
      await tx.query('SAVEPOINT a');
      try {
        if (r.deleted || !r.data) {
          await tx.query(`DELETE FROM "${r.tbl}" WHERE id = $1`, [r.pk]);
        } else {
          const list = cols.map((c) => `"${c}"`).join(', ');
          const upd = cols.filter((c) => c !== 'id').map((c) => `"${c}" = EXCLUDED."${c}"`).join(', ');
          await tx.query(`INSERT INTO "${r.tbl}" (${list}) SELECT ${list} FROM jsonb_populate_record(NULL::"${r.tbl}", $1::jsonb)
                          ON CONFLICT (id) DO UPDATE SET ${upd}`, [JSON.stringify(r.data)]);
        }
        await tx.query('RELEASE SAVEPOINT a');
      } catch (e) {
        await tx.query('ROLLBACK TO SAVEPOINT a');
        console.warn('[sync] skipped', r.tbl, r.pk, e);
      }
    }
  });
}

async function pull() {
  let since = Number(await meta('pull_seq')) || 0;
  for (;;) {
    const d = await rpc('oscar_sync_pull', { p_since: since, p_limit: 2000 });
    if (d.rows?.length) await applyRows(d.rows);
    since = Number(d.max_seq) || since;
    await setMeta('pull_seq', since);
    if (!d.more) break;
  }
}

let syncTimer: any = null; let running: Promise<void> | null = null;
export function syncNow(): Promise<void> {
  if (running) return running;
  running = (async () => {
    if (!getSession() || !navigator.onLine) { syncState.online = navigator.onLine; emit(); return; }
    syncState.syncing = true; syncState.error = null; emit();
    try {
      const device = await ensureDevice();
      await push(device);
      await pull();
      await applyIdRange(device);
      syncState.lastSync = new Date().toISOString(); syncState.online = true;
    } catch (e: any) {
      syncState.error = e?.message || String(e);
      if (/not signed in|JWT|invalid.*token|not a member/i.test(syncState.error!)) window.dispatchEvent(new Event('oscar-auth-expired'));
    } finally {
      await countPending(); syncState.syncing = false; running = null; emit();
    }
  })();
  return running;
}
const scheduleSync = (ms = 1500) => { clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(), ms); };

async function ensureDevice(): Promise<number> {
  let device = Number(await meta('device')) || 0;
  if (!device) {
    device = await rpc('oscar_register_device', { p_label: navigator.userAgent.slice(0, 120) });
    await setMeta('device', device);
    await applyIdRange(device);
  }
  return device;
}

// who am I (cached for offline use)
export async function loadMe(): Promise<any> {
  const me = await rpc('oscar_me', {});
  if (!me) throw new Error('هذا الحساب غير مفعّل في أوسكار');
  const prev = JSON.parse(localStorage.getItem('oscar_me') || 'null');
  localStorage.setItem('oscar_me', JSON.stringify(me));
  // permissions changed or another person signed in on this device -> fetch everything again
  if (prev && (prev.user_id !== me.user_id || prev.role !== me.role || JSON.stringify(prev.departments) !== JSON.stringify(me.departments))) {
    // another person or different permissions: start from a clean copy of what this account may see
    if (prev.user_id === me.user_id) { try { await push(Number(await meta('device'))); } catch { /* offline */ } }
    await db.transaction(async (tx) => {
      await tx.query(`SELECT set_config('oscar.applying', '1', true)`);
      for (const t of tables) await tx.query(`DELETE FROM "${t}"`);
      await tx.query('DELETE FROM _outbox');
    });
    await setMeta('pull_seq', 0);
  }
  return me;
}
export const cachedMe = () => JSON.parse(localStorage.getItem('oscar_me') || 'null');

// ---------------------------------------------------------------- boot
let booted: Promise<void> | null = null;
export function boot(): Promise<void> {
  if (booted) return booted;
  booted = (async () => {
    // ask the browser not to clear this device's data when space is low
    try { await (navigator as any).storage?.persist?.(); } catch { /* ignore */ }
    await initSchema();
    const q = (sql: string) => rawQuery(sql);
    await initWeddingsSchema(q); await initAcademySchema(q); await initProductionSchema(q); await initFinanceSchema(q);
    await setupTracking();
    const device = Number(await meta('device')) || 0;
    if (device) await applyIdRange(device);
    await countPending();

    const app = createApp();
    // the old name/password login is disabled in the cloud version (accounts are checked by the server)
    app.post('/api/login', (_req: any, res: any) => res.status(403).json({ error: 'استخدم شاشة الدخول بالحساب الشخصي' }));
    registerApiRoutes(app, {});
    const apiFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = input instanceof Request ? input : null;
      const url = new URL(req ? req.url : String(input), location.href);
      if (url.origin === location.origin && /(^|\/)api\//.test(url.pathname) && !url.pathname.startsWith('/api/remote')) {
        const method = (init?.method || req?.method || 'GET').toUpperCase();
        let body: any = init?.body ?? (req && method !== 'GET' ? await req.text() : undefined);
        if (typeof body === 'string') { try { body = JSON.parse(body); } catch { /* keep text */ } }
        const res = await app.handle(method, url, body, {});
        if (method !== 'GET') { countPending().then(emit); scheduleSync(); }
        return res;
      }
      return nativeFetch(input as any, init);
    };
    (window as any).fetch = apiFetch;

    window.addEventListener('online', () => { syncState.online = true; emit(); scheduleSync(200); });
    window.addEventListener('offline', () => { syncState.online = false; emit(); });
    setInterval(() => syncNow(), 60_000);
  })();
  return booted;
}
