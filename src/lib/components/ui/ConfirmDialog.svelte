<script lang="ts">
  import Dialog from '$lib/components/ui/Dialog.svelte';

  let {
    open = $bindable(false),
    title,
    description = '',
    confirmLabel = '确认',
    cancelLabel = '取消',
    danger = false,
    onConfirm
  }: {
    open: boolean;
    title: string;
    description?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    onConfirm: () => void;
  } = $props();

  const handleConfirm = () => {
    open = false;
    onConfirm();
  };
</script>

<Dialog bind:open size="sm" {title} {description}>
  <div class="flex items-center justify-end gap-2.5">
    <button type="button" class="btn btn-secondary btn-sm" onclick={() => (open = false)}>
      {cancelLabel}
    </button>
    <button type="button" class="btn btn-sm {danger ? 'btn-danger' : 'btn-primary'}" onclick={handleConfirm}>
      {confirmLabel}
    </button>
  </div>
</Dialog>
