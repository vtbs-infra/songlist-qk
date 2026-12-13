import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { configuredPassword } from './db/client';

export function passwordMatches(input: unknown) {
  const password = configuredPassword();
  if (!password || typeof input !== 'string') return false;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(password), digest(input));
}

// A short-lived capability scoped to the test page. A password change invalidates it.
export const benchCookie = 'phase0-bench';
export const lifetime = 15 * 60;
export function ticket(expires: number) {
  const password = configuredPassword();
  if (!password) throw new Error('Missing administrator password');
  const sig = createHmac('sha256', password).update('phase0-bench:' + expires).digest('hex');
  return expires + '.' + sig;
}
export function authorized(value?: string) {
  if (!value || !configuredPassword() || !/^\d{13}\.[0-9a-f]{64}$/.test(value)) return false;
  const expires = Number(value.slice(0, 13));
  return expires > Date.now() && timingSafeEqual(Buffer.from(ticket(expires)), Buffer.from(value));
}
