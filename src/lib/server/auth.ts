import type { Cookies } from '@sveltejs/kit';

export const SESSION_COOKIE_NAME = 'fermata_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

const encoder = new TextEncoder();

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

const constantTimeEqual = (a: Uint8Array, b: Uint8Array): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
};

const sha256 = async (value: string): Promise<Uint8Array> => {
  const buf = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return new Uint8Array(buf);
};

const hmacSign = async (secret: string, payload: string): Promise<string> => {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return toHex(new Uint8Array(sig));
};

export const getAdminPassword = (platform?: App.Platform): string => {
  const fromPlatform = platform?.env?.ADMIN_PASSWORD?.trim();
  if (fromPlatform) return fromPlatform;
  if (typeof process !== 'undefined' && process.env?.ADMIN_PASSWORD?.trim()) {
    return process.env.ADMIN_PASSWORD.trim();
  }
  return '';
};

const getSessionSecret = (platform?: App.Platform): string => {
  const pwd = getAdminPassword(platform);
  // Session verification always depends on ADMIN_PASSWORD being configured.
  if (!pwd) return '';

  const explicit =
    platform?.env?.SESSION_SECRET?.trim() ||
    (typeof process !== 'undefined' ? process.env?.SESSION_SECRET?.trim() : '');
  return explicit ? `${explicit}::${pwd}` : `fermata-v1::${pwd}`;
};

export const verifyAdminPassword = async (candidate: string, platform?: App.Platform): Promise<boolean> => {
  const configured = getAdminPassword(platform);
  if (!configured || !candidate) return false;
  const [a, b] = await Promise.all([sha256(candidate), sha256(configured)]);
  return constantTimeEqual(a, b);
};

export const createSessionToken = async (platform?: App.Platform): Promise<string> => {
  const secret = getSessionSecret(platform);
  if (!secret) throw new Error('ADMIN_PASSWORD 未配置。');
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `admin.${expiresAt}`;
  const signature = await hmacSign(secret, payload);
  return `${payload}.${signature}`;
};

export const verifySessionCookie = async (cookies: Cookies, platform?: App.Platform): Promise<boolean> => {
  const secret = getSessionSecret(platform);
  if (!secret) return false;

  const token = cookies.get(SESSION_COOKIE_NAME);
  if (!token) return false;

  const parts = token.split('.');
  if (parts.length !== 3) return false;

  const [role, expRaw, sig] = parts;
  if (role !== 'admin') return false;

  const expiresAt = Number(expRaw);
  if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
    return false;
  }

  const expected = await hmacSign(secret, `${role}.${expRaw}`);
  return constantTimeEqual(encoder.encode(sig), encoder.encode(expected));
};

export const setAdminSessionCookie = async (
  cookies: Cookies,
  url: URL,
  platform?: App.Platform
): Promise<void> => {
  const token = await createSessionToken(platform);
  cookies.set(SESSION_COOKIE_NAME, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: url.protocol === 'https:',
    maxAge: SESSION_TTL_SECONDS
  });
};

export const clearAdminSessionCookie = (cookies: Cookies, url: URL): void => {
  cookies.delete(SESSION_COOKIE_NAME, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: url.protocol === 'https:'
  });
};
