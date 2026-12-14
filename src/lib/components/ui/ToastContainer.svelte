<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import { toast } from '$lib/toast.svelte';
</script>

{#if toast.list.length > 0}
  <div
    class="pointer-events-none fixed right-4 bottom-5 z-[60] flex max-w-sm flex-col gap-2 sm:right-6 sm:bottom-6"
    role="status"
    aria-live="polite"
  >
    {#each toast.list as item (item.id)}
      <div
        class="reveal pointer-events-auto flex items-center gap-2.5 rounded-[var(--radius-ctrl)] border px-3.5 py-2.5 text-xs font-medium shadow-[var(--shadow-dialog)] {item.tone ===
        'error'
          ? 'border-[var(--danger)] bg-[var(--bg-surface)] text-[var(--danger)]'
          : 'border-[var(--border-hairline)] bg-[var(--ink-bg)] text-[var(--ink-fg)]'}"
      >
        {#if item.tone === 'success'}
          <Icon name="check" size={14} class="shrink-0" />
        {/if}
        <span class="min-w-0 flex-1">{item.message}</span>
        <button
          type="button"
          class="opacity-65 transition-opacity hover:opacity-100"
          onclick={() => toast.dismiss(item.id)}
          aria-label="关闭提示"
        >
          <Icon name="close" size={13} />
        </button>
      </div>
    {/each}
  </div>
{/if}
