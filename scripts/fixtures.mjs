// Synthetic songs for the import API.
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

// Synthetic data for isolated D1 fixtures. The normal mutation path encodes and publishes the rows.
export function catalogFixture(repeat) {
  const title = '海边的夜空与慢慢消失的星光'.repeat(repeat);
  return [
    `WITH RECURSIVE seq(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM seq WHERE n<5020),
     rows AS (SELECT printf('00000000-0000-4000-8000-%012d',n) id,
       (CASE WHEN n>5000 THEN '隐藏曲目' ELSE '${title}' END)||printf('%04d',n) title,
       '歌手'||(n%301) artist, CASE WHEN n%3=0 THEN 'Live' ELSE '' END version,
       json_extract('["zh","yue","ja","en","ko","other"]','$['||(n%6)||']') language,
       CASE n%10 WHEN 1 THEN 'learning' WHEN 2 THEN 'paused' ELSE 'ready' END status,n FROM seq)
     INSERT INTO songs(id,title,artist,version,language,status,is_public,notes,dedupe_key,loose_key,search_key,created_at,updated_at)
     SELECT id,title,artist,version,language,status,n<=5000,'后台私密备注',
       json_array(title,artist,lower(version)),title,title||char(10)||artist||char(10)||lower(version),unixepoch(),unixepoch() FROM rows`,
    "INSERT OR IGNORE INTO tags VALUES ('抒情','抒情'),('live house','Live House'),('翻唱','翻唱')",
    "INSERT INTO song_tags SELECT id,'翻唱' FROM songs UNION ALL SELECT id,CASE WHEN rowid%2 THEN '抒情' ELSE 'live house' END FROM songs"
  ];
}
