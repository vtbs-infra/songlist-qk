<script lang="ts">
  import { enhance } from '$app/forms';
  import ConfirmDialog from '$lib/components/ui/ConfirmDialog.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import { toast } from '$lib/toast.svelte';
  import { REQUEST_STATUS_LABELS, type RequestStatus, type Song, type SongRequest } from '$lib/types';
  import { formatDateTime, normalizeText } from '$lib/utils';

  let {
    requests,
    songs
  }: {
    requests: SongRequest[];
    songs: Song[];
  } = $props();

  type FilterTab = 'pending' | 'accepted' | 'refused' | 'all';
  let activeFilter = $state<FilterTab>('pending');
  let busyKey = $state<string | null>(null);
  let deleteTarget = $state<SongRequest | null>(null);
  let confirmDeleteOpen = $state(false);
  let deleteFormEl = $state<HTMLFormElement | null>(null);

  const counts = $derived({
    pending: requests.filter((r) => r.status === 'pending').length,
    accepted: requests.filter((r) => r.status === 'accepted').length,
    refused: requests.filter((r) => r.status === 'refused').length,
    all: requests.length
  });

  const filtered = $derived(
    activeFilter === 'all' ? requests : requests.filter((r) => r.status === activeFilter)
  );

  // Detect potential existing library match comparing normalized title and artist
  const findLibraryMatch = (item: SongRequest): Song | null => {
    const titleNorm = normalizeText(item.songTitle);
    const artistNorm = normalizeText(item.artist);
    if (!titleNorm) return null;

    const titleMatches = songs.filter((s) => normalizeText(s.title) === titleNorm);
    if (titleMatches.length === 0) return null;

    if (artistNorm) {
      return titleMatches.find((s) => normalizeText(s.artist) === artistNorm) ?? null;
    }
    return titleMatches.length === 1 ? titleMatches[0] : null;
  };

  const tabs: Array<{ key: FilterTab; label: string }> = [
    { key: 'pending', label: '待处理' },
    { key: 'accepted', label: '已接受' },
    { key: 'refused', label: '已拒绝' },
    { key: 'all', label: '全部' }
  ];
</script>

<div class="space-y-5">
  <div class="flex flex-wrap items-center gap-5 border-b border-[var(--border-hairline)]">
    {#each tabs as tab}
      <button
        type="button"
        class="relative pb-2.5 text-xs transition-colors {activeFilter === tab.key
          ? 'font-medium text-[var(--text-primary)]'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
        onclick={() => (activeFilter = tab.key)}
      >
        <span>{tab.label}</span>
        <span class="font-mono-num ml-1 text-[var(--text-muted)]">{counts[tab.key]}</span>
        {#if activeFilter === tab.key}
          <span class="absolute right-0 bottom-0 left-0 h-[2px] bg-[var(--accent)]"></span>
        {/if}
      </button>
    {/each}
  </div>

  {#if filtered.length === 0}
    <div class="border-b border-[var(--border-hairline)] py-16 text-center">
      <p class="font-display text-lg text-[var(--text-primary)]">
        {requests.length === 0 ? '还没有收到愿望' : '这一分类下暂无记录'}
      </p>
      <p class="mt-1.5 text-xs text-[var(--text-muted)]">观众在公开页提交的愿望单会出现在这里</p>
    </div>
  {:else}
    <div class="divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)]">
      {#each filtered as item (item.id)}
        {@const match = item.status === 'pending' ? findLibraryMatch(item) : null}

        <article class="flex flex-col justify-between gap-4 py-5 sm:flex-row sm:items-start">
          <div class="min-w-0 flex-1 space-y-1.5">
            <div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <h3 class="text-base font-medium text-[var(--text-primary)]">{item.songTitle}</h3>
              <span class="text-xs text-[var(--text-secondary)]">
                {item.artist || '未填原唱'} · {item.language}
              </span>
              <span
                class="text-xs {item.status === 'pending'
                  ? 'font-medium text-[var(--accent)]'
                  : item.status === 'accepted'
                    ? 'text-[var(--success)]'
                    : 'text-[var(--text-muted)]'}"
              >
                {REQUEST_STATUS_LABELS[item.status]}
              </span>
            </div>

            {#if item.message}
              <p class="max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">{item.message}</p>
            {/if}

            {#if match}
              <p class="text-xs text-[var(--accent)]">
                曲库已有同名曲目：《{match.title}》{match.artist ? ` — ${match.artist}` : ''}（可直接关联，无需重复入库）
              </p>
            {/if}

            <p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
              <span>{item.requesterName || '匿名听众'}</span>
              <span aria-hidden="true">·</span>
              <span class="font-mono-num">{formatDateTime(item.createdAt)}</span>
            </p>
          </div>

          <div class="flex shrink-0 flex-wrap items-center gap-2">
            {#if item.status === 'pending'}
              {#if match}
                <form
                  method="POST"
                  action="?/linkRequest"
                  use:enhance={() => {
                    busyKey = `link-${item.id}`;
                    return async ({ result, update }) => {
                      busyKey = null;
                      if (result.type === 'success') {
                        toast.success((result.data as { message?: string } | undefined)?.message ?? '已关联');
                        await update();
                      } else if (result.type === 'failure') {
                        toast.error((result.data as { error?: string } | undefined)?.error ?? '关联失败');
                      } else {
                        await update();
                      }
                    };
                  }}
                >
                  <input type="hidden" name="id" value={item.id} />
                  <input type="hidden" name="songId" value={match.id} />
                  <button
                    type="submit"
                    class="btn btn-primary btn-sm"
                    disabled={busyKey !== null}
                    data-loading={busyKey === `link-${item.id}`}
                  >
                    <Icon name="link" size={14} />
                    <span>关联已有歌曲</span>
                  </button>
                </form>
              {:else}
                <form
                  method="POST"
                  action="?/handleRequest"
                  use:enhance={() => {
                    busyKey = `accept-${item.id}`;
                    return async ({ result, update }) => {
                      busyKey = null;
                      if (result.type === 'success') {
                        toast.success((result.data as { message?: string } | undefined)?.message ?? '已接受');
                        await update();
                      } else if (result.type === 'failure') {
                        toast.error((result.data as { error?: string } | undefined)?.error ?? '处理失败');
                      } else {
                        await update();
                      }
                    };
                  }}
                >
                  <input type="hidden" name="id" value={item.id} />
                  <input type="hidden" name="decision" value="accepted" />
                  <button
                    type="submit"
                    class="btn btn-primary btn-sm"
                    disabled={busyKey !== null}
                    data-loading={busyKey === `accept-${item.id}`}
                    title="接受后将公开新增到曲库并设为「学习中」"
                  >
                    <Icon name="check" size={14} />
                    <span>接受并加入学习中</span>
                  </button>
                </form>
              {/if}

              <form
                method="POST"
                action="?/handleRequest"
                use:enhance={() => {
                  busyKey = `refuse-${item.id}`;
                  return async ({ result, update }) => {
                    busyKey = null;
                    if (result.type === 'success') {
                      toast.success((result.data as { message?: string } | undefined)?.message ?? '已拒绝');
                      await update();
                    } else if (result.type === 'failure') {
                      toast.error((result.data as { error?: string } | undefined)?.error ?? '操作失败');
                    } else {
                      await update();
                    }
                  };
                }}
              >
                <input type="hidden" name="id" value={item.id} />
                <input type="hidden" name="decision" value="refused" />
                <button
                  type="submit"
                  class="btn btn-secondary btn-sm"
                  disabled={busyKey !== null}
                  data-loading={busyKey === `refuse-${item.id}`}
                >
                  暂不采纳
                </button>
              </form>
            {/if}

            <button
              type="button"
              class="btn btn-ghost btn-icon text-[var(--text-muted)] hover:text-[var(--danger)]"
              disabled={busyKey !== null}
              aria-label="删除愿望记录：{item.songTitle}"
              title="删除记录"
              onclick={() => {
                deleteTarget = item;
                confirmDeleteOpen = true;
              }}
            >
              <Icon name="trash" size={15} />
            </button>
          </div>
        </article>
      {/each}
    </div>
  {/if}
</div>

<form
  bind:this={deleteFormEl}
  method="POST"
  action="?/deleteRequest"
  class="hidden"
  use:enhance={() => {
    const id = deleteTarget?.id ?? '';
    busyKey = `del-${id}`;
    return async ({ result, update }) => {
      busyKey = null;
      if (result.type === 'success') {
        toast.success('愿望记录已删除');
        await update();
      } else if (result.type === 'failure') {
        toast.error((result.data as { error?: string } | undefined)?.error ?? '删除失败');
      } else {
        await update();
      }
    };
  }}
>
  <input type="hidden" name="id" value={deleteTarget?.id ?? ''} />
</form>

<ConfirmDialog
  bind:open={confirmDeleteOpen}
  title="确认删除愿望《{deleteTarget?.songTitle ?? ''}》？"
  description="此操作仅删除该条愿望记录，不影响已加入曲库的歌曲。"
  confirmLabel="确认删除"
  danger
  onConfirm={() => deleteFormEl?.requestSubmit()}
/>
