<script lang="ts">
  import Icon from './Icon.svelte';
  import { languages } from '#lib/domain/options';
  import {
    languageName,
    statusNames,
    pageSize,
    type Listing,
    type RecordSong,
    type Draft
  } from '#lib/domain/catalog';
  import { preview, toCsv, columns, type PreviewRow } from '#lib/domain/transfer';
  import Pager from './Pager.svelte';

  let { complete }: { complete: () => void } = $props();
  let dialog: HTMLDialogElement;
  let fileInput = $state<HTMLInputElement>();
  let step = $state(1);
  let csv = $state(false);
  let source = $state('');
  let filename = $state('');
  let message = $state('');
  let progress = $state('');
  let busy = $state(false);
  let exporting = $state(false);
  let rows = $state<PreviewRow[]>([]);
  let filter = $state('all');
  let page = $state(1);
  let revision = 0;
  let job = $state('');
  let batches: Draft[][] = [];
  let part = $state(0);
  const chosen = $derived(rows.filter((r) => r.include && !r.error));
  const errors = $derived(rows.filter((r) => r.error));
  const warnings = $derived(rows.filter((r) => r.warning));
  const result = $derived(filter === 'errors' ? errors : filter === 'warnings' ? warnings : rows);
  const api = '/api/admin/import';
  function close() {
    if (busy) return;
    dialog.close();
    rows = [];
    source = '';
    batches = [];
    job = '';
    part = 0;
  }
  export function open(download = false) {
    step = 1;
    page = 1;
    csv = false;
    message = progress = source = filename = job = '';
    rows = [];
    batches = [];
    part = 0;
    exporting = download;
    filter = 'all';
    dialog.showModal();
  }
  async function request(url: string, body?: object) {
    const r = await fetch(
      url,
      body
        ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
        : {}
    );
    if (r.status === 401) {
      location.replace('/admin');
      throw new Error('请重新登录');
    }
    if (!r.ok) {
      const data = (await r.json().catch(() => null)) as { message?: string } | null;
      throw new Error(data?.message || '请求失败，请检查网络后重试');
    }
    return r;
  }
  async function existing() {
    const songs: RecordSong[] = [];
    for (let i = 1; ; i++) {
      const data = (await (await request(api + '?page=' + i)).json()) as Listing;
      if (i === 1) revision = data.revision;
      if (data.revision !== revision) throw new Error('曲库刚刚发生变化，请重试');
      songs.push(...data.songs);
      progress = '已读取 ' + songs.length + ' / ' + data.total + ' 首';
      if (songs.length === data.total) return songs;
      if (!data.songs.length || songs.length > data.total) throw new Error('读取曲库不完整，请重试');
    }
  }
  async function readFile() {
    const file = fileInput?.files?.[0];
    if (!file) return;
    source = filename = message = '';
    busy = true;
    try {
      source = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      filename = file.name;
    } catch {
      message = '请将文件另存为 UTF-8 编码的 CSV 后重试';
    } finally {
      busy = false;
      if (fileInput) fileInput.value = '';
    }
  }
  async function prepare() {
    busy = true;
    message = '';
    progress = '正在读取曲库…';
    try {
      const songs = await existing();
      if (exporting) {
        const link = document.createElement('a');
        link.download = '歌单-' + new Date().toISOString().slice(0, 10) + '.csv';
        const url = URL.createObjectURL(new Blob([toCsv(songs)], { type: 'text/csv;charset=utf-8' }));
        link.href = url;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        progress = '已生成 ' + songs.length + ' 首曲目的 CSV';
        return;
      }
      rows = preview(source, songs, csv);
      filter = 'all';
      page = 1;
      step = 2;
      progress = '';
    } catch (e) {
      progress = '';
      message = (e as Error).message;
    } finally {
      busy = false;
    }
  }
  function back() {
    message = progress = job = '';
    batches = [];
    part = 0;
    step--;
  }
  function changeFilter(value: string) {
    filter = value;
    page = 1;
  }
  function flip(n: number) {
    page = n;
    dialog.scrollTop = 0;
  }
  async function submit() {
    if (busy || !chosen.length) return;
    busy = true;
    message = '';
    try {
      if (!job) {
        job = crypto.randomUUID();
        const songs = chosen.map((r) => r.song);
        for (let i = 0; i < songs.length; i += 250) batches.push(songs.slice(i, i + 250));
      }
      for (; part < batches.length; part++) {
        progress = '正在提交第 ' + (part + 1) + ' / ' + batches.length + ' 批';
        await request(api, { job, revision, part, songs: batches[part] });
      }
      progress = '正在发布完整歌单…';
      await request(api, { job, revision, parts: batches.length, count: chosen.length });
      step = 4;
      progress = '';
      complete();
    } catch (e) {
      message = (e as Error).message + '。可重试当前步骤，若曲库有变化请重新预览。';
    } finally {
      busy = false;
    }
  }
</script>

<dialog
  class="modal"
  class:wide={step === 2}
  bind:this={dialog}
  aria-labelledby="transfer-title"
  oncancel={(e) => {
    e.preventDefault();
    close();
  }}
>
  <div class="modal-head">
    <div>
      <h2 id="transfer-title">{exporting ? '导出歌单' : step === 4 ? '导入完成' : '导入歌单'}</h2>
      {#if !exporting && step !== 4}<p>
          <span class="font-mono">步骤 0{step} / 03</span>&emsp;{[
            '',
            '选择来源',
            '预览与检查',
            '确认导入'
          ][step]}
        </p>{/if}
    </div>
    <button class="icon-btn" aria-label="关闭" disabled={busy} onclick={close}>
      <Icon name="close" size={16} />
    </button>
  </div>
  {#if exporting}
    <p class="text-sm">导出全部曲目，包含隐藏歌曲、标签与后台备注。请妥善保管文件。</p>
  {:else if step === 1}
    <div class="flex gap-5 border-b border-hairline mb-5">
      <button
        class="tab"
        disabled={busy}
        aria-pressed={!csv}
        onclick={() => {
          if (csv) {
            source = message = '';
            csv = false;
          }
        }}
      >
        粘贴文本
      </button>
      <button
        class="tab"
        disabled={busy}
        aria-pressed={csv}
        onclick={() => {
          if (!csv) {
            source = message = filename = '';
            csv = true;
          }
        }}
      >
        上传 CSV
      </button>
    </div>
    {#if csv}
      <input
        type="file"
        aria-label="上传 CSV"
        hidden
        accept=".csv,text/csv"
        bind:this={fileInput}
        onchange={readFile}
      />
      <button class="secondary w-full" disabled={busy} onclick={() => fileInput?.click()}>
        <Icon name="upload" size={14} />{filename || '选择 UTF-8 编码的 CSV 文件'}
      </button>
    {:else}
      <label>
        每行一首，或从表格粘贴多列<textarea
          disabled={busy}
          bind:value={source}
          rows="6"
          placeholder="小半 - 陈粒&#10;晴天 - 周杰伦"></textarea>
      </label>
    {/if}
    <p class="text-secondary text-xs mt-4">
      多列用制表符或带表头的 CSV。默认列顺序为{columns.join(
        '、'
      )}。可以只填歌名。缺省语种会自动推断，未指定状态和公开性时默认为可唱、公开。
    </p>
  {:else if step === 2}
    <div class="flex flex-wrap gap-x-5 border-b border-hairline mb-4">
      <button class="tab" aria-pressed={filter === 'all'} onclick={() => changeFilter('all')}>
        全部<span class="count">{rows.length}</span>
      </button>
      <button class="tab" aria-pressed={filter === 'errors'} onclick={() => changeFilter('errors')}>
        无法导入<span class="count">{errors.length}</span>
      </button>
      <button class="tab" aria-pressed={filter === 'warnings'} onclick={() => changeFilter('warnings')}>
        需核对<span class="count">{warnings.length}</span>
      </button>
    </div>
    <p class="text-secondary text-xs">
      重复或无效的行会跳过。相似曲目请核对后勾选。语种标有「推断」的曲目请检查，尤其是粤语和日语。
    </p>
    <div class="mt-3 mb-2 flex flex-wrap items-center gap-4 text-accent text-xs">
      <button
        onclick={() => {
          for (const r of rows) r.include = !r.error && !r.warning;
        }}
      >
        选择无冲突项
      </button>
      {#if warnings.length}
        <button
          onclick={() => {
            for (const r of warnings) r.include = true;
          }}
        >
          选中全部相似曲目
        </button>
      {/if}
      <button
        onclick={() => {
          for (const r of rows) r.include = false;
        }}
      >
        取消全选
      </button>
    </div>
    {#each result.slice((page - 1) * pageSize, page * pageSize) as r (r.line)}
      <div class="row" class:warning={r.warning} class:bad={r.error}>
        <input
          aria-label={'选择第 ' + r.line + ' 行'}
          type="checkbox"
          disabled={!!r.error}
          bind:checked={r.include}
        />
        <div>
          <strong>{r.line}. {r.song.title || '未填歌名'}</strong>
          {r.song.version}
          <p class="text-muted text-sm">
            {r.song.artist || '佚名'} · {statusNames[r.song.status]} · {r.song.isPublic
              ? '公开'
              : '隐藏'}
            {r.song.tags}
          </p>
          {#if r.error || r.warning}<p class="issue">{r.error || r.warning}</p>{/if}
        </div>
        <label>
          <select
            aria-label={'第 ' + r.line + ' 行语种'}
            disabled={!!r.error}
            bind:value={r.song.language}
          >
            {#each languages as code (code)}<option value={code}>{languageName(code)}</option>{/each}
          </select>
          {#if r.inferred}<span class="text-xs text-muted">推断</span>{/if}
        </label>
      </div>
    {:else}<p class="py-10 text-center text-muted">没有这类曲目</p>{/each}
    <Pager {page} count={result.length} change={flip} />
  {:else if step === 3}
    <p class="text-sm">
      将新增 <strong>{chosen.length}</strong> 首，跳过 {rows.length - chosen.length} 首。已有曲目保持不变。
    </p>
    <p class="text-secondary text-sm mt-3">
      其中 {chosen.filter((r) => r.song.isPublic).length} 首公开。全部提交成功后一次发布，请保持页面打开。
    </p>
  {:else}
    <p class="text-sm">已新增 {chosen.length} 首曲目，公开歌单已更新。</p>
  {/if}
  {#if progress}<p class="mt-4 text-accent text-sm" role="status">{progress}</p>{/if}
  {#if message}<p class="mt-4" role="alert">{message}</p>{/if}
  <div class="actions flex flex-wrap justify-end gap-3 pt-4 mt-6 border-t border-hairline">
    {#if exporting || step === 1}
      <button class="secondary small" disabled={busy} onclick={close}>关闭</button>
      <button class="primary small" disabled={busy || (!exporting && !source.trim())} onclick={prepare}>
        {exporting ? '下载 CSV' : '解析并预览'}
      </button>
    {:else if step === 2}
      <button class="secondary small" onclick={back}>上一步</button>
      <button class="primary small" disabled={!chosen.length} onclick={() => (step = 3)}>
        下一步 · {chosen.length} 首
      </button>
    {:else if step === 3}
      <button
        class="secondary small"
        disabled={busy}
        onclick={() => {
          if (job) {
            back();
            void prepare();
          } else back();
        }}
      >
        {job ? '重新预览' : '上一步'}
      </button>
      <button class="primary small" disabled={busy} onclick={submit}>
        {busy ? '正在导入…' : job ? '重试' : '确认导入'}
      </button>
    {:else}<button class="primary small" onclick={close}>完成</button>{/if}
  </div>
</dialog>

<style>
  .wide {
    width: min(720px, 100% - 24px);
  }
  .row {
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr) 96px;
    align-items: center;
    gap: 10px;
    border-bottom: 1px solid var(--border-hairline);
    padding: 12px 6px;
  }
  .issue {
    font-size: 12px;
    color: var(--accent);
  }
  .warning {
    background: var(--bg-canvas);
  }
  .bad .issue {
    color: var(--danger);
  }
  .row label {
    text-align: center;
    gap: 2px;
  }
  .row select {
    min-height: 36px;
    font-size: 13px;
  }
  .actions {
    background: var(--bg-surface);
    position: sticky;
    bottom: 0;
  }
  @media (max-width: 600px) {
    .row {
      grid-template-columns: 18px minmax(0, 1fr) 76px;
      gap: 8px;
    }
    .row select {
      font-size: 14px;
      padding: 7px;
    }
  }
</style>
