import { env } from 'cloudflare:workers';

export const database = () => env.DB;

// Cold reads never create tables. Let other D1 errors propagate.
export function missingTable(error: unknown, name: string) {
  for (let e = error; e instanceof Error; e = e.cause) {
    if (
      e.message.includes('no such table: ' + name + ':') ||
      e.message.endsWith('no such table: ' + name)
    ) {
      return true;
    }
  }
  return false;
}
