<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import type { Snippet } from 'svelte';

  let {
    open = $bindable(false),
    title,
    description = '',
    size = 'md',
    onClose,
    children
  }: {
    open: boolean;
    title: string;
    description?: string;
    size?: 'sm' | 'md' | 'xl';
    onClose?: () => void;
    children: Snippet;
  } = $props();

  const headingId = $props.id();
  let dialogEl = $state<HTMLDialogElement | null>(null);

  $effect(() => {
    const el = dialogEl;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  });

  const handleClose = () => {
    if (open) {
      open = false;
      onClose?.();
    }
  };

  const handleBackdropClick = (e: MouseEvent) => {
    if (e.target === dialogEl) {
      open = false;
      onClose?.();
    }
  };

  const sizeClass = $derived(
    size === 'sm' ? 'fermata-dialog-sm' : size === 'xl' ? 'fermata-dialog-xl' : 'fermata-dialog-md'
  );
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={dialogEl}
  aria-labelledby={headingId}
  class="fermata-dialog {sizeClass}"
  onclose={handleClose}
  onclick={handleBackdropClick}
>
  <div class="flex max-h-[88dvh] flex-col md:max-h-[calc(100dvh-4rem)]">
    <div class="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--border-hairline)] px-5 pt-4 pb-3.5 sm:px-7 sm:pt-5 sm:pb-4">
      <div class="min-w-0">
        <h2 id={headingId} class="font-display text-xl font-medium text-[var(--text-primary)] sm:text-2xl">{title}</h2>
        {#if description}
          <p class="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{description}</p>
        {/if}
      </div>
      <button
        type="button"
        class="btn btn-ghost btn-icon -mr-1.5 shrink-0"
        onclick={() => {
          open = false;
          onClose?.();
        }}
        aria-label="关闭弹窗"
      >
        <Icon name="close" size={16} />
      </button>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4 pb-[max(1.75rem,env(safe-area-inset-bottom))] sm:px-7 sm:py-6">
      {@render children()}
    </div>
  </div>
</dialog>
