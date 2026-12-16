import { database } from './db/client';
import { refreshState } from './site';
import {
  looseKey,
  normalize,
  pageSize,
  searchKey,
  strictKey,
  validateDraft,
  type Draft,
  type Operation
} from '#lib/domain/catalog';
import { parseTags, statuses } from '#lib/domain/options';

export class InvalidSong extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
  }
}

export const tagsSql = `(SELECT json_group_array(t.name) FROM song_tags st JOIN tags t ON t.key=st.tag_key WHERE st.song_id=s.id)`;
export async function listSongs(params: URLSearchParams, limit = pageSize) {
  const db = database();
  const term = normalize((params.get('q') ?? '').slice(0, 256));
  const status = params.get('status');
  const visibility = params.get('visibility');
  const offset =
    (Math.max(1, Math.min(100000, Number.parseInt(params.get('page') ?? '', 10) || 1)) - 1) * limit;
  const clauses = ['1'];
  const args: string[] = [];
  if (term) {
    clauses.push(
      '(instr(s.search_key,?) OR EXISTS(SELECT 1 FROM song_tags WHERE song_id=s.id AND instr(tag_key,?)))'
    );
    args.push(term, term);
  }
  if (status) {
    clauses.push('s.status=?');
    args.push(status);
  }
  if (visibility) clauses.push(visibility === 'public' ? 's.is_public=1' : 's.is_public=0');
  const from = 'FROM songs s WHERE ' + clauses.join(' AND ');
  const all = params.get('ids') === '1';
  const [meta, rows] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT revision, (SELECT count(*) FROM songs) total, (SELECT count(*) ${from}) count
      FROM snapshots WHERE key='public'`
      )
      .bind(...args),
    db
      .prepare(
        all
          ? `SELECT id ${from}`
          : `SELECT id,title,artist,version,language,status,is_public,notes,${tagsSql} tags ${from}
       ORDER BY s.rowid LIMIT ${limit} OFFSET ${offset}`
      )
      .bind(...args)
  ]);
  if (!meta.results.length) throw new InvalidSong('请退出后重新登录，完成数据库升级', 409);
  return all
    ? { ...meta.results[0], ids: rows.results.map((r) => r.id) }
    : {
        ...meta.results[0],
        songs: rows.results.map(({ is_public, tags, ...r }) => ({
          ...r,
          isPublic: !!is_public,
          tags: JSON.parse(String(tags))
        }))
      };
}

const selected = 'SELECT value FROM json_each(?)';
const tagKeys = "SELECT json_extract(value,'$.key') FROM json_each(?)";
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/;
export type Mutation = { revision: number } & (
  | { action: 'save'; song: Draft; confirmed?: boolean }
  | { action: Operation; ids: string[]; value?: string }
);

async function edit(db: D1Database, input: Mutation) {
  const statements: D1PreparedStatement[] = [];
  let ids: string[];
  let tags: ReturnType<typeof parseTags> = [];
  if (input.action === 'save') {
    const song = input.song;
    if (!song || (song.id !== undefined && (typeof song.id !== 'string' || !uuid.test(song.id))))
      throw new InvalidSong('无效曲目');
    try {
      tags = validateDraft(song);
    } catch (e) {
      throw new InvalidSong((e as Error).message);
    }
    const id = song.id ?? crypto.randomUUID();
    ids = [id];
    const strict = strictKey(song);
    const loose = looseKey(song.title);
    if (!input.confirmed && loose) {
      const similar = await db
        .prepare(
          `SELECT title,artist,version,dedupe_key FROM songs WHERE loose_key=? AND id<>?
        ORDER BY dedupe_key=? DESC LIMIT 1`
        )
        .bind(loose, id, strict)
        .first();
      if (similar && similar.dedupe_key !== strict) {
        throw new InvalidSong(
          '已有相似曲目「' +
            [similar.title, similar.artist, similar.version].filter(Boolean).join(' · ') +
            '」，确认另存这个版本？',
          422
        );
      }
    }
    const values = [
      song.title.trim(),
      song.artist.trim(),
      song.version.trim(),
      song.language,
      song.status,
      Number(song.isPublic),
      song.notes.trim(),
      strict,
      loose,
      searchKey(song),
      id
    ];
    if (song.id) {
      statements.push(
        db
          .prepare(
            `UPDATE songs SET title=?,artist=?,version=?,language=?,status=?,is_public=?,
       notes=?,dedupe_key=?,loose_key=?,search_key=?,updated_at=unixepoch() WHERE id=?`
          )
          .bind(...values),
        db.prepare('DELETE FROM song_tags WHERE song_id=?').bind(id)
      );
    } else {
      statements.push(
        db
          .prepare(
            `INSERT INTO songs(title,artist,version,language,status,is_public,notes,dedupe_key,loose_key,search_key,id,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,unixepoch(),unixepoch())`
          )
          .bind(...values)
      );
    }
  } else {
    if (
      !Array.isArray(input.ids) ||
      !input.ids.length ||
      input.ids.length > 10000 ||
      input.ids.some((id) => typeof id !== 'string' || !uuid.test(id))
    )
      throw new InvalidSong('请选择 1 至 10000 首曲目');
    ids = [...new Set(input.ids)];
    const value = input.value;
    if (input.action === 'addTags' || input.action === 'removeTags') {
      if (typeof value !== 'string' || value.length > 1024 || value.includes('\0'))
        throw new InvalidSong('无效标签');
      try {
        tags = parseTags(value);
      } catch (e) {
        throw new InvalidSong((e as Error).message);
      }
      if (!tags.length) throw new InvalidSong('请填写标签');
    } else if (input.action === 'status') {
      if (!statuses.some((s) => s === value)) throw new InvalidSong('无效状态');
      statements.push(
        db
          .prepare(`UPDATE songs SET status=? WHERE id IN (${selected})`)
          .bind(value!, JSON.stringify(ids))
      );
    } else if (input.action === 'show' || input.action === 'hide') {
      statements.push(
        db
          .prepare(`UPDATE songs SET is_public=? WHERE id IN (${selected})`)
          .bind(Number(input.action === 'show'), JSON.stringify(ids))
      );
    } else if (input.action === 'delete') {
      statements.push(
        db.prepare(`DELETE FROM songs WHERE id IN (${selected})`).bind(JSON.stringify(ids))
      );
    } else throw new InvalidSong('无效操作');
  }
  const selection = JSON.stringify(ids);
  if (tags.length) {
    const encoded = JSON.stringify(tags);
    if (input.action === 'removeTags') {
      statements.push(
        db
          .prepare(`DELETE FROM song_tags WHERE song_id IN (${selected}) AND tag_key IN (${tagKeys})`)
          .bind(selection, encoded)
      );
    } else {
      statements.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO tags(key,name) SELECT json_extract(value,'$.key'),json_extract(value,'$.name') FROM json_each(?)`
          )
          .bind(encoded),
        db
          .prepare(
            `INSERT OR IGNORE INTO song_tags(song_id,tag_key) SELECT a.value,json_extract(b.value,'$.key') FROM json_each(?) a CROSS JOIN json_each(?) b`
          )
          .bind(selection, encoded)
      );
    }
  }
  // NULL violates the column constraint and rolls the entire batch back on tag overflow.
  if (input.action !== 'delete')
    statements.push(
      db
        .prepare(
          `UPDATE songs AS s SET updated_at=unixepoch(),
    public_json=CASE WHEN (SELECT count(*) FROM song_tags WHERE song_id=s.id)<=8 THEN
    json_array(title,artist,version,language,status,json(${tagsSql})) END
    WHERE id IN (${selected})`
        )
        .bind(selection)
    );

  return {
    statements,
    selection,
    firstId: ids[0],
    expected: input.action === 'save' && !input.song.id ? 0 : ids.length
  };
}

// Reserve room for the last record and D1's row metadata. Each part is a standalone JSON array.
// See docs/development.md for the measured snapshot sizes and CPU.
const partBytes = 320_000;
// Songs keep the order they were added in: rowid grows with every insert, and updates keep it.
const aggregate = `WITH ordered AS (
  SELECT public_json, rowid AS seq,
    (sum(length(CAST(public_json AS BLOB))+1) OVER (ORDER BY rowid)
      -length(CAST(public_json AS BLOB))-1) / ${partBytes} AS part
  FROM songs WHERE is_public=1
)
INSERT INTO snapshot_parts(key,revision,part,body,created_at)
 SELECT 'catalog',?,part,'['||group_concat(public_json,',' ORDER BY seq)||']',unixepoch()
 FROM ordered GROUP BY part`;

// A missing, stale or incomplete head fails a NOT NULL constraint before commit.
export async function publish(input: Mutation, wishId?: string) {
  if (!input || !Number.isSafeInteger(input.revision) || input.revision < 0)
    throw new InvalidSong('缺少曲库版本');
  const db = database();
  const { statements, selection, firstId, expected } = await edit(db, input);
  if (wishId) {
    // A concurrent refusal or deletion must roll back the new song and its snapshot.
    statements.push(
      db
        .prepare(
          `INSERT INTO snapshots(key,body) SELECT 'public',NULL
        WHERE NOT EXISTS(SELECT 1 FROM requests WHERE id=? AND status='pending')`
        )
        .bind(wishId),
      db.prepare("UPDATE requests SET song_id=?,status='accepted' WHERE id=?").bind(firstId, wishId)
    );
  }
  const next = input.revision + 1;
  await db.batch([
    db
      .prepare(
        `INSERT INTO snapshots(key,body) SELECT 'public',NULL
       WHERE NOT EXISTS(SELECT 1 FROM snapshots WHERE key='public' AND revision=?)
       OR (SELECT count(*) FROM songs WHERE id IN (${selected}))<>?`
      )
      .bind(input.revision, selection, expected),
    ...statements,
    ...publication(db, next)
  ]);
  return next;
}

export function publication(db: D1Database, next: number) {
  return [
    db.prepare(aggregate).bind(next),
    db
      .prepare(
        `UPDATE snapshots SET revision=?,format=2,parts=(
      SELECT CASE WHEN count(*)=coalesce(max(part)+1,0)
        AND coalesce(sum(json_array_length(body)),0)=(SELECT count(*) FROM songs WHERE is_public=1)
        THEN count(*) END FROM snapshot_parts WHERE key='catalog' AND revision=?),
      updated_at=unixepoch() WHERE key='public'`
      )
      .bind(next, next),
    db.prepare(refreshState),
    db
      .prepare(`UPDATE snapshot_parts SET created_at=unixepoch() WHERE key='catalog' AND revision=?`)
      .bind(next - 1),
    db
      .prepare(
        `DELETE FROM snapshot_parts WHERE key='catalog' AND revision<? AND created_at<unixepoch()-3600`
      )
      .bind(next)
  ];
}
