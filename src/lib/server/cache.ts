export async function cached(url: URL, read: () => Promise<Response>) {
  const key = new Request(new URL(url.pathname, url.origin));
  const cache = await caches.open('catalog-v1');
  const hit = await cache.match(key);
  if (hit) {
    const out = new Response(hit.body, hit);
    out.headers.set('x-catalog-cache', 'HIT');
    return out;
  }
  const out = await read();
  if (out.ok) {
    out.headers.set('cache-control', 'public, max-age=60');
    await cache.put(key, out.clone());
  }
  out.headers.set('x-catalog-cache', 'MISS');
  return out;
}
