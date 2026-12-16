<script lang="ts">
  import { statusNames, type Status } from '#lib/domain/catalog';
  let { status, class: className }: { status: Status; class?: string } = $props();
</script>

<span class={['state', className]} data-status={status}>
  <i aria-hidden="true"></i>{statusNames[status]}
</span>

<style>
  .state {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    white-space: nowrap;
  }
  i {
    display: none;
    background: currentColor;
  }
  [data-status='learning'] {
    color: var(--accent);
    font-weight: 500;
  }
  [data-status='learning'] i {
    display: block;
    width: 5px;
    height: 5px;
    border-radius: 50%;
  }
  [data-status='paused'] {
    color: var(--text-muted);
  }
  [data-status='paused'] i {
    display: block;
    width: 8px;
    height: 1px;
  }
</style>
