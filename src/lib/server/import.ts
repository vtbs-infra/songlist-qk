import { database } from './db/client';
import { InvalidSong, publication, tagsSql } from './catalog';
import { validateDraft, strictKey, looseKey, searchKey, type Draft } from '#lib/domain/catalog';

type Upload = { job: string; revision: number } & (
  { part: number; songs: Draft[] } | { parts: number; count: number }
);
const staged = 'import_batches b, json_each(b.body) r';
const active = 'b.job=? AND b.part>=0';
const conflict = '曲库已变化或批次不完整，请重新预览';

function encode(song: Draft) {
  const tags = validateDraft(song);
  return [
    song.title.trim(),
    song.artist.trim(),
    song.version.trim(),
    song.language,
    song.status,
    Number(song.isPublic),
    song.notes.trim(),
    strictKey(song),
    looseKey(song.title),
    searchKey(song),
    tags
  ];
}

export async function upload(data: Upload) {
  if (
    !data ||
    typeof data.job !== 'string' ||
    !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(data.job) ||
    !Number.isSafeInteger(data.revision) ||
    data.revision < 0
  )
    throw new InvalidSong('无效的导入任务');
  const { job, revision } = data;
  const db = database();
  if ('part' in data) {
    const { part, songs } = data;
    if (
      !Number.isInteger(part) ||
      part < 0 ||
      part >= 10000 ||
      !Array.isArray(songs) ||
      !songs.length ||
      songs.length > 250
    )
      throw new InvalidSong('每批请提交 1 至 250 首曲目');
    let body: string;
    try {
      body = JSON.stringify(songs.map(encode));
    } catch (e) {
      throw new InvalidSong((e as Error).message);
    }
    if (Buffer.byteLength(body) > 1500000) throw new InvalidSong('批次内容过长，请减少每批曲目');
    await db.batch([
      ...(part === 0
        ? [db.prepare('DELETE FROM import_batches WHERE created_at<unixepoch()-86400')]
        : []),
      db
        .prepare(
          `INSERT INTO import_batches(job,part,revision,body,created_at)
       VALUES(?,?,?,CASE WHEN EXISTS(SELECT 1 FROM snapshots WHERE key='public' AND revision=?) THEN ? END,unixepoch())
       ON CONFLICT(job,part) DO UPDATE SET body=CASE WHEN body=excluded.body AND revision=excluded.revision THEN body END`
        )
        .bind(job, part, revision, revision, body)
    ]);
    return { part };
  }
  const { parts, count } = data;
  if (
    !Number.isInteger(parts) ||
    !Number.isInteger(count) ||
    parts < 1 ||
    parts > count ||
    count > 10000
  )
    throw new InvalidSong('请一次导入 1 至 10000 首曲目');
  const receipt = () =>
    db
      .prepare('SELECT body FROM import_batches WHERE job=? AND part=-1 AND revision=?')
      .bind(job, revision)
      .first<string>('body');
  const next = revision + 1;
  const result = { revision: next, count, parts };
  try {
    // The receipt, live rows, tag relations and new snapshot commit together. A stale
    // preview, a missing batch or a duplicate rolls back the entire publication.
    await db.batch([
      db
        .prepare(
          `INSERT INTO import_batches(job,part,revision,body,created_at)
       SELECT ?,-1,?,CASE WHEN count(*)=? AND max(part)=?-1 AND min(revision)=? AND max(revision)=?
       AND sum(json_array_length(body))=? AND (SELECT revision FROM snapshots WHERE key='public')=?
       THEN ? END,unixepoch() FROM import_batches b WHERE ${active}`
        )
        .bind(
          job,
          revision,
          parts,
          parts,
          revision,
          revision,
          count,
          revision,
          JSON.stringify(result),
          job
        ),
      db
        .prepare(
          `INSERT INTO songs(id,title,artist,version,language,status,is_public,notes,dedupe_key,loose_key,search_key,created_at,updated_at)
       SELECT substr(b.job,1,28)||printf('%04x%04x',b.part,r.key),
       r.value->>0,r.value->>1,r.value->>2,r.value->>3,r.value->>4,r.value->>5,r.value->>6,r.value->>7,r.value->>8,r.value->>9,
       unixepoch(),unixepoch() FROM ${staged} WHERE ${active}`
        )
        .bind(job),
      db
        .prepare(
          `INSERT OR IGNORE INTO tags(key,name)
       SELECT t.value->>'key',t.value->>'name' FROM ${staged},json_each(r.value,'$[10]') t
       WHERE ${active} ORDER BY b.part,r.key,t.key`
        )
        .bind(job),
      db
        .prepare(
          `INSERT INTO song_tags(song_id,tag_key)
       SELECT substr(b.job,1,28)||printf('%04x%04x',b.part,r.key),t.value->>'key'
       FROM ${staged},json_each(r.value,'$[10]') t WHERE ${active}`
        )
        .bind(job),
      db
        .prepare(
          `UPDATE songs AS s SET public_json=json_array(title,artist,version,language,status,json(${tagsSql}))
       WHERE id IN (SELECT substr(b.job,1,28)||printf('%04x%04x',b.part,r.key) FROM ${staged} WHERE ${active})`
        )
        .bind(job),
      ...publication(db, next),
      db.prepare('DELETE FROM import_batches WHERE job=? AND part>=0').bind(job)
    ]);
  } catch (error) {
    if ((await receipt()) === JSON.stringify(result)) return result;
    throw error;
  }
  return result;
}

export function importError(error: unknown) {
  if (error instanceof InvalidSong) return error;
  const reason = String(error);
  if (reason.includes('import_batches.') || reason.includes('songs.id'))
    return new InvalidSong(conflict, 409);
  if (reason.includes('songs.dedupe_key')) return new InvalidSong('存在重复曲目，请重新预览', 409);
  return new InvalidSong('暂时无法导入，请重试当前批次', 503);
}
