import { initializeState } from './site';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { database, missingTable } from './db/client';

const cookie = '__Host-songlist';
const ttl = 7 * 24 * 3600;
const now = () => Math.floor(Date.now() / 1000);
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const options = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: true };

type Account = { salt: string; verifier: string };
export async function account() {
  try {
    return await database().prepare('SELECT salt, verifier FROM admin WHERE id=1').first<Account>();
  } catch (err) {
    if (missingTable(err, 'admin')) return null;
    throw err;
  }
}

// One transaction claims the singleton. A competing submission cannot replace its name or credentials.
// After manual recovery the site row already exists, so preserve its contents.
export async function claim(name: string, salt: string, credential: string) {
  const db = database();
  const verifier = digest(salt, credential);
  try {
    await db.batch([
      db
        .prepare('INSERT INTO admin(id,salt,verifier,created_at) VALUES (1,?,?,?)')
        .bind(salt, verifier, now()),
      db
        .prepare('INSERT INTO site_settings(id,name) VALUES (1,?) ON CONFLICT(id) DO NOTHING')
        .bind(name),
      db.prepare(initializeState)
    ]);
    return true;
  } catch (err) {
    if (await account()) return false;
    throw err;
  }
}

// Client performs salted PBKDF2. D1 holds a separate verifier, not the credential accepted over HTTPS.
const digest = (salt: string, credential: string) =>
  hash('songlist/verifier/v1/' + salt + '/' + credential);
export function matches(account: Account, credential: string) {
  const expected = Buffer.from(account.verifier, 'hex');
  return (
    expected.length === 32 &&
    timingSafeEqual(expected, Buffer.from(digest(account.salt, credential), 'hex'))
  );
}

export async function allowLogin(ip: string) {
  const db = database();
  const time = now();
  const key = hash('login/' + ip);
  const result = await db
    .prepare(
      `INSERT INTO rate_limits(key,count,reset_at) VALUES (?,1,?)
    ON CONFLICT(key) DO UPDATE SET
      count=CASE WHEN reset_at<=? THEN 1 ELSE count+1 END,
      reset_at=CASE WHEN reset_at<=? THEN excluded.reset_at ELSE reset_at END
    RETURNING count`
    )
    .bind(key, time + 600, time, time)
    .first<{ count: number }>();
  return result && result.count <= 5 ? key : null;
}

export async function signIn(cookies: Cookies, owner: string, limitKey?: string) {
  const time = now();
  const token = randomBytes(32).toString('hex');
  const db = database();
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at<=?').bind(time),
    db.prepare('DELETE FROM rate_limits WHERE reset_at<=? OR key=?').bind(time, limitKey ?? ''),
    db
      .prepare('INSERT INTO sessions(id,owner,created_at,expires_at) VALUES (?,?,?,?)')
      .bind(hash(token), owner, time, time + ttl)
  ]);
  cookies.set(cookie, token, { ...options, maxAge: ttl });
}

export async function session(cookies: Cookies) {
  const token = cookies.get(cookie);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  try {
    return await database()
      .prepare(
        `SELECT expires_at AS expiresAt FROM sessions
      JOIN admin ON admin.salt=sessions.owner WHERE sessions.id=? AND expires_at>?`
      )
      .bind(hash(token), now())
      .first<{ expiresAt: number }>();
  } catch (err) {
    if (missingTable(err, 'sessions') || missingTable(err, 'admin')) return null;
    throw err;
  }
}

export async function signOut(cookies: Cookies, all = false) {
  const token = cookies.get(cookie);
  if (token) {
    const db = database();
    if (all)
      await db
        .prepare(
          'DELETE FROM sessions WHERE owner=(SELECT owner FROM sessions WHERE id=? AND expires_at>?)'
        )
        .bind(hash(token), now())
        .run();
    else await db.prepare('DELETE FROM sessions WHERE id=?').bind(hash(token)).run();
  }
  cookies.delete(cookie, options);
}
