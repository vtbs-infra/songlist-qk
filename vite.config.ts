import { createHash } from 'node:crypto';
import { readdirSync, renameSync, existsSync, readFileSync } from 'node:fs';
import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import journal from './migrations/meta/_journal.json' with { type: 'json' };

// Keep the deployed ledger compatible with the original LF-normalized checksums.
const sqlFiles = new Set(readdirSync('migrations').filter((file) => file.endsWith('.sql')));
const migrations = journal.entries.map(({ idx, tag }, position) => {
  const file = tag + '.sql';
  if (position !== idx || !sqlFiles.delete(file)) throw new Error('Invalid migration entry: ' + tag);
  const sql = readFileSync('migrations/' + file, 'utf8').replaceAll('\r\n', '\n');
  const statements = sql
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!statements.length) throw new Error('Empty migration: ' + tag);
  return { idx, tag, checksum: createHash('sha256').update(sql).digest('hex'), statements };
});
if (sqlFiles.size || !migrations.length) throw new Error('Migration file count mismatch');

// Inspect only the caller reference. Never bundle repository workflow contents or credentials.
const reference = readFileSync('ops/update.yml', 'utf8').match(/^ +uses: (\S+)$/m)?.[1];
if (!reference) throw new Error('Missing reusable workflow reference in ops/update.yml');
const updateFile = ['update.yml', 'sync.yml'].find((name) => {
  const path = '.github/workflows/' + name;
  return (
    existsSync(path) &&
    readFileSync(path, 'utf8')
      .split('\n')
      .some((line) => line.trim() === 'uses: ' + reference)
  );
});

const cf = adapter({ remoteBindings: false });
const adapt = cf.adapt;
cf.adapt = async (builder) => {
  // The adapter sends prerendered paths to ASSETS before hooks run. Reserve / for the hook.
  const { prerendered } = builder;
  const index = prerendered.paths.indexOf('/');
  if (index === -1) throw new Error('Missing prerendered homepage');
  prerendered.paths.splice(index, 1);
  prerendered.pages.delete('/');
  await adapt({
    ...builder,
    writePrerendered(dest) {
      const files = builder.writePrerendered(dest);
      const shell = readFileSync(dest + '/index.html', 'utf8');
      if (shell.split('<!--songlist-site-->').length !== 2) throw new Error('Invalid site placeholder');
      renameSync(dest + '/index.html', dest + '/_shell.html');
      return files.map((file) => (file === 'index.html' ? '_shell.html' : file));
    }
  });
};
export default defineConfig({
  define: {
    __SONGLIST_MIGRATIONS__: JSON.stringify(migrations),
    'import.meta.env.SONGLIST_UPDATE_FILE': JSON.stringify(updateFile ?? '')
  },
  plugins: [tailwindcss(), sveltekit({ adapter: cf })]
});
