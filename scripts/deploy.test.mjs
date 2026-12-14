import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveBinding } from './deploy.mjs';

const env = {
  CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
  CLOUDFLARE_API_TOKEN: 'fake',
  CLOUDFLARE_CI_OVERRIDE_WORKER_NAME: 'copy'
};
const cfg = { name: 'source', env: { DB: { type: 'd1' } } };
const id = crypto.randomUUID(),
  version_id = crypto.randomUUID();
function mock(bindings, percentage = 100) {
  return async (url) => {
    assert.ok(url.includes('/scripts/copy/'));
    const result = url.endsWith('/deployments')
      ? { deployments: [{ versions: [{ version_id, percentage }] }] }
      : { resources: { bindings } };
    return Response.json({ success: true, result });
  };
}
test('new Worker, bound DB, conflicting names, partial traffic and failed reads', async () => {
  assert.equal(await resolveBinding(cfg, env, mock([])), undefined);
  assert.equal(await resolveBinding(cfg, env, mock([{ name: 'DB', type: 'd1', database_id: id }])), id);
  await assert.rejects(resolveBinding(cfg, env, mock([{ name: 'other', type: 'd1', id }])));
  await assert.rejects(resolveBinding(cfg, env, mock([{ name: 'DB', type: 'kv_namespace', id }])));
  await assert.rejects(resolveBinding(cfg, env, mock([], 50)));
  await assert.rejects(resolveBinding(cfg, env, async () => Response.json({}, { status: 403 })));
});
