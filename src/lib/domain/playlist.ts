export const playlistBatch = 100;
export type Track = { title: string; artist: string; version: string };
export type Page = {
  name: string;
  total: number;
  tracks: Track[];
  // Only the browser needs the cursor. Never include it in a song draft.
  next?: { qq: number; offset: number; stamp: string } | { ids: number[] };
};
export type Query = { link: string } | NonNullable<Page['next']>;

// Keep completed batches in memory. A failed request never advances the cursor.
export class PlaylistReader {
  tracks: Track[] = [];
  name = '';
  total = 0;
  private next?: Query;
  constructor(link: string) {
    this.next = { link };
  }

  async read(request: (q: Query) => Promise<Page>, progress: (text: string) => void) {
    while (this.next) {
      const q: Query = this.next;
      const ids = 'ids' in q ? q.ids : null;
      const page: Page = await request(ids ? { ids: ids.slice(0, playlistBatch) } : q);
      if ('link' in q) {
        this.name = page.name;
        this.total = page.total;
      } else if ('qq' in q && page.total !== this.total) {
        throw new Error('歌单已变化，请重新读取');
      }
      this.tracks.push(...page.tracks);
      this.next = ids && ids.length > playlistBatch ? { ids: ids.slice(playlistBatch) } : page.next;
      progress(this.name + ' · 已读取 ' + this.tracks.length + ' / ' + this.total + ' 首');
    }
    if (!this.tracks.length) throw new Error('没有读到可导入的曲目，请检查公开状态或改用文本导入');
  }
}
