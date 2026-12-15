import { sqliteTable, text, blob, integer, index, primaryKey, check } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { languages, statuses, themes, corners, modes, titles } from '../../domain/options';

export const snapshots = sqliteTable('snapshots', {
  key: text('key').primaryKey(),
  body: text('body').notNull(),
  revision: integer('revision').notNull().default(0),
  parts: integer('parts').notNull().default(0),
  format: integer('format').notNull().default(2),
  updatedAt: integer('updated_at').notNull().default(0)
});

export const media = sqliteTable('media', {
  name: text('name').primaryKey(),
  bytes: blob('bytes', { mode: 'buffer' }).notNull(),
  mime: text('mime', { enum: ['image/webp', 'image/jpeg'] })
    .notNull()
    .default('image/webp'),
  createdAt: integer('created_at').notNull().default(0)
});

// Times are UTC epoch seconds. One row per immutable chunk, one head per catalog.
export const snapshotParts = sqliteTable(
  'snapshot_parts',
  {
    key: text('key').notNull(),
    revision: integer('revision').notNull(),
    part: integer('part').notNull(),
    body: text('body').notNull(),
    createdAt: integer('created_at').notNull()
  },
  (t) => [primaryKey({ columns: [t.key, t.revision, t.part] })]
);

export const songs = sqliteTable(
  'songs',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    artist: text('artist').notNull(),
    version: text('version').notNull().default(''),
    language: text('language', { enum: languages }).notNull(),
    status: text('status', { enum: statuses }).notNull().default('ready'),
    isPublic: integer('is_public', { mode: 'boolean' }).notNull().default(true),
    notes: text('notes').notNull().default(''),
    dedupeKey: text('dedupe_key').notNull().unique(),
    looseKey: text('loose_key').notNull().default(''),
    searchKey: text('search_key').notNull().default(''),
    publicJson: text('public_json').notNull().default(''),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull()
  },
  (t) => [
    index('songs_title').on(t.title, t.id),
    index('songs_loose').on(t.looseKey),
    check(
      'valid_song',
      sql`language IN ('zh','yue','ja','en','ko','other') AND status IN ('ready','learning','paused') AND is_public IN (0,1)`
    )
  ]
);

export const tags = sqliteTable('tags', {
  key: text('key').primaryKey(),
  name: text('name').notNull()
});

export const songTags = sqliteTable(
  'song_tags',
  {
    songId: text('song_id')
      .notNull()
      .references(() => songs.id, { onDelete: 'cascade' }),
    tagKey: text('tag_key')
      .notNull()
      .references(() => tags.key, { onDelete: 'cascade' })
  },
  (t) => [primaryKey({ columns: [t.songId, t.tagKey] }), index('songs_by_tag').on(t.tagKey, t.songId)]
);

export const requests = sqliteTable(
  'requests',
  {
    id: text('id').primaryKey(),
    title: text('song_title').notNull(),
    artist: text('artist'),
    language: text('language', { enum: languages }),
    message: text('message'),
    requester: text('requester_name'),
    status: text('status', { enum: ['pending', 'accepted', 'refused'] })
      .notNull()
      .default('pending'),
    songId: text('song_id').references(() => songs.id, { onDelete: 'set null' }),
    createdAt: integer('created_at').notNull()
  },
  (t) => [
    index('requests_inbox').on(t.status, t.createdAt),
    index('requests_created').on(t.createdAt),
    index('requests_song').on(t.songId),
    check(
      'valid_request',
      sql`status IN ('pending','accepted','refused') AND language IN ('zh','yue','ja','en','ko','other')`
    )
  ]
);

export const settings = sqliteTable(
  'site_settings',
  {
    id: integer('id').primaryKey(),
    name: text('name').notNull(),
    title: text('title').notNull().default('想听哪首？'),
    description: text('description').notNull().default(''),
    announcement: text('announcement').notNull().default(''),
    link: text('link').notNull().default(''),
    linkText: text('link_text').notNull().default('前往直播间'),
    avatar: text('avatar').references(() => media.name, { onDelete: 'set null' }),
    theme: text('theme', { enum: themes }).notNull().default('vermilion'),
    mode: text('mode', { enum: modes }).notNull().default('system'),
    corners: text('corners', { enum: corners }).notNull().default('balanced'),
    font: text('font', { enum: titles }).notNull().default('serif'),
    template: text('template').notNull().default('点歌 {歌名}'),
    settingsVersion: integer('settings_version').notNull().default(0),
    wishes: integer('wishes', { mode: 'boolean' }).notNull().default(false)
  },
  () => [check('singleton_site', sql`id = 1 AND length(trim(name)) > 0`)]
);

// Keep the credential lookup independent of changes to the rest of the schema.
export const admin = sqliteTable(
  'admin',
  {
    id: integer('id').primaryKey(),
    salt: text('salt').notNull().unique(),
    verifier: text('verifier').notNull(),
    createdAt: integer('created_at').notNull()
  },
  () => [check('singleton_admin', sql`id = 1`)]
);

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    owner: text('owner')
      .notNull()
      .references(() => admin.salt, { onDelete: 'cascade' }),
    createdAt: integer('created_at').notNull(),
    expiresAt: integer('expires_at').notNull()
  },
  (t) => [index('sessions_expiry').on(t.expiresAt)]
);

export const rateLimits = sqliteTable(
  'rate_limits',
  {
    key: text('key').primaryKey(),
    count: integer('count').notNull(),
    resetAt: integer('reset_at').notNull()
  },
  (t) => [index('limits_expiry').on(t.resetAt)]
);

// Each upload is staged separately. Part -1 is a receipt for retries after a lost response.
export const importBatches = sqliteTable(
  'import_batches',
  {
    job: text('job').notNull(),
    part: integer('part').notNull(),
    revision: integer('revision').notNull(),
    body: text('body').notNull(),
    createdAt: integer('created_at').notNull()
  },
  (t) => [primaryKey({ columns: [t.job, t.part] })]
);
