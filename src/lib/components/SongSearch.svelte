<script lang="ts">
  let {
    value,
    change,
    disabled = false
  }: { value: string; change: (text: string) => void; disabled?: boolean } = $props();
  let input: HTMLInputElement;
  function shortcut(e: KeyboardEvent) {
    if (
      e.key !== '/' ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      document.querySelector('dialog[open]') ||
      (e.target instanceof HTMLElement && e.target.matches('input, textarea, select, [contenteditable]'))
    )
      return;
    e.preventDefault();
    input.focus();
  }
</script>

<svelte:window onkeydown={shortcut} />
<div class="search">
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
  >
    <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
  </svg>
  <input
    bind:this={input}
    {disabled}
    {value}
    aria-label="搜索歌名、原唱、版本或标签"
    placeholder="搜索歌名、歌手或标签…"
    oninput={(e) => change(e.currentTarget.value)}
    maxlength="256"
  />
  {#if value}
    <button
      aria-label="清空搜索"
      {disabled}
      onclick={() => {
        change('');
        input.focus();
      }}
    >
      ×
    </button>
  {:else}<kbd class="hidden md:block font-mono text-xs">/</kbd>{/if}
</div>

<style>
  .search {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: 1;
    color: var(--text-muted);
    border-bottom: 1px solid var(--border-hairline);
  }
  .search:focus-within {
    border-color: var(--accent);
  }
  input {
    outline: none;
    min-width: 0;
    padding: 11px 0;
    border: 0;
    background: transparent;
    color: var(--text-primary);
  }
  svg,
  button {
    flex: none;
  }
  button {
    font-size: 22px;
    width: 32px;
    height: 42px;
  }
  kbd {
    padding: 2px 7px;
    border: 1px solid var(--border-hairline);
    border-radius: 3px;
  }
</style>
