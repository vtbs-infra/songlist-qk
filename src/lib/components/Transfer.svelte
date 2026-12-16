<script lang="ts">
  import Icon from './Icon.svelte';
  import { languages, statuses } from '#lib/domain/options';
  import {
    languageName,
    statusNames,
    pageSize,
    type Listing,
    type RecordSong,
    type Draft
  } from '#lib/domain/catalog';
  import {
    preview,
    previewTracks,
    checkRows,
    toCsv,
    columns,
    type PreviewRow
  } from '#lib/domain/transfer';
  import { PlaylistReader, type Page } from '#lib/domain/playlist';
  import Pager from './Pager.svelte';

  let { complete }: { complete: () => void } = $props();
  let dialog: HTMLDialogElement;
  let fileInput = $state<HTMLInputElement>();
  let step = $state(1);
  const sources = ['歌单链接', '粘贴文本', '上传 CSV'];
  let mode = $state(0);
  let reader = $state<PlaylistReader>();
  let controller = $state<AbortController>();
  let partial = $state('');
  let label = $state('');
  let known: RecordSong[] = [];
  let editing = $state<PreviewRow>();
  let draft = $state<Draft>();
  let status = $state<Draft['status']>('ready');
  let visible = $state(true);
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
  function reset() {
    reader = undefined;
    partial = label = message = progress = '';
  }
  function defaults() {
    for (const r of rows) {
      if (r.defaultStatus) r.song.status = status;
      if (r.defaultPublic) r.song.isPublic = visible;
    }
  }
  function saveEdit(r: PreviewRow, edit: Draft) {
    if (r.song.language !== edit.language) r.inferred = false;
    r.song = {
      ...edit,
      title: edit.title.trim(),
      artist: edit.artist.trim(),
      version: edit.version.trim()
    };
    if (r.error) r.include = true;
    r.warning = '';
    rows = checkRows(rows, known);
    editing = undefined;
    page = Math.min(page, Math.ceil(result.length / pageSize) || 1);
  }
  function close() {
    if (busy) {
      controller?.abort();
      return;
    }
    dialog.close();
    known = [];
    draft = undefined;
    reset();
    rows = [];
    source = '';
    batches = [];
    job = '';
    part = 0;
  }
  export function open(download = false) {
    step = 1;
    page = 1;
    reset();
    mode = 0;
    editing = undefined;
    visible = true;
    status = 'ready';
    message = progress = source = filename = job = '';
    rows = [];
    batches = [];
    part = 0;
    exporting = download;
    filter = 'all';
    dialog.showModal();
  }
  async function request(url: string, body?: object) {
    const r = await fetch(url, {
      signal: controller?.signal,
      ...(body
        ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
        : {})
    });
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
    progress = '正在读取曲库…';
    const songs: RecordSong[] = [];
    let version = 0;
    for (let i = 1; ; i++) {
      const data = (await (await request(api + '?page=' + i)).json()) as Listing;
      if (i === 1) version = data.revision;
      if (data.revision !== version) throw new Error('曲库刚刚发生变化，请重试');
      songs.push(...data.songs);
      progress = '已读取 ' + songs.length + ' / ' + data.total + ' 首';
      if (songs.length === data.total) {
        revision = version;
        return songs;
      }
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
  async function prepare(recheck = false) {
    busy = true;
    message = '';
    try {
      if (!exporting) controller = new AbortController();
      if (mode === 0 && !exporting && !recheck) {
        progress = '正在读取歌单…';
        reader ??= new PlaylistReader(source);
        await reader.read(
          async (q) => (await request(api + '/playlist', q)).json() as Promise<Page>,
          (text) => (progress = text)
        );
        label = reader.name;
        if (reader.total > reader.tracks.length && !partial) {
          partial =
            '共 ' +
            reader.total +
            ' 首，已读取 ' +
            reader.tracks.length +
            ' 首，缺失 ' +
            (reader.total - reader.tracks.length) +
            ' 首。';
          return;
        }
      }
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
      known = songs;
      if (recheck) {
        job = '';
        batches = [];
        part = 0;
      }
      rows = recheck
        ? checkRows(rows, songs)
        : reader
          ? previewTracks(reader.tracks, songs)
          : preview(source, songs, mode === 2);
      defaults();
      dialog.scrollTop = 0;
      filter = 'all';
      page = 1;
      step = 2;
      progress = '';
    } catch (e) {
      if (controller?.signal.aborted) reset();
      else message = (e as Error).message;
    } finally {
      if (!exporting) progress = '';
      controller = undefined;
      busy = false;
    }
  }
  function back() {
    message = progress = job = '';
    batches = [];
    part = 0;
    editing = undefined;
    step--;
    // Keep the playlist already read: going back should not fetch it again.
    if (step === 1) {
      status = 'ready';
      visible = true;
      rows = [];
      known = [];
    }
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
    <button class="icon-btn" aria-label="关闭" disabled={busy && !controller} onclick={close}>
      <Icon name="close" size={16} />
    </button>
  </div>
  {#if exporting}
    <p class="text-sm">导出全部曲目，包含隐藏歌曲、标签与后台备注。请妥善保管文件。</p>
  {:else if step === 1}
    <div class="flex gap-5 border-b border-hairline mb-5">
      {#each sources as name, i (name)}
        <button
          class="tab"
          disabled={busy}
          aria-pressed={mode === i}
          onclick={() => {
            if (mode !== i) {
              reset();
              source = filename = '';
              mode = i;
            }
          }}
        >
          {name}
        </button>
      {/each}
    </div>
    {#if mode === 0}
      <label>
        网易云音乐或 QQ 音乐<textarea
          rows="3"
          disabled={busy}
          maxlength="2048"
          bind:value={source}
          oninput={reset}
          placeholder="粘贴公开歌单链接或完整的分享文字"></textarea>
      </label>
      <p class="text-secondary text-xs mt-3">只读取公开曲目信息，无需登录音乐平台。</p>
      {#if partial}<p class="issue mt-3" role="alert">{partial} 可重新读取，或仅预览已读曲目。</p>{/if}
    {:else if mode === 2}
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
    {#if mode !== 0}<p class="text-secondary text-xs mt-4">
        多列用制表符或带表头的 CSV。默认列顺序为{columns.join(
          '、'
        )}。可以只填歌名。缺省语种会自动推断，未指定状态和公开性时默认为可唱、公开。
      </p>{/if}
  {:else if step === 2}
    {#if label}<h3 class="mb-2">{label}</h3>{/if}
    {#if rows.some((r) => r.defaultStatus || r.defaultPublic)}
      <div class="flex items-end gap-4 mb-3">
        <label>
          默认状态<select
            disabled={editing !== undefined || !rows.some((r) => r.defaultStatus)}
            bind:value={status}
            onchange={(e) => {
              status = e.currentTarget.value as Draft['status'];
              defaults();
            }}
          >
            {#each statuses as st (st)}<option value={st}>{statusNames[st]}</option>{/each}
          </select>
        </label>
        <label class="flex items-center gap-2 pb-2">
          <input
            type="checkbox"
            disabled={editing !== undefined || !rows.some((r) => r.defaultPublic)}
            checked={visible}
            onchange={(e) => {
              visible = e.currentTarget.checked;
              defaults();
            }}
          />默认公开
        </label>
      </div>
      {#if mode !== 0}<p class="text-secondary text-xs mb-3">
          仅填补空白的状态和公开性，保留已填写的值。
        </p>{/if}
    {/if}
    <div class="flex flex-wrap gap-x-5 border-b border-hairline mb-4">
      <button
        class="tab"
        disabled={!!editing}
        aria-pressed={filter === 'all'}
        onclick={() => changeFilter('all')}
      >
        全部<span class="count">{rows.length}</span>
      </button>
      <button
        class="tab"
        disabled={!!editing}
        aria-pressed={filter === 'errors'}
        onclick={() => changeFilter('errors')}
      >
        无法导入<span class="count">{errors.length}</span>
      </button>
      <button
        class="tab"
        disabled={!!editing}
        aria-pressed={filter === 'warnings'}
        onclick={() => changeFilter('warnings')}
      >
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
            {r.song.artist || '佚名'} · {languageName(r.song.language)}{r.inferred ? '（推断）' : ''} · {statusNames[
              r.song.status
            ]} · {r.song.isPublic ? '公开' : '隐藏'}
            {r.song.tags}
          </p>
          {#if r.error || r.warning}<p class="issue">{r.error || r.warning}</p>{/if}
        </div>
        <button
          class="link text-sm"
          disabled={!!r.sourceError || (!!editing && editing !== r)}
          aria-label={'编辑第 ' + r.line + ' 行'}
          aria-expanded={editing === r}
          onclick={() => {
            editing = editing === r ? undefined : r;
            draft = { ...r.song };
          }}
        >
          {editing === r ? '收起' : '编辑'}
        </button>
        {#if editing === r && draft}
          <div class="editor">
            <label>歌名<input bind:value={draft.title} /></label>
            <label>原唱<input bind:value={draft.artist} /></label>
            <label>版本<input bind:value={draft.version} /></label>
            <label>
              语种<select bind:value={draft.language}>
                {#each languages as code (code)}<option value={code}>{languageName(code)}</option>{/each}
              </select>
            </label>
            <label class="col-span-2">
              标签<input bind:value={draft.tags} placeholder="用逗号或顿号分隔" />
            </label>
          </div>
        {/if}
      </div>
    {:else}<p class="py-10 text-center text-muted">没有这类曲目</p>{/each}
    {#if !editing}<Pager {page} count={result.length} change={flip} />{/if}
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
  {#if partial && step > 1}<p class="issue mt-2">{partial}</p>{/if}
  {#if progress}<p class="mt-4 text-accent text-sm" role="status">{progress}</p>{/if}
  {#if message}<p class="mt-4" role="alert">{message}</p>{/if}
  <div class="actions flex flex-wrap justify-end gap-3 pt-4 mt-6 border-t border-hairline">
    {#if exporting || step === 1}
      {#if controller}
        <button class="secondary small" onclick={() => controller?.abort()}>取消读取</button>
      {:else if reader && (message || label)}
        <button
          class="secondary small"
          onclick={() => {
            reset();
            void prepare();
          }}
        >
          重新读取
        </button>
      {:else}
        <button class="secondary small" disabled={busy} onclick={close}>关闭</button>
      {/if}
      <button
        class="primary small"
        disabled={busy || (!exporting && !source.trim())}
        onclick={() => prepare()}
      >
        {exporting
          ? '下载 CSV'
          : mode !== 0
            ? '解析并预览'
            : label
              ? '继续预览'
              : message && reader
                ? '重试'
                : '读取歌单'}
      </button>
    {:else if step === 2 && editing && draft}
      <button class="secondary small" onclick={() => (editing = undefined)}>取消</button>
      <button
        class="primary small"
        disabled={!draft.title.trim()}
        onclick={() => {
          if (editing && draft) saveEdit(editing, draft);
        }}
      >
        应用修改
      </button>
    {:else if step === 2}
      <button class="secondary small" disabled={busy} onclick={back}>上一步</button>
      <button class="primary small" disabled={!chosen.length || busy} onclick={() => (step = 3)}>
        下一步 · {chosen.length} 首
      </button>
    {:else if step === 3}
      <button
        class="secondary small"
        disabled={busy}
        onclick={() => {
          if (job) {
            void prepare(true);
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
  @media (min-width: 768px) {
    .wide {
      width: 720px;
    }
  }
  .modal {
    padding-bottom: 0;
    scroll-padding-block: 95px 80px;
  }
  .editor label {
    min-width: 0;
  }
  .row > button {
    min-height: 36px;
  }
  .row {
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr) auto;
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
  .editor {
    grid-column: 1/-1;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    padding: 12px;
    border-radius: var(--control);
    background: var(--bg-subtle);
  }
  .actions {
    padding-bottom: calc(16px + env(safe-area-inset-bottom));
    background: var(--bg-surface);
    position: sticky;
    bottom: 0;
  }
  @media (max-width: 600px) {
    .row {
      grid-template-columns: 18px minmax(0, 1fr) auto;
      gap: 8px;
    }
  }
</style>
