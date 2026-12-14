import { sqliteTable, text, blob, integer } from 'drizzle-orm/sqlite-core';

export const snapshots = sqliteTable('snapshots', {
  key: text('key').primaryKey(),
  body: text('body').notNull(),
  revision: integer('revision').notNull().default(0),
  parts: integer('parts').notNull().default(1)
});

export const media = sqliteTable('media', {
  name: text('name').primaryKey(),
  bytes: blob('bytes', { mode: 'buffer' }).notNull()
});
