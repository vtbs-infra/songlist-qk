<script lang="ts">
  import Icon from './Icon.svelte';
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
  <Icon name="search" size={16} />
  <input
    bind:this={input}
    {disabled}
    {value}
    type="search"
    aria-label="搜索歌名、原唱、版本或标签"
    placeholder="搜索歌名、歌手或标签…"
    oninput={(e) => change(e.currentTarget.value)}
    maxlength="256"
    autocomplete="off"
  />
  {#if value}
    <button
      class="icon-btn"
      aria-label="清空搜索"
      {disabled}
      onclick={() => {
        change('');
        input.focus();
      }}
    >
      <Icon name="close" size={14} />
    </button>
  {:else}<kbd class="max-md:hidden font-mono">/</kbd>{/if}
</div>

<style>
  .search {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: 1;
    height: 44px;
    color: var(--text-muted);
    border-bottom: 1px solid var(--border-hairline);
    transition: border-color 120ms ease;
  }
  .search:focus-within {
    border-color: var(--accent);
  }
  .search :global(svg) {
    flex: none;
  }
  input {
    flex: 1;
    min-width: 0;
    min-height: 0;
    height: 100%;
    padding: 0;
    border: 0;
    border-radius: 0;
    outline: none;
    appearance: none;
    background: transparent;
    color: var(--text-primary);
    font-size: 16px;
  }
  input::-webkit-search-cancel-button {
    display: none;
  }
  .icon-btn {
    width: 28px;
    height: 28px;
    margin-right: -4px;
  }
  kbd {
    padding: 1px 6px;
    border: 1px solid var(--border-hairline);
    border-radius: var(--image);
    font-size: 11px;
  }
  @media (min-width: 768px) {
    input {
      font-size: 15px;
    }
  }
</style>
