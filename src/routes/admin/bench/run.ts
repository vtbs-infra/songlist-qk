import { fixture } from '../../../fixture';
import { batches, counts, partSize, type Stats } from '#lib/bench';

export type Sample = {
  step: string; status: number; ms: number; bytes: number; cache?: string;
  d1?: Stats; ray?: string; issue?: string;
};
type Update = (message: string) => void;

// Deterministic, textured test images. Encode and verify on the client.
async function webp(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const pixels = ctx.createImageData(width, height);
  let seed = 1234;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const i = (y * width + x) * 4;
      const noise = seed >>> 26;
      pixels.data[i] = x / width * 180 + noise;
      pixels.data[i + 1] = y / height * 160 + noise;
      pixels.data[i + 2] = 130 + noise;
      pixels.data[i + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(b => b?.type === 'image/webp' ? resolve(b) : reject(Error('浏览器不支持 WebP')), 'image/webp', .78));
  return new Uint8Array(await blob.arrayBuffer());
}

export async function runBench(report: (sample: Sample) => void, update: Update, signal: AbortSignal) {
  const songs = fixture(5000);
  const key = crypto.randomUUID();
  const decoder = new TextDecoder();
  async function request(step: string, body?: BodyInit, expected?: string | Uint8Array) {
    const home = step === 'ssr';
    const path = home ? '/' : '/admin/bench/' + step + (step.startsWith('cache-') ? '?key=' + key : '');
    const start = performance.now();
    const sample: Sample = { step, ms: 0, status: 0, bytes: 0 };
    try {
      const res = await fetch(path, {
        method: home ? 'GET' : 'POST', body, cache: 'no-store',
        signal: step === 'cleanup' ? AbortSignal.timeout(20000) : AbortSignal.any([signal, AbortSignal.timeout(30000)])
      });
      const data = new Uint8Array(await res.arrayBuffer());
      sample.ms = performance.now() - start;
      sample.status = res.status;
      sample.bytes = data.length;
      sample.ray = res.headers.get('cf-ray') ?? undefined;
      sample.cache = res.headers.get('x-phase0-cache') ?? undefined;
      if (!res.ok) {
        const detail = decoder.decode(data).includes('1102') ? ' · 1102' : '';
        throw Error(step + ' · HTTP ' + res.status + detail);
      }
      const meta = res.headers.get('x-d1-stats');
      if (meta) sample.d1 = JSON.parse(meta);
      if (home) {
        if (!decoder.decode(data).includes('阶段 0')) throw Error('首页内容不符');
      } else if (expected !== undefined) {
        if (typeof expected === 'string' ? decoder.decode(data) !== expected :
            data.length !== expected.length || !data.every((v, i) => v === expected[i])) {
          throw Error(step + ' · 内容校验失败');
        }
      } else if (step === 'cache-probe') {
        return decoder.decode(data);
      } else {
        const result = JSON.parse(decoder.decode(data));
        sample.d1 = result;
        if (result.bytes) sample.bytes = result.bytes;
        if (step.startsWith('batch-') && result.written !== Number(step.split('-')[1])) {
          throw Error('D1 写入行数不符');
        }
      }
    } catch (e) {
      sample.ms ||= performance.now() - start;
      sample.issue = e instanceof Error ? e.message : String(e);
      throw e;
    } finally {
      report(sample);
    }
  }
  async function attempt(fn: () => Promise<unknown>) {
    try { await fn(); } catch (err) {
      if (signal.aborted) throw err;
      // Keep independent trials running even when one variant exceeds the CPU budget.
      if (!(err instanceof Error && err.message.includes('HTTP'))) throw err;
    }
  }
  async function upload(size: number, start: number, end: number) {
    for (let offset = start; offset < end; offset += size) {
      update('每批 ' + size + ' 首 · ' + (offset + size) + ' / ' + end);
      await request('batch-' + size, JSON.stringify({ offset, songs: songs.slice(offset, offset + size) }));
    }
  }
  update('准备临时表');
  await request('setup');
  try {
    for (let i = 0; i < 5; i++) await request('ssr');
    let lastSize = 0;
    const succeeded: number[] = [];
    for (const size of batches) {
      if (size !== batches[0]) await request('clear');
      lastSize = 0;
      await attempt(async () => {
        await upload(size, 0, 3000);
        succeeded.push(size);
        lastSize = size;
      });
    }
    if (!succeeded.length) throw Error('所有批次写入均失败');
    const size = succeeded.includes(250) ? 250 : succeeded[0];
    if (!lastSize) {
      await request('clear');
      await upload(size, 0, 3000);
    }
    await upload(size, 3000, 5000);
    for (const count of counts) {
      const expected = JSON.stringify(songs.slice(0, count));
      for (const method of ['js', 'sql']) {
        update(count + ' 首快照 · ' + (method === 'js' ? 'Worker' : 'D1'));
        await attempt(async () => {
          for (let trial = 0; trial < 3; trial++) await request(method + '-' + count);
          await request('read-' + count, undefined, expected);
        });
      }
      update(count + ' 首快照 · 缓存读回');
      await attempt(async () => {
        for (let i = 0; i < 4; i++) await request('cache-' + count, undefined, expected);
      });
    }
    update('校验五个分片');
    for (let i = 0; i < 5; i++) {
      await request('make-part-' + i);
      await request('read-part-' + i, undefined, JSON.stringify(songs.slice(i * partSize, (i + 1) * partSize)));
    }
    for (const [kind, w, h] of [['avatar', 512, 512], ['background', 1920, 1080]] as const) {
      update('WebP 读写 · ' + w + ' × ' + h);
      const bytes = await webp(w, h);
      await attempt(async () => {
        await request('put-' + kind, bytes);
        await request('get-' + kind, undefined, bytes);
      });
    }
    await request('publish-1');
    if (await request('cache-probe') !== '1') throw Error('缓存探针起始值错误');
    await request('publish-2');
    const since = performance.now();
    let previous = 0;
    while (true) {
      const value = await request('cache-probe');
      const secs = (performance.now() - since) / 1000;
      if (value === '2') return [previous, secs];
      if (secs > 80 || value !== '1') throw Error('缓存探针未按时更新');
      previous = secs;
      update('等待缓存刷新 · ' + Math.round(secs) + ' 秒');
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  } finally {
    update('清理临时表');
    await request('cleanup');
  }
}
