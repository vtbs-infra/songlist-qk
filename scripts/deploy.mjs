// Workers Builds only. Resolve the live binding without committing account data.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function resolveBinding(config, env, request = fetch) {
  const worker = env.CLOUDFLARE_CI_OVERRIDE_WORKER_NAME || env.WRANGLER_CI_OVERRIDE_NAME || config.name;
  const account = env.CLOUDFLARE_ACCOUNT_ID;
  if (!/^[a-f0-9]{32}$/i.test(account) || !/^[a-z0-9_-]+$/i.test(worker) || !env.CLOUDFLARE_API_TOKEN) {
    throw Error('Workers Builds deployment credentials or Worker name missing');
  }
  if (config.env?.DB?.type !== 'd1') throw Error('Expected one DB binding');
  const root = 'https://api.cloudflare.com/client/v4/accounts/' + account + '/workers/scripts/' + worker;
  async function get(path) {
    const response = await request(root + path, {
      headers: { authorization: 'Bearer ' + env.CLOUDFLARE_API_TOKEN },
      redirect: 'error',
      signal: AbortSignal.timeout(15000)
    });
    const body = await response.json();
    if (path === '/deployments' && response.status === 404 && body.errors?.some((e) => e.code === 10007))
      return { deployments: [] };
    if (!response.ok || !body.success)
      throw Error('Cannot read Worker deployment: HTTP ' + response.status);
    return body.result;
  }
  const { deployments } = await get('/deployments');
  if (!Array.isArray(deployments)) throw Error('Unknown deployment response');
  if (!deployments.length) return;
  const { versions } = deployments[0];
  if (versions?.length !== 1 || versions[0].percentage !== 100 || !uuid.test(versions[0].version_id)) {
    throw Error('Expected a single fully deployed Worker version');
  }
  const version = await get('/versions/' + versions[0].version_id);
  const db = version.resources.bindings.find((b) => b.name === 'DB');
  if (!db) {
    if (version.resources.bindings.some((b) => b.type === 'd1'))
      throw Error('Unexpected D1 binding name');
    return; // New Worker, e.g. Hello World bootstrap.
  }
  const id = db.database_id ?? db.id;
  if (db.type !== 'd1' || !uuid.test(id) || (config.env.DB.id && config.env.DB.id !== id)) {
    throw Error('Conflicting DB binding');
  }
  return id;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = '.cloudflare/output/v1/workers/default/worker.config.json';
  const original = readFileSync(path, 'utf8');
  const config = JSON.parse(original);
  const id = await resolveBinding(config, process.env);
  console.log(id ? 'DB: reuse live D1 binding' : 'DB: allow provisioning for new Worker');
  try {
    if (id) {
      config.env.DB.id = id;
      writeFileSync(path, JSON.stringify(config));
    }
    const run = spawnSync(resolve('node_modules/.bin/cf'), ['deploy', '--prebuilt'], {
      stdio: 'inherit'
    });
    if (run.error) throw run.error;
    process.exitCode = run.status ?? 1;
  } finally {
    writeFileSync(path, original);
  }
}
