// Browser replacement for ../../pgdb.ts: same API, data kept on this device (IndexedDB) via PGlite.
import { PGlite, types as pgliteTypes } from '@electric-sql/pglite';
import { PGliteWorker } from '@electric-sql/pglite/worker';
import { initSchemaWith } from '../../schema';

export type QueryResult = { rows: any[]; rowCount: number };
export type DbClient = { query: (sql: string, params?: any[]) => Promise<QueryResult> };

export const DATA_DIR = 'idb://oscar-studio';
// Installed app (home screen / app window): one window only -> run the database directly.
// (on phones the system can freeze an old copy of the app, which then never lets a shared worker go)
// In the browser: one shared database in a worker, so several tabs never overwrite each other.
const standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true);
export const dbMode = standalone ? 'direct' : 'worker';

function makeDirect() {
  const pg = new PGlite('idb://oscar-studio', { relaxedDurability: true });
  let chain: Promise<void> = Promise.resolve();
  // queries don't wait for storage (fast); syncToFs() really waits until the data is written
  (pg as any).syncToFs = () => { chain = chain.then(() => (pg as any).fs.syncToFs(false)).catch(() => {}); return chain; };
  return pg;
}
export const db: PGliteWorker = (standalone
  ? makeDirect()
  : new PGliteWorker(new Worker(new URL('./pglite.worker.ts', import.meta.url), { type: 'module' }))) as any;
// Match the Mac server (node-postgres): BIGINT and NUMERIC come back as strings.
// (set here, not in the options: functions cannot be sent to the worker)
(db as any).parsers[pgliteTypes.INT8] = (v: string) => v;
(db as any).parsers[pgliteTypes.NUMERIC] = (v: string) => v;
const wrap = (r: any): QueryResult => ({ rows: r.rows || [], rowCount: r.affectedRows ?? (r.rows ? r.rows.length : 0) });

async function query(sql: string, params: any[] = []): Promise<QueryResult> {
  if (!params.length && /;\s*\S/.test(sql.trim().replace(/;\s*$/, ''))) {
    const results = await db.exec(sql);
    const last = results[results.length - 1];
    return last ? wrap(last) : { rows: [], rowCount: 0 };
  }
  return wrap(await db.query(sql, params));
}

export const dbKind = 'local';
const toPostgres = (sql: string) => { let i = 0; return sql.replace(/\?/g, () => `$${++i}`); };

export async function getAll(sql: string, params: any[] = []) { return (await query(toPostgres(sql), params)).rows; }
export async function getOne(sql: string, params: any[] = []) { return (await query(toPostgres(sql), params)).rows[0] || null; }
export async function run(sql: string, params: any[] = []) {
  let s = toPostgres(sql);
  if (s.trim().toUpperCase().startsWith('INSERT') && !s.toUpperCase().includes('RETURNING')) s += ' RETURNING id';
  const r = await query(s, params);
  return { id: r.rows[0]?.id || 0, changes: r.rowCount || 0 };
}
export const rawQuery = query;
export async function withTransaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => fn({ query: async (sql, params = []) => wrap(await tx.query(sql, params)) }));
}
export async function closeDb() { await db.close(); }
export async function initSchema() { await initSchemaWith({ query }, { seedAdmins: false }); }
export default { query };
