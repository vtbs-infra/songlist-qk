import { existsSync } from 'node:fs';
import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig(({ command, isPreview }) => {
  // Adapter 10 runs the dev proxy from .svelte-kit/cloudflare, away from .dev.vars.
  if (command === 'serve' && !isPreview && existsSync('.dev.vars')) process.loadEnvFile('.dev.vars');
  return {
    plugins: [tailwindcss(), sveltekit({ adapter: adapter({ remoteBindings: false }) })]
  };
});
