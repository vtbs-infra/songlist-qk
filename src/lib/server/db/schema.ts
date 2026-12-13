import { sqliteTable, text, blob } from 'drizzle-orm/sqlite-core';

export const snapshots = sqliteTable('snapshots', {
  key: text('key').primaryKey(),
  body: text('body').notNull()
});

export const media = sqliteTable('media', {
  name: text('name').primaryKey(),
  bytes: blob('bytes', { mode: 'buffer' }).notNull()
});
