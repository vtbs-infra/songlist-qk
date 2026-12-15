import { database } from './client';
import { publication } from '../catalog';

type Entry = { idx: number; tag: string; checksum: string };
type Step = Entry & { statements: string[] };

// Vite generates this literal once per build. D1 is still verified on every migration.
declare const __SONGLIST_MIGRATIONS__: Step[];
const steps = __SONGLIST_MIGRATIONS__;
export const schemaVersion = steps.length;

async function applied(db: D1Database) {
  const { results } = await db
    .prepare('SELECT idx, tag, checksum FROM app_migrations ORDER BY idx')
    .all<Entry>();
  for (const [i, record] of results.entries()) {
    const expected = steps[i];
    if (
      !expected ||
      record.idx !== i ||
      record.tag !== expected.tag ||
      record.checksum !== expected.checksum
    ) {
      throw new Error('Unknown or modified migration. Stop before writing.');
    }
  }
  return results.length;
}

export async function schemaCurrent() {
  return (await applied(database())) === steps.length;
}

// v1.0.0 published by title. Keep old URLs immutable and commit the new order with the DDL.
async function republishInEntryOrder(db: D1Database) {
  const revision = await db
    .prepare("SELECT revision FROM snapshots WHERE key='public' AND parts>0")
    .first<number>('revision');
  if (revision === null) return [];
  return [
    // An in-flight v1.0.0 write may have moved the head since the read. Abort rather than reuse its URL.
    db
      .prepare(
        `INSERT INTO snapshots(key,body) SELECT 'public',NULL
        WHERE NOT EXISTS(SELECT 1 FROM snapshots WHERE key='public' AND revision=?)`
      )
      .bind(revision),
    ...publication(db, revision + 1)
  ];
}

export async function migrate() {
  const db = database();
  const exists = await db
    .prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='app_migrations'")
    .first();
  if (!exists) {
    await db
      .prepare(
        'CREATE TABLE IF NOT EXISTS app_migrations (idx INTEGER PRIMARY KEY, tag TEXT NOT NULL UNIQUE, checksum TEXT NOT NULL)'
      )
      .run();
  }
  let completed = await applied(db);
  while (completed < steps.length) {
    const step = steps[completed];
    // A unique ledger row claims the step in the same transaction as its DDL.
    try {
      await db.batch([
        db
          .prepare('INSERT INTO app_migrations(idx, tag, checksum) VALUES (?, ?, ?)')
          .bind(step.idx, step.tag, step.checksum),
        ...step.statements.map((statement) => db.prepare(statement)),
        ...(step.tag === '0001_drop_songs_title' ? await republishInEntryOrder(db) : [])
      ]);
      completed++;
    } catch (error) {
      // Another instance may already have committed exactly this step.
      const current = await applied(db);
      if (current <= completed) throw error;
      completed = current;
    }
  }
  return completed;
}
