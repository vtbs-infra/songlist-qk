import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';

export const database = () => env.DB;
export const db = () => drizzle(database());
export function configuredPassword() {
  const value = env.ADMIN_PASSWORD ?? (import.meta.env.DEV ? process.env.ADMIN_PASSWORD : undefined);
  return value?.trim() ? value : undefined;
}

// Before the first authenticated setup there is no application schema.
// Suppress only the specific missing table on this read path.
export function missingTable(error: unknown, name: 'snapshots' | 'media') {
  for (let e = error; e instanceof Error; e = e.cause) {
    if (e.message.includes('no such table: ' + name + ':') || e.message.endsWith('no such table: ' + name)) {
      return true;
    }
  }
  return false;
}
