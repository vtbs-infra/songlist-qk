import type { Language } from './catalog';
import { languages } from './options';

export const wishStatuses = { pending: '待处理', accepted: '已接受', refused: '已拒绝', all: '全部' };
export type WishFilter = keyof typeof wishStatuses;
export type WishInput = {
  title: string;
  artist: string;
  language: Language | null;
  message: string;
  nickname: string;
};
export type Wish = WishInput & {
  id: string;
  status: Exclude<WishFilter, 'all'>;
  createdAt: number;
  songTitle: string | null;
  songArtist: string | null;
  songVersion: string | null;
};
export type Inbox = { counts: Record<WishFilter, number>; rows: Wish[] };
export type Match = { id: string; title: string; artist: string; version: string; isPublic: boolean };

export function cleanWish(value: unknown): WishInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('请检查愿望内容');
  const data = value as Record<string, unknown>;
  function field(key: string, label: string, max: number) {
    const text = data[key] ?? '';
    if (typeof text !== 'string' || text.includes('\0') || text.length > max)
      throw new Error(label + '格式有误或过长');
    return text.trim();
  }
  const title = field('title', '歌名', 256);
  if (!title) throw new Error('请填写歌名');
  const language = field('language', '语种', 12);
  if (language && !languages.includes(language as Language)) throw new Error('请选择有效的语种');
  return {
    title,
    artist: field('artist', '原唱', 256),
    language: (language || null) as Language | null,
    message: field('message', '留言', 300),
    nickname: field('nickname', '昵称', 40)
  };
}
