import pg from 'pg';
import { initSchemaWith } from './schema.js';
import path from 'path';
import fs from 'fs';
import { PGlite, types as pgliteTypes } from '@electric-sql/pglite';
const { Pool } = pg;

// ---------------------------------------------------------------------------
// Database backend
//  - If DATABASE_URL is set  -> use a normal PostgreSQL server (old Replit mode)
//  - Otherwise               -> use an embedded local PostgreSQL (PGlite),
//                               stored in ./data/db (or DATA_DIR). No install needed.
// ---------------------------------------------------------------------------

export type QueryResult = { rows: any[]; rowCount: number };
export type DbClient = { query: (sql: string, params?: any[]) => Promise<QueryResult> };

interface Backend {
  query(sql: string, params?: any[]): Promise<QueryResult>;
  transaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
  kind: 'postgres' | 'local';
}

export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));

function makePgBackend(): Backend {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  });
  return {
    kind: 'postgres',
    async query(sql, params = []) {
      const r = await pool.query(sql, params);
      return { rows: r.rows, rowCount: r.rowCount || 0 };
    },
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn({
          query: async (sql, params = []) => {
            const r = await client.query(sql, params);
            return { rows: r.rows, rowCount: r.rowCount || 0 };
          },
        });
        await client.query('COMMIT');
        return result;
      } catch (e) {
        await client.query('ROLLBACK');
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

function makeLocalBackend(): Backend {
  const dbDir = path.join(DATA_DIR, 'db');
  fs.mkdirSync(dbDir, { recursive: true });
  // Match node-postgres behaviour: BIGINT and NUMERIC come back as strings
  const db = new PGlite(dbDir, {
    parsers: {
      [pgliteTypes.INT8]: (v: string) => v,
      [pgliteTypes.NUMERIC]: (v: string) => v,
    },
  });
  const wrap = (r: any): QueryResult => ({ rows: r.rows || [], rowCount: r.affectedRows ?? (r.rows ? r.rows.length : 0) });
  return {
    kind: 'local',
    async query(sql, params = []) {
      // Statements without parameters may contain several commands (schema setup)
      if (!params.length && /;\s*\S/.test(sql.trim().replace(/;\s*$/, ''))) {
        const results = await db.exec(sql);
        const last = results[results.length - 1];
        return last ? wrap(last) : { rows: [], rowCount: 0 };
      }
      return wrap(await db.query(sql, params));
    },
    async transaction(fn) {
      return db.transaction(async (tx) => fn({ query: async (sql, params = []) => wrap(await tx.query(sql, params)) }));
    },
    close: () => db.close(),
  };
}

const backend: Backend = process.env.DATABASE_URL ? makePgBackend() : makeLocalBackend();
export const dbKind = backend.kind;

function toPostgres(sql: string): string {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

export async function getAll(sql: string, params: any[] = []): Promise<any[]> {
  return (await backend.query(toPostgres(sql), params)).rows;
}

export async function getOne(sql: string, params: any[] = []): Promise<any> {
  return (await backend.query(toPostgres(sql), params)).rows[0] || null;
}

export async function run(sql: string, params: any[] = []): Promise<{ id: number; changes: number }> {
  let finalSql = toPostgres(sql);
  if (finalSql.trim().toUpperCase().startsWith('INSERT') && !finalSql.toUpperCase().includes('RETURNING')) {
    finalSql += ' RETURNING id';
  }
  const result = await backend.query(finalSql, params);
  return { id: result.rows[0]?.id || 0, changes: result.rowCount || 0 };
}

export async function rawQuery(sql: string, params: any[] = []): Promise<QueryResult> {
  return backend.query(sql, params);
}

export async function withTransaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
  return backend.transaction(fn);
}

export async function closeDb(): Promise<void> {
  await backend.close();
}

const pool = { query: (sql: string, params: any[] = []) => backend.query(sql, params) };

export async function initSchema(): Promise<void> {
  await initSchemaWith(pool);
}

export default pool;
