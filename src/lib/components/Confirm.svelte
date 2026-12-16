<script lang="ts">
  import Icon from './Icon.svelte';
  let { action, label, description }: { action: string; label: string; description: string } = $props();
  let dialog: HTMLDialogElement;
</script>

<button class="secondary small" onclick={() => dialog.showModal()}>{label}</button>
<dialog bind:this={dialog} aria-labelledby="dialog-title" class="modal">
  <div class="modal-head">
    <div>
      <h2 id="dialog-title">{label}？</h2>
      <p>{description}</p>
    </div>
    <button type="button" class="icon-btn" aria-label="关闭" onclick={() => dialog.close()}>
      <Icon name="close" size={16} />
    </button>
  </div>
  <form method="POST" {action} class="flex gap-3 justify-end">
    <button type="button" class="secondary small" onclick={() => dialog.close()}>取消</button>
    <button class="primary small">确认退出</button>
  </form>
</dialog>

<style>
  dialog {
    width: min(420px, 100% - 32px);
  }
  @media (max-width: 767px) {
    dialog {
      width: 100%;
    }
  }
</style>
