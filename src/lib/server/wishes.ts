import { database } from './db/client';
import { InvalidSong, publish } from './catalog';
import { looseKey, strictKey, pageSize, type Language } from '#lib/domain/catalog';
import { inferLanguage } from '#lib/domain/transfer';
import { wishStatuses, type WishFilter, type Wish, type Match } from '#lib/domain/wishes';

export async function inbox(params: URLSearchParams) {
  const filter = (params.get('status') || 'pending') as WishFilter;
  const page = Number(params.get('page') || 1);
  if (!Object.hasOwn(wishStatuses, filter) || !Number.isSafeInteger(page) || page < 1 || page > 100000)
    throw new InvalidSong('请检查筛选条件和页码');
  const db = database();
  const where = filter === 'all' ? '' : 'WHERE r.status=?';
  const [summary, items] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT status,count(*) AS n FROM requests GROUP BY status'),
    db
      .prepare(
        `SELECT r.id,r.song_title AS title,coalesce(r.artist,'') artist,r.language,
     coalesce(r.requester_name,'') nickname,coalesce(r.message,'') message,r.created_at AS createdAt,
     r.status,s.title AS songTitle,s.artist AS songArtist,s.version AS songVersion
     FROM requests r LEFT JOIN songs s ON s.id=r.song_id ${where}
     ORDER BY r.created_at DESC,r.rowid DESC LIMIT ? OFFSET ?`
      )
      .bind(...(filter === 'all' ? [] : [filter]), pageSize, (page - 1) * pageSize)
  ]);
  const counts = { pending: 0, accepted: 0, refused: 0, all: 0 };
  for (const row of summary.results) {
    counts[row.status as Wish['status']] = Number(row.n);
    counts.all += Number(row.n);
  }
  return { counts, rows: items.results };
}

type Review = {
  id: string;
  action: 'delete' | 'refuse' | 'accept' | 'link';
  songId?: string;
  confirmed?: boolean;
};
const changed = () => new InvalidSong('愿望或曲库已变更，请刷新后重试', 409);
export async function review(data: Review) {
  if (!data || typeof data.id !== 'string' || !data.id || data.id.length > 64)
    throw new InvalidSong('无效的愿望');
  const db = database();
  const { id, action } = data;
  if (action === 'delete' || action === 'refuse') {
    const removed = await db
      .prepare(
        action === 'delete'
          ? 'DELETE FROM requests WHERE id=? RETURNING id'
          : "UPDATE requests SET status='refused' WHERE id=? AND status='pending' RETURNING id"
      )
      .bind(id)
      .first();
    if (!removed) throw changed();
    return { result: action };
  }
  if (action !== 'accept' && action !== 'link') throw new InvalidSong('未知的操作');
  const wish = await db
    .prepare(
      `SELECT song_title AS title,coalesce(artist,'') AS artist,language,
 (SELECT revision FROM snapshots WHERE key='public') AS revision FROM requests WHERE id=? AND status='pending'`
    )
    .bind(id)
    .first<{ title: string; artist: string; language: Language | null; revision: number }>();
  if (!wish) throw changed();
  const { title, artist, revision } = wish;
  const key = strictKey({ title, artist, version: '' });
  const link = async (songId: string) => {
    const updated = await db
      .prepare(
        `UPDATE requests SET status='accepted',song_id=?
    WHERE id=? AND status='pending' AND EXISTS(SELECT 1 FROM songs WHERE id=?)
    AND (SELECT revision FROM snapshots WHERE key='public')=? RETURNING id`
      )
      .bind(songId, id, songId, revision)
      .first();
    if (!updated) throw changed();
    return { result: 'linked' };
  };
  if (action === 'link') {
    if (typeof data.songId !== 'string' || !data.songId) throw new InvalidSong('请选择要关联的曲目');
    return link(data.songId);
  }
  const exact = await db
    .prepare('SELECT id FROM songs WHERE dedupe_key=?')
    .bind(key)
    .first<string>('id');
  if (exact) return link(exact);
  if (data.confirmed !== true) {
    const similar = await db
      .prepare(
        `SELECT id,title,artist,version,is_public AS isPublic FROM songs
    WHERE loose_key=? ORDER BY title,id LIMIT 30`
      )
      .bind(looseKey(title))
      .all<Omit<Match, 'isPublic'> & { isPublic: number }>();
    if (similar.results.length)
      return {
        result: 'choose',
        matches: similar.results.map((r) => ({ ...r, isPublic: !!r.isPublic }))
      };
  }
  await publish(
    {
      action: 'save',
      revision,
      confirmed: true,
      song: {
        title,
        artist,
        version: '',
        language: wish.language ?? inferLanguage(title + artist),
        status: 'learning',
        isPublic: true,
        tags: '',
        notes: ''
      }
    },
    id
  );
  return { result: 'created' };
}
