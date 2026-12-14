// Manual, read-only sampling. Never follow redirects or send cookies.
const [base, label, order = 'home', mode = 'ssr'] = process.argv.slice(2);
const url = new URL(base);
if (
  !label ||
  !/^[a-z0-9_-]{1,40}$/i.test(label) ||
  !['ssr', 'static'].includes(mode) ||
  !['home', 'admin'].includes(order) ||
  url.origin !== base ||
  (url.protocol !== 'https:' && url.hostname !== 'localhost')
) {
  throw new Error(
    'Expected an HTTPS origin, experiment label, home or admin and optional ssr or static mode'
  );
}
console.log(
  'time,step,status,cpu_ms,wall_ms,roundtrip_ms,bytes,colo,ray,experiment,instance,request_index,error'
);
const home = mode === 'static' ? ['/', '/api/site'] : ['/'];
const routes = order === 'admin' ? ['/admin', ...home, ...home] : [...home, ...home, '/admin'];
for (const path of routes) {
  const time = new Date().toISOString();
  const start = performance.now();
  const res = await fetch(new URL(path, url), {
    redirect: 'manual',
    signal: AbortSignal.timeout(30000)
  });
  const data = await res.arrayBuffer();
  const elapsed = (performance.now() - start).toFixed(1);
  const headers = res.headers;
  const ray = headers.get('cf-ray') ?? '';
  const error =
    !res.ok && new TextDecoder().decode(data).includes('1102')
      ? '1102'
      : !res.ok
        ? 'HTTP ' + res.status
        : '';
  const actual = headers.get('x-experiment');
  const row = [
    time,
    path,
    res.status,
    '',
    '',
    elapsed,
    data.byteLength,
    ray.split('-').at(-1),
    ray,
    actual,
    headers.get('x-instance'),
    headers.get('x-request-index'),
    error
  ];
  console.log(row.map((v) => String(v ?? '').replace(/[^0-9a-zA-Z_ .:/-]/g, '')).join(','));
  const asset = mode === 'static' && path === '/';
  if (res.ok && (asset ? actual !== null : actual !== label))
    throw Error('Unexpected experiment marker');
  if (res.ok && asset && !new TextDecoder().decode(data).includes('songlist-style')) {
    throw Error('Unexpected homepage');
  }
  if (!res.ok) process.exitCode = 1;
}
