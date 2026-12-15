export function songsForImport(start, count) {
  return Array.from({ length: count }, (_, i) => {
    const n = start + i;
    return {
      title: '海边的晚风 ' + String(n).padStart(4, '0'),
      artist: '歌手' + (n % 301),
      version: n % 3 ? '' : 'Live',
      language: ['zh', 'yue', 'en', 'ja', 'ko', 'other'][n % 6],
      status: n % 10 === 1 ? 'learning' : n % 10 === 2 ? 'paused' : 'ready',
      isPublic: true,
      notes: '仅供后台，' + n,
      tags: n % 2 ? 'Rock、抒情' : 'ROCK,演唱会'
    };
  });
}
