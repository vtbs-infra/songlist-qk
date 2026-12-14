<script lang="ts">
  let { action, label, description }: { action: string; label: string; description: string } = $props();
  let dialog: HTMLDialogElement;
</script>

<button class="outline" onclick={() => dialog.showModal()}>{label}</button>
<dialog bind:this={dialog} aria-labelledby="dialog-title" class="card">
  <h2 id="dialog-title">{label}？</h2>
  <p class="text-secondary mt-3">{description}</p>
  <form method="POST" {action} class="flex gap-3 mt-7 justify-end">
    <button type="button" class="outline" onclick={() => dialog.close()}>取消</button>
    <button class="primary">确认退出</button>
  </form>
</dialog>

<style>
  dialog {
    margin: auto;
    width: min(420px, 100% - 40px);
    color: var(--text-primary);
    box-shadow: var(--shadow-dialog);
  }
  dialog::backdrop {
    background: #14100c66;
  }
  @media (max-width: 767px) {
    dialog {
      width: 100%;
      margin: auto auto 0;
      border-radius: var(--panel) var(--panel) 0 0;
      padding-bottom: calc(24px + env(safe-area-inset-bottom));
    }
  }
</style>
