import journal from '../../../../migrations/meta/_journal.json';
import { database } from './client';

const files = import.meta.glob<string>('/migrations/*.sql', {
  eager: true,
  query: '?raw',
  import: 'default'
});
type Entry = { idx: number; tag: string; checksum: string };
type Step = Entry & { statements: string[] };

async function readPlan(): Promise<Step[]> {
  if (Object.keys(files).length !== journal.entries.length)
    throw new Error('Migration file count mismatch');
  return Promise.all(
    journal.entries.map(async ({ idx, tag }, position) => {
      const source = files['/migrations/' + tag + '.sql']?.replaceAll('\r\n', '\n');
      if (!source?.trim() || position !== idx) throw new Error('Invalid migration journal');
      const checksum = Buffer.from(
        await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source))
      ).toString('hex');
      // Drizzle marks SQL statement boundaries. Do not split on semicolons in SQL literals.
      const statements = source
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!statements.length) throw new Error('Empty migration');
      return { idx, tag, checksum, statements };
    })
  );
}

async function applied(db: D1Database, steps: Step[]) {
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

export async function migrate() {
  const db = database();
  const steps = await readPlan();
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
  let completed = await applied(db, steps);
  while (completed < steps.length) {
    const step = steps[completed];
    // A unique ledger row claims the step in the same transaction as its DDL.
    try {
      await db.batch([
        db
          .prepare('INSERT INTO app_migrations(idx, tag, checksum) VALUES (?, ?, ?)')
          .bind(step.idx, step.tag, step.checksum),
        ...step.statements.map((statement) => db.prepare(statement))
      ]);
      completed++;
    } catch (error) {
      // Another instance may already have committed exactly this step.
      const current = await applied(db, steps);
      if (current <= completed) throw error;
      completed = current;
    }
  }
  return completed;
}
