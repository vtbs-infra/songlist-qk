import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'songlist-qk',
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat'],
    observability: { enabled: true, redactQueryString: true, logs: { invocationLogs: true } },
    env: { DB: bindings.d1(), ASSETS: bindings.assets() }
  }
});
