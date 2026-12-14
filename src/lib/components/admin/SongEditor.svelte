<script lang="ts">
  import { enhance } from '$app/forms';
  import ConfirmDialog from '$lib/components/ui/ConfirmDialog.svelte';
  import Sheet from '$lib/components/ui/Sheet.svelte';
  import { toast } from '$lib/toast.svelte';
  import { SONG_LANGUAGES, SONG_STATUSES, SONG_STATUS_LABELS, type Song } from '$lib/types';

  let {
    open = $bindable(false),
    openSeed = 0,
    song = null
  }: {
    open: boolean;
    openSeed?: number;
    song: Song | null;
  } = $props();

  let saving = $state(false);
  let deleting = $state(false);
  let dirty = $state(false);
  let formError = $state('');
  let confirmDeleteOpen = $state(false);
  let confirmDiscardOpen = $state(false);
  let deleteFormEl = $state<HTMLFormElement | null>(null);

  $effect(() => {
    void openSeed;
    if (open) {
      dirty = false;
      formError = '';
    }
  });

  const handleRequestClose = (): boolean => {
    if (dirty && !saving) {
      confirmDiscardOpen = true;
      return false;
    }
    return true;
  };
</script>

<Sheet
  bind:open
  title={song ? '编辑曲目' : '添加曲目'}
  description={song ? '修改曲目信息、开放状态或公开可见性' : '手动录入一首新曲目'}
  onRequestClose={handleRequestClose}
>
  {#key `${openSeed}:${song?.id ?? 'new'}`}
    <form
      id="song-editor-form"
      method="POST"
      action="?/saveSong"
      class="flex min-h-full flex-col justify-between gap-6"
      oninput={() => (dirty = true)}
      onchange={() => (dirty = true)}
      use:enhance={() => {
        saving = true;
        formError = '';
        return async ({ result, update }) => {
          saving = false;
          if (result.type === 'success') {
            const msg = (result.data as { message?: string } | undefined)?.message;
            if (msg) toast.success(msg);
            dirty = false;
            open = false;
            await update({ reset: false });
          } else if (result.type === 'failure') {
            formError = (result.data as { error?: string } | undefined)?.error ?? '保存失败，请检查表单内容。';
          } else {
            dirty = false;
            open = false;
            await update();
          }
        };
      }}
    >
      <div class="space-y-5">
        {#if formError}
          <div class="alert alert-danger">{formError}</div>
        {/if}

        {#if song}
          <input type="hidden" name="id" value={song.id} />
        {/if}

        <label class="field">
          <span class="field-label">歌曲名 *</span>
          <input
            name="title"
            required
            maxlength="120"
            value={song?.title ?? ''}
            class="input"
            placeholder="例如：小半"
          />
        </label>

        <label class="field">
          <span class="field-label">原唱</span>
          <input
            name="artist"
            maxlength="120"
            value={song?.artist ?? ''}
            class="input"
            placeholder="例如：陈粒"
          />
        </label>

        <div class="grid grid-cols-2 gap-3.5">
          <label class="field">
            <span class="field-label">语种</span>
            <select name="language" class="select" value={song?.language ?? '中文'}>
              {#each SONG_LANGUAGES as lang}
                <option value={lang}>{lang}</option>
              {/each}
            </select>
          </label>

          <label class="field">
            <span class="field-label">开放状态</span>
            <select name="status" class="select" value={song?.status ?? 'ready'}>
              {#each SONG_STATUSES as st}
                <option value={st}>{SONG_STATUS_LABELS[st]}</option>
              {/each}
            </select>
          </label>
        </div>

        <label class="field">
          <span class="field-label">标签（逗号或顿号分隔，最多 8 个）</span>
          <input
            name="tagsInput"
            value={song ? song.tags.join(', ') : ''}
            class="input"
            placeholder="例如：民谣, 抒情, 影视"
          />
        </label>

        <label class="field">
          <span class="field-label">简短备注（可选）</span>
          <input
            name="note"
            maxlength="200"
            value={song?.note ?? ''}
            class="input"
            placeholder="例如：降2Key / 仅清唱 / 护嗓暂休"
          />
        </label>

        <label
          class="flex cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-3 text-xs text-[var(--text-primary)]"
        >
          <div>
            <span class="font-medium">公开展示</span>
            <p class="mt-0.5 text-[11px] text-[var(--text-muted)]">关闭后仅管理员可见，不会出现在公开歌单中</p>
          </div>
          <input
            name="isPublic"
            type="checkbox"
            checked={song ? song.isPublic : true}
            class="h-4 w-4 shrink-0 accent-[var(--accent)]"
          />
        </label>
      </div>

      <div class="sticky bottom-0 space-y-4 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] pt-4">
        <div class="flex items-center justify-end gap-2.5">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            onclick={() => {
              if (handleRequestClose()) open = false;
            }}
          >
            取消
          </button>
          <button type="submit" class="btn btn-primary btn-sm" disabled={saving} data-loading={saving}>
            {song ? '保存修改' : '加入曲库'}
          </button>
        </div>

        {#if song}
          <div class="flex items-center justify-between border-t border-[var(--border-hairline)] pt-3">
            <span class="text-xs text-[var(--text-muted)]">永久移出曲库</span>
            <button
              type="button"
              class="btn btn-danger btn-sm"
              disabled={deleting}
              data-loading={deleting}
              onclick={() => (confirmDeleteOpen = true)}
            >
              删除曲目
            </button>
          </div>
        {/if}
      </div>
    </form>

    {#if song}
      <form
        bind:this={deleteFormEl}
        method="POST"
        action="?/deleteSong"
        class="hidden"
        use:enhance={() => {
          deleting = true;
          formError = '';
          return async ({ result, update }) => {
            deleting = false;
            if (result.type === 'success') {
              const msg = (result.data as { message?: string } | undefined)?.message;
              if (msg) toast.success(msg);
              dirty = false;
              open = false;
              await update();
            } else if (result.type === 'failure') {
              formError = (result.data as { error?: string } | undefined)?.error ?? '删除失败';
            } else {
              dirty = false;
              open = false;
              await update();
            }
          };
        }}
      >
        <input type="hidden" name="id" value={song.id} />
      </form>
    {/if}
  {/key}
</Sheet>

<ConfirmDialog
  bind:open={confirmDeleteOpen}
  title="确认删除《{song?.title ?? ''}》？"
  description="删除后无法恢复。"
  confirmLabel="确认删除"
  danger
  onConfirm={() => deleteFormEl?.requestSubmit()}
/>

<ConfirmDialog
  bind:open={confirmDiscardOpen}
  title="放弃尚未保存的修改？"
  description="当前表单中有未保存的更改。"
  confirmLabel="放弃修改"
  cancelLabel="继续编辑"
  danger
  onConfirm={() => {
    dirty = false;
    open = false;
  }}
/>
