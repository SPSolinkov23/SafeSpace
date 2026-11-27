/** Minimal SQL migration runner: applies db/migrations/*.sql in order, once. */
import fs from 'node:fs';
import path from 'node:path';
import { pool } from './db';

const DIR = path.resolve(import.meta.dirname, '../db/migrations');

export async function migrate(log = console.log): Promise<string[]> {
  const client = await pool.connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
    await client.query(`SELECT pg_advisory_lock(727274)`);
    const done = new Set((await client.query<{ name: string }>(`SELECT name FROM schema_migrations`)).rows.map((r) => r.name));
    const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
    const applied: string[] = [];
    for (const file of files) {
      if (done.has(file)) continue;
      const sql = fs.readFileSync(path.join(DIR, file), 'utf8');
      log(`[migrate] applying ${file}`);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(`INSERT INTO schema_migrations (name) VALUES ($1)`, [file]);
        await client.query('COMMIT');
        applied.push(file);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
    if (applied.length === 0) log('[migrate] database is up to date');
    return applied;
  } finally {
    await client.query(`SELECT pg_advisory_unlock(727274)`).catch(() => {});
    client.release();
  }
}
