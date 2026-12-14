import { existsSync, readFileSync } from 'node:fs';
import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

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

export default defineConfig({
  define: { 'import.meta.env.SONGLIST_UPDATE_FILE': JSON.stringify(updateFile ?? '') },
  plugins: [tailwindcss(), sveltekit({ adapter: adapter({ remoteBindings: false }) })]
});
