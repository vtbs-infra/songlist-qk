<script lang="ts">
  import Dialog from './Dialog.svelte';
  let { action, label, description }: { action: string; label: string; description: string } = $props();
  let dialog: Dialog;
</script>

<button class="btn-secondary btn-sm" onclick={() => dialog.showModal()}>{label}</button>
<Dialog bind:this={dialog} title={label + '？'} {description} size="narrow">
  <form method="POST" {action} class="flex gap-3 justify-end">
    <button type="button" class="btn-secondary btn-sm" onclick={() => dialog.close()}>取消</button>
    <button class="btn-primary btn-sm">确认退出</button>
  </form>
</Dialog>
