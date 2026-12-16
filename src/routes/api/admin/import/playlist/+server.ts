import { json } from '@sveltejs/kit';
import { PlaylistError, readJson, readPlaylist } from '#lib/server/playlist';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
  const input = await readJson(request, 8192).catch(() => null);
  if (!input) return json({ message: '请检查歌单链接或请求长度' }, { status: 400 });
  try {
    return json(await readPlaylist(input));
  } catch (e) {
    if (e instanceof PlaylistError) return json({ message: e.message }, { status: 400 });
    return json({ message: '音乐平台暂时无法读取，请重试或改用文本导入' }, { status: 502 });
  }
};
