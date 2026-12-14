<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import type { Snippet } from 'svelte';

  let {
    open = $bindable(false),
    title,
    description = '',
    onRequestClose,
    onClose,
    children
  }: {
    open: boolean;
    title: string;
    description?: string;
    onRequestClose?: () => boolean;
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

  const attemptDismiss = () => {
    if (onRequestClose && onRequestClose() === false) {
      return;
    }
    open = false;
    onClose?.();
  };

  const handleCancel = (e: Event) => {
    if (onRequestClose && onRequestClose() === false) {
      e.preventDefault();
    }
  };

  const handleClose = () => {
    if (open) {
      open = false;
      onClose?.();
    }
  };

  const handleBackdropClick = (e: MouseEvent) => {
    if (e.target === dialogEl) {
      attemptDismiss();
    }
  };
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={dialogEl}
  aria-labelledby={headingId}
  class="fermata-sheet"
  oncancel={handleCancel}
  onclose={handleClose}
  onclick={handleBackdropClick}
>
  <div class="flex h-full max-h-[88dvh] flex-col md:max-h-dvh">
    <div class="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--border-hairline)] px-6 py-5">
      <div class="min-w-0">
        <h2 id={headingId} class="font-display text-xl font-medium text-[var(--text-primary)]">{title}</h2>
        {#if description}
          <p class="mt-0.5 text-xs text-[var(--text-secondary)]">{description}</p>
        {/if}
      </div>
      <button
        type="button"
        class="btn btn-ghost btn-icon -mr-1.5 shrink-0"
        onclick={attemptDismiss}
        aria-label="关闭面板"
      >
        <Icon name="close" size={16} />
      </button>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto px-6 py-5 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
      {@render children()}
    </div>
  </div>
</dialog>
