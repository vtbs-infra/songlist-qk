export async function cached(url: URL, read: () => Promise<Response>) {
  const key = new Request(new URL(url.pathname, url.origin));
  const cache = await caches.open('phase0');
  const hit = await cache.match(key);
  if (hit) {
    const out = new Response(hit.body, hit);
    out.headers.set('x-phase0-cache', 'HIT');
    return out;
  }
  const out = await read();
  if (out.ok) {
    out.headers.set('cache-control', 'public, max-age=60');
    await cache.put(key, out.clone());
  }
  out.headers.set('x-phase0-cache', 'MISS');
  return out;
}
