import { createHash } from 'node:crypto';
import { avatarLimit, cleanSettings, type Settings } from '#lib/domain/settings';
import { database } from './db/client';
import { refreshState } from './site';

export async function readSettings() {
  const row = await database()
    .prepare(
      `SELECT name,title,description,announcement,link,link_text AS linkText,
    theme,mode,corners,font,template,avatar,wishes,settings_version AS settingsVersion FROM site_settings WHERE id=1`
    )
    .first<Omit<Settings, 'wishes'> & { wishes: number }>();
  return row && { ...row, wishes: !!row.wishes };
}

export async function saveSettings(input: Settings, file: FormDataEntryValue | null) {
  const settings = cleanSettings(input);
  const db = database();
  const statements: D1PreparedStatement[] = [];
  if (file !== null) {
    if (typeof file === 'string' || file.size > avatarLimit || file.size < 16)
      throw new Error('头像应小于或等于 64 KiB');
    const bytes = Buffer.from(await file.arrayBuffer());
    const webp =
      bytes.toString('ascii', 0, 4) === 'RIFF' &&
      bytes.toString('ascii', 8, 12) === 'WEBP' &&
      bytes.readUInt32LE(4) + 8 === bytes.length;
    const jpeg = bytes.readUInt16BE(0) === 0xffd8 && bytes.readUInt16BE(bytes.length - 2) === 0xffd9;
    if (!((webp && file.type === 'image/webp') || (jpeg && file.type === 'image/jpeg')))
      throw new Error('请上传有效的 WebP 或 JPEG 头像');
    settings.avatar = createHash('sha256').update(bytes).digest('hex');
    statements.push(
      db
        .prepare('INSERT OR IGNORE INTO media(name,bytes,mime,created_at) VALUES(?,?,?,unixepoch())')
        .bind(settings.avatar, bytes, file.type)
    );
  }
  const s = settings;
  // Protect both the avatar reference and the text against overwrites by a stale browser tab.
  statements.push(
    // Keep the previous URL available to pages opened just before the replacement.
    db
      .prepare(
        'UPDATE media SET created_at=unixepoch() WHERE name=(SELECT avatar FROM site_settings WHERE id=1) AND name IS NOT ?'
      )
      .bind(s.avatar),
    db
      .prepare(
        `UPDATE site_settings SET settings_version=CASE WHEN settings_version=? AND
     (? OR ? IS NULL OR avatar=?) THEN settings_version+1 END,
     name=?,title=?,description=?,announcement=?,link=?,link_text=?,theme=?,mode=?,corners=?,font=?,template=?,wishes=?,avatar=? WHERE id=1`
      )
      .bind(
        s.settingsVersion,
        Number(file !== null),
        s.avatar,
        s.avatar,
        s.name,
        s.title,
        s.description,
        s.announcement,
        s.link,
        s.linkText,
        s.theme,
        s.mode,
        s.corners,
        s.font,
        s.template,
        Number(s.wishes),
        s.avatar
      ),
    db.prepare(refreshState),
    db.prepare(
      'DELETE FROM media WHERE length(name)=64 AND name IS NOT (SELECT avatar FROM site_settings WHERE id=1) AND created_at<unixepoch()-3600'
    )
  );
  await db.batch(statements);
  return { ...s, settingsVersion: s.settingsVersion + 1 };
}
