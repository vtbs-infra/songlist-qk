import { bindings, defineConfig } from 'cf/config';

export default defineConfig(({ mode }) => ({
  worker: {
    name: 'songlist-qk-phase0-cf',
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat'],
    observability: { enabled: true, redactQueryString: true, logs: { invocationLogs: true } },
    env: {
      DB: bindings.d1(),
      // Local Vite preview exposes only declared keys. Do not require a password on first deploy.
      ...(mode === 'local-preview' ? { ADMIN_PASSWORD: bindings.secret() } : {})
    }
  }
}));
