<script lang="ts">
  import { enhance } from '$app/forms';
  import Dialog from '$lib/components/ui/Dialog.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import { toast } from '$lib/toast.svelte';
  import {
    SONG_LANGUAGES,
    SONG_STATUSES,
    SONG_STATUS_LABELS,
    type ImportPreview,
    type ImportSource,
    type SongLanguage,
    type SongStatus
  } from '$lib/types';
  import { normalizeSongKey, parseTagsInput } from '$lib/utils';

  interface EditableRow {
    selected: boolean;
    title: string;
    artist: string;
    language: SongLanguage;
    uncertainLanguage: boolean;
    tagsInput: string;
  }

  let {
    open = $bindable(false),
    existingSongKeys
  }: {
    open: boolean;
    existingSongKeys: Set<string>;
  } = $props();

  let source = $state<ImportSource>('auto');
  let rawInput = $state('');
  let parsing = $state(false);
  let importing = $state(false);
  let parseError = $state('');
  let confirmError = $state('');
  let preview = $state<ImportPreview | null>(null);
  let defaultStatus = $state<SongStatus>('ready');
  let defaultPublic = $state(true);
  let rows = $state<EditableRow[]>([]);

  const isDuplicateRow = (row: EditableRow): boolean =>
    Boolean(row.title.trim()) && existingSongKeys.has(normalizeSongKey(row.title, row.artist));

  const validSelectedRows = $derived(rows.filter((r) => r.selected && r.title.trim() !== ''));
  const duplicateCount = $derived(rows.filter((r) => isDuplicateRow(r)).length);
  const uncertainCount = $derived(rows.filter((r) => r.uncertainLanguage).length);

  const serializedTracks = $derived(
    JSON.stringify(
      validSelectedRows.map((r) => ({
        title: r.title.trim(),
        artist: r.artist.trim(),
        language: r.language,
        tags: parseTagsInput(r.tagsInput)
      }))
    )
  );

  const resetToInput = () => {
    preview = null;
    rows = [];
    parseError = '';
    confirmError = '';
  };

  const selectNewOnly = () => {
    rows = rows.map((r) => ({ ...r, selected: !isDuplicateRow(r) }));
  };

  const selectAll = () => {
    rows = rows.map((r) => ({ ...r, selected: true }));
  };

  const selectNone = () => {
    rows = rows.map((r) => ({ ...r, selected: false }));
  };

  const sourceTabs: Array<{ value: ImportSource; label: string }> = [
    { value: 'auto', label: '自动识别' },
    { value: 'netease', label: '网易云音乐' },
    { value: 'qq', label: 'QQ 音乐' },
    { value: 'text', label: '纯文本' }
  ];

  const placeholderText = $derived(
    source === 'netease'
      ? '粘贴网易云公开歌单或单曲链接 / ID\n例如：https://music.163.com/#/playlist?id=...'
      : source === 'qq'
        ? '粘贴 QQ 音乐公开歌单链接 / 分享短链 / ID\n例如：https://y.qq.com/n/ryqq/playlist/...'
        : source === 'text'
          ? '每行一首歌，支持「歌名 - 原唱」格式：\n小半 - 陈粒\n群青 - YOASOBI\nLemon - 米津玄师'
          : '粘贴网易云歌单/单曲链接、QQ 音乐歌单链接，或直接粘贴多行「歌名 - 原唱」文本'
  );
</script>

<Dialog
  bind:open
  size={preview ? 'xl' : 'md'}
  title={preview ? `核对导入 · ${preview.sourceLabel}` : '导入歌单'}
  description={preview
    ? '步骤 02 / 03 — 核对语种与重复项后确认导入，公共标签保持纯净不自动写入平台名称。'
    : '步骤 01 / 03 — 仅管理后台启用：支持网易云音乐、QQ 音乐公开歌单与纯文本批量导入。'}
  onClose={() => {
    parseError = '';
  }}
>
  {#if !preview}
    {#if parseError}
      <div class="alert alert-danger mb-5">{parseError}</div>
    {/if}

    <form
      method="POST"
      action="?/parseImport"
      class="space-y-5"
      use:enhance={() => {
        parsing = true;
        parseError = '';
        return async ({ result, update }) => {
          parsing = false;
          if (result.type === 'success') {
            const data = result.data as { kind?: string; preview?: ImportPreview } | undefined;
            if (data?.preview) {
              preview = data.preview;
              confirmError = '';
              rows = data.preview.tracks.map((t) => ({
                selected: !t.duplicate,
                title: t.title,
                artist: t.artist,
                language: t.language,
                uncertainLanguage: t.uncertainLanguage,
                tagsInput: t.tags.join(', ')
              }));
            }
          } else if (result.type === 'failure') {
            parseError = (result.data as { error?: string } | undefined)?.error ?? '解析失败，请检查链接。';
          } else {
            open = false;
            await update();
          }
        };
      }}
    >
      <input type="hidden" name="source" value={source} />

      <div class="flex items-center gap-5 border-b border-[var(--border-hairline)]">
        {#each sourceTabs as tab}
          <button
            type="button"
            class="relative pb-2.5 text-xs transition-colors {source === tab.value
              ? 'font-medium text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
            onclick={() => (source = tab.value)}
          >
            {tab.label}
            {#if source === tab.value}
              <span class="absolute right-0 bottom-0 left-0 h-[2px] bg-[var(--accent)]"></span>
            {/if}
          </button>
        {/each}
      </div>

      <label class="field">
        <span class="field-label">
          {source === 'text' ? '曲目列表（每行一首）' : '公开歌单链接、ID 或多行文本'}
        </span>
        <textarea
          name="importInput"
          bind:value={rawInput}
          required
          rows={source === 'text' ? 8 : 5}
          class="textarea font-mono-num text-xs"
          placeholder={placeholderText}
        ></textarea>
      </label>

      <p class="text-xs leading-relaxed text-[var(--text-muted)]">
        单次最多解析 300 首。网易云与 QQ 音乐歌单需设为公开；若平台偶发风控限流，可随时切换到「纯文本」每行粘贴
        <code class="font-mono-num text-[var(--text-secondary)]">歌名 - 原唱</code> 导入。
      </p>

      <div class="flex items-center justify-end gap-2.5 pt-1">
        <button type="button" class="btn btn-secondary btn-sm" onclick={() => (open = false)}>取消</button>
        <button type="submit" class="btn btn-primary btn-sm" disabled={parsing} data-loading={parsing}>
          <Icon name="import" size={14} />
          <span>解析曲目</span>
        </button>
      </div>
    </form>
  {:else}
    <form
      method="POST"
      action="?/confirmImport"
      class="space-y-4"
      use:enhance={() => {
        importing = true;
        confirmError = '';
        return async ({ result, update }) => {
          importing = false;
          if (result.type === 'success') {
            const msg = (result.data as { message?: string } | undefined)?.message;
            if (msg) toast.success(msg);
            rawInput = '';
            resetToInput();
            open = false;
            await update();
          } else if (result.type === 'failure') {
            confirmError = (result.data as { error?: string } | undefined)?.error ?? '导入失败，请稍后重试。';
          } else {
            open = false;
            await update();
          }
        };
      }}
    >
      <input type="hidden" name="tracksJson" value={serializedTracks} />

      {#if confirmError}
        <div class="alert alert-danger text-xs">{confirmError}</div>
      {/if}

      {#if preview.truncatedCount > 0 || preview.notice}
        <div class="alert alert-danger space-y-1 text-xs">
          {#if preview.truncatedCount > 0}
            <p>原列表超过 300 首限制，已截取前 300 首（另有 {preview.truncatedCount} 首未包含）。</p>
          {/if}
          {#if preview.notice}
            <p>{preview.notice}</p>
          {/if}
        </div>
      {/if}

      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
          <span>
            解析 <strong class="font-mono-num text-[var(--text-primary)]">{rows.length}</strong> 首
          </span>
          <span aria-hidden="true">·</span>
          <span>
            已有 <strong class="font-mono-num text-[var(--text-primary)]">{duplicateCount}</strong> 首
          </span>
          <span aria-hidden="true">·</span>
          <span>
            待导入 <strong class="font-mono-num text-[var(--accent)]">{validSelectedRows.length}</strong> 首
          </span>
          {#if uncertainCount > 0}
            <span class="text-[var(--accent)]">（{uncertainCount} 首语种待核对）</span>
          {/if}
        </div>

        <div class="flex items-center gap-3 text-xs">
          <button type="button" class="text-[var(--text-secondary)] hover:text-[var(--text-primary)]" onclick={selectNewOnly}>
            仅选新曲
          </button>
          <button type="button" class="text-[var(--text-secondary)] hover:text-[var(--text-primary)]" onclick={selectAll}>
            全选
          </button>
          <button type="button" class="text-[var(--text-secondary)] hover:text-[var(--text-primary)]" onclick={selectNone}>
            全不选
          </button>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-5 text-xs text-[var(--text-secondary)]">
        <label class="inline-flex items-center gap-2">
          <span>导入默认状态</span>
          <select name="defaultStatus" bind:value={defaultStatus} class="select h-8 w-auto text-xs">
            {#each SONG_STATUSES as st}
              <option value={st}>{SONG_STATUS_LABELS[st]}</option>
            {/each}
          </select>
        </label>

        <label class="inline-flex cursor-pointer items-center gap-2">
          <input
            name="defaultPublic"
            type="checkbox"
            bind:checked={defaultPublic}
            class="h-4 w-4 accent-[var(--accent)]"
          />
          <span>导入后公开展示</span>
        </label>
      </div>

      <div class="max-h-[46vh] overflow-auto rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)]">
        <table class="w-full min-w-[700px] border-collapse text-left text-xs">
          <thead class="sticky top-0 z-10 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
            <tr>
              <th class="w-10 px-3 py-2.5 text-center">选</th>
              <th class="px-3 py-2.5">曲目</th>
              <th class="px-3 py-2.5">歌手</th>
              <th class="w-32 px-3 py-2.5">语种</th>
              <th class="w-44 px-3 py-2.5">音乐标签（可选）</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {#each rows as row, idx (idx)}
              {@const dup = isDuplicateRow(row)}
              <tr class="{row.selected ? '' : 'opacity-50'}">
                <td class="px-3 py-2 text-center">
                  <input type="checkbox" bind:checked={row.selected} class="h-4 w-4 accent-[var(--accent)]" />
                </td>
                <td class="px-3 py-2">
                  <div class="flex items-center gap-2">
                    <input bind:value={row.title} class="input h-8 text-xs" />
                    {#if dup}
                      <span
                        class="shrink-0 rounded-[var(--radius-art)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]"
                      >
                        已有
                      </span>
                    {/if}
                  </div>
                </td>
                <td class="px-3 py-2">
                  <input bind:value={row.artist} class="input h-8 text-xs" placeholder="留空表示未知" />
                </td>
                <td class="px-3 py-2">
                  <select
                    bind:value={row.language}
                    onchange={() => (row.uncertainLanguage = false)}
                    class="select h-8 text-xs {row.uncertainLanguage ? 'border-[var(--accent)] text-[var(--accent)]' : ''}"
                  >
                    {#each SONG_LANGUAGES as lang}
                      <option value={lang}>{lang}</option>
                    {/each}
                  </select>
                </td>
                <td class="px-3 py-2">
                  <input bind:value={row.tagsInput} class="input h-8 text-xs" placeholder="例如：民谣, 抒情" />
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <div class="flex items-center justify-between gap-3 pt-1">
        <button type="button" class="btn-link text-xs" onclick={resetToInput}>← 返回重新输入</button>
        <div class="flex items-center gap-2.5">
          <button type="button" class="btn btn-secondary btn-sm" onclick={() => (open = false)}>取消</button>
          <button
            type="submit"
            class="btn btn-primary btn-sm"
            disabled={importing || validSelectedRows.length === 0}
            data-loading={importing}
          >
            确认导入 {validSelectedRows.length} 首
          </button>
        </div>
      </div>
    </form>
  {/if}
</Dialog>
