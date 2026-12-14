<script lang="ts">
  import { summarize } from '#lib/bench';
  import { runBench, type Sample } from './run';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  let running = $state(false);
  let message = $state('等待开始');
  let samples = $state<Sample[]>([]);
  let ttl = $state<number[]>([]);
  let started = $state('');
  let controller: AbortController;
  const failures = $derived(samples.filter(s => s.issue));
  const groups = $derived.by(() => {
    const all = new Map<string, Sample[]>();
    for (const sample of samples) {
      const name = sample.step + (sample.cache ? ' · ' + sample.cache : '');
      if (!all.has(name)) all.set(name, []);
      all.get(name)!.push(sample);
    }
    return [...all].map(([name, rows]) => {
      const ok = rows.filter(s => !s.issue);
      const withD1 = ok.flatMap(s => s.d1 ? [s.d1] : []);
      return {
        name, count: rows.length, elapsed: summarize(ok.map(s => s.ms)),
        sql: summarize(withD1.map(d => d.sqlMs)), first: ok[0],
        read: withD1.reduce((n,d) => n + d.read, 0),
        written: withD1.reduce((n,d) => n + d.written, 0)
      };
    });
  });
  async function start(shards = false) {
    if (running) return;
    running = true;
    controller = new AbortController();
    samples = [];
    ttl = [];
    started = new Date().toISOString();
    try {
      ttl = await runBench(s => samples.push(s), msg => message = msg, controller.signal, shards);
      message = failures.length ? '已完成，部分样本失败' : '全部完成';
    } catch (e) {
      message = controller.signal.aborted ? '已停止' : String(e);
    } finally {
      running = false;
    }
  }
  function download() {
    const blob = new Blob([JSON.stringify({ started, message, ttl, samples }, null, 2)], {type:'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'phase0-results.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
</script>
<svelte:head><title>性能测试 · Songlist</title><meta name="robots" content="noindex" /></svelte:head>
<main>
  <header><a href="/admin">← 返回管理页</a><span>SONGLIST　/　PHASE 0</span></header>
  <h1>性能测试</h1>
  {#if !data.ready}
    <p>请先配置管理员密码。</p>
  {:else if !data.allowed}
    <form method="POST" action="?/login">
      <label>管理员密码<input name="password" type="password" required autocomplete="current-password" /></label>
      <button>进入测试页</button>
      {#if form?.message}<p role="alert">{form.message}</p>{/if}
    </form>
  {:else}
    <p>一次测试写入约 1.1 万首模拟歌曲，另有清表和快照写入。请单窗口运行，保留页面约 2–4 分钟。测试授权有效期为 15 分钟。</p>
    <div class="actions">
      {#if running}
        <button onclick={() => controller.abort()}>停止测试</button>
      {:else}
        <button onclick={() => start()}>开始完整测试</button>
        <button onclick={() => start(true)}>验证分片与原子发布</button>
      {/if}
      <button class="light" onclick={download} disabled={!samples.length}>导出 JSON</button>
      <form method="POST" action="?/logout"><button class="light" disabled={running}>退出</button></form>
    </div>
    <section>
      <strong role="status">{message}</strong>
      <span>{samples.length} 次请求　{failures.length} 次失败</span>
    </section>
    {#if ttl.length}<p>缓存更新在写入后 {ttl[0].toFixed(1)} 至 {ttl[1].toFixed(1)} 秒之间首次可见。</p>{/if}
    {#each failures as item}<div role="alert">{item.step} · {item.issue} · {item.ray ?? ''}</div>{/each}
    {#if samples.length}
      <h2>请求明细</h2>
      <p>耗时单位为毫秒。往返时间包括网络和响应下载，SQL 使用 D1 元数据。CPU 请在 Workers Logs 按路径和请求时间核对。导出文件包含每次请求的 Ray ID。</p>
      <div class="scroll">
        <table>
          <thead><tr><th>项目</th><th>成功 / 总数</th><th>往返 P50</th><th>P95</th><th>SQL P50</th><th>累计读 / 写行</th><th>首样本 B</th></tr></thead>
          <tbody>
            {#each groups as g}
              <tr><td>{g.name}</td><td>{g.elapsed.n} / {g.count}</td>
                <td>{g.first ? g.elapsed.median.toFixed(1) : '—'}</td>
                <td>{g.first ? g.elapsed.p95.toFixed(1) : '—'}</td>
                <td>{g.sql.n ? g.sql.median.toFixed(3) : '—'}</td>
                <td>{g.sql.n ? g.read + ' / ' + g.written : '—'}</td>
                <td>{g.first?.bytes ?? '—'}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/if}
</main>
<style>
  :global(body){margin:0;background:#f6f8f7;color:#172d2c;font:15px/1.65 system-ui,sans-serif}
  main{max-width:1000px;margin:auto;padding:4vh 5vw}
  header,section,.actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
  header,section{justify-content:space-between}
  header{border-bottom:1px solid #cedbd7;padding-bottom:16px;font-size:13px;letter-spacing:.05em}
  a{color:#086459;text-decoration:none}
  h1{margin:28px 0 6px;font-size:32px} h2{margin:28px 0 4px;font-size:20px}
  p{color:#48615e;margin:8px 0 20px}
  input,button{font:inherit;border:1px solid #bdcfca;border-radius:7px;padding:8px 16px}
  input{display:block;width:min(320px,75vw);margin:6px 0 16px}
  button{background:#09675c;color:white;border-color:transparent;cursor:pointer}
  .light{background:white;border-color:#bdcfca;color:#164c46}
  button:disabled{opacity:.48;cursor:default}
  section{margin:20px 0;background:#e0f1e9;border-radius:8px;padding:18px}
  [role=alert]{color:#a83216;overflow-wrap:anywhere}
  .scroll{overflow:auto;background:white;border:1px solid #dfe6e4;border-radius:9px}
  table{width:100%;text-align:right;font:14px/1.5 ui-monospace,monospace;border-collapse:collapse;white-space:nowrap}
  td,th{padding:10px 14px;border-bottom:1px solid #ecf0ef}
  th{background:#edf3f0;font:600 13px system-ui;color:#355750}
  :is(th,td):first-child{text-align:left}
</style>
