import { languages, languageNames, statuses } from './options';
import {
  normalize,
  strictKey,
  looseKey,
  statusNames,
  languageName,
  validateDraft,
  type Language,
  type RecordSong,
  type Draft
} from './catalog';

export const columns = ['歌名', '原唱', '版本', '语种', '状态', '公开性', '标签', '备注'];
const aliases = [
  ['歌曲名', '曲目', 'title'],
  ['歌手', 'artist'],
  ['version'],
  ['语言', 'language'],
  ['演唱状态', 'status'],
  ['公开', '是否公开', '可见性', 'ispublic', 'is_public'],
  ['tags'],
  ['notes']
];
const languageAliases = [
  ['华语', '中文', '普通话', '国语歌', 'mandarin', 'chinese'],
  ['粤', '广东话', 'cantonese'],
  ['日文', '日', 'jp', 'japanese'],
  ['英文', '英', 'english'],
  ['韩文', '韩', 'kr', 'korean'],
  ['其它']
];
export function inferLanguage(value: string): Language {
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(value)) return 'ja';
  if (/\p{Script=Hangul}/u.test(value)) return 'ko';
  if (/\p{Script=Han}/u.test(value)) return 'zh';
  const letters = value.replace(/[^\p{L}]/gu, '');
  return letters && /^\p{Script=Latin}+$/u.test(letters) ? 'en' : 'other';
}

function splitRows(text: string, separator: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    field = '',
    quoted = false,
    closed = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === undefined) throw new Error('有未闭合的引号，请检查第 ' + (rows.length + 1) + ' 行');
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === separator || c === '\n' || c === '\r' || c === undefined) {
      row.push(field);
      field = '';
      closed = false;
      if (c !== separator) {
        if (row.some((s) => s.trim())) rows.push(row);
        row = [];
        if (c === '\r' && text[i + 1] === '\n') i++;
      }
    } else if (closed) {
      if (c.trim()) throw new Error('引号后有多余内容，请检查第 ' + (rows.length + 1) + ' 行');
    } else if (c === '"' && !field) quoted = true;
    else field += c;
  }
  return rows;
}

// Quote all cells. Escape formula prefixes and literal leading apostrophes reversibly.
const risky = /^['=+@\-\t\r\n＝＋－＠]/u;
function cell(text: string) {
  const safe = risky.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function toCsv(songs: RecordSong[]) {
  const lines = [
    columns,
    ...songs.map((s) => [
      s.title,
      s.artist,
      s.version,
      languageName(s.language),
      statusNames[s.status],
      s.isPublic ? '公开' : '隐藏',
      s.tags.join('、'),
      s.notes
    ])
  ];
  return '\uFEFF' + lines.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

export type PreviewRow = {
  line: number;
  song: Draft;
  error: string;
  warning: string;
  inferred: boolean;
  include: boolean;
};
export function preview(source: string, known: RecordSong[], csv = false): PreviewRow[] {
  const text = source.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0];
  const delimiter =
    !csv && first.includes('\t')
      ? '\t'
      : csv || /^(?:")?(?:歌名|曲目|歌曲名|title)"?,/i.test(first)
        ? ','
        : '';
  const rows = delimiter
    ? splitRows(text, delimiter)
    : text
        .split(/\r\n?|\n/)
        .filter((s) => s.trim())
        .map((line) => line.split(/\s+-\s+/u));
  if (!rows.length) throw new Error('请先输入歌单');
  const indexes = rows[0].map((c) =>
    columns.findIndex((key, i) => key === c.trim() || aliases[i].includes(normalize(c)))
  );
  const header = indexes.includes(0) && (indexes.length > 1 || csv);
  if (header && (indexes.includes(-1) || new Set(indexes).size !== indexes.length))
    throw new Error('表头有未知列或重复列，请对照模板检查');
  const own = header && columns.every((name, i) => name === rows[0][i]);
  if (header) rows.shift();
  if (!rows.length || rows.length > 10000) throw new Error('每次支持 1 至 10000 首歌曲');
  const strict = new Set(known.map(strictKey));
  const loose = new Set(known.map((s) => looseKey(s.title)));
  const seen = new Set<string>();
  return rows.map((row, i) => {
    const fields: string[] = [];
    row.forEach((v, n) => {
      const raw = own && v.startsWith("'") && risky.test(v.slice(1)) ? v.slice(1) : v;
      fields[header ? indexes[n] : n] = raw.trim();
    });
    const [
      title = '',
      artist = '',
      version = '',
      lang = '',
      state = '',
      visibility = '',
      tags = '',
      notes = ''
    ] = fields;
    const language = lang
      ? languages.find(
          (v, j) =>
            v === normalize(lang) ||
            languageNames[j] === lang ||
            languageAliases[j].includes(normalize(lang))
        )
      : inferLanguage(title + artist);
    const status = state
      ? statuses.find((v) => v === normalize(state) || statusNames[v] === state)
      : 'ready';
    const visible = ['公开', '是', '1', 'true'].includes(normalize(visibility));
    const song: Draft = {
      title,
      artist,
      version,
      language: language ?? 'other',
      status: status ?? 'ready',
      isPublic: !visibility || visible,
      tags,
      notes
    };
    let error = '',
      warning = '';
    try {
      if (row.length > (header ? indexes.length : columns.length) || (!delimiter && row.length > 2))
        throw new Error('列数不符，请检查分隔符');
      if (header && row.length < indexes.length) throw new Error('缺少列，请保留空单元格');
      if (!language) throw new Error('未知语种「' + lang + '」');
      if (!status) throw new Error('未知状态「' + state + '」');
      if (
        visibility &&
        !visible &&
        !['隐藏', '不公开', '否', '0', 'false'].includes(normalize(visibility))
      )
        throw new Error('未知公开性');
      validateDraft(song);
      const key = strictKey(song),
        similar = looseKey(title);
      if (strict.has(key)) throw new Error('曲库中已有');
      if (seen.has(key)) throw new Error('文件内重复');
      if (similar && loose.has(similar)) warning = '相似歌名，请核对';
      loose.add(similar);
      seen.add(key);
    } catch (e) {
      error = (e as Error).message;
    }
    return {
      line: i + (header ? 2 : 1),
      song,
      error,
      warning,
      inferred: !lang,
      include: !error && !warning
    };
  });
}
