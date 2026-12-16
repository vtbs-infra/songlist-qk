<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    value = $bindable(),
    active = false,
    label,
    disabled = false,
    onchange,
    class: className,
    children
  }: {
    value: string;
    /** Marks a filter that is in use. */
    active?: boolean;
    label: string;
    disabled?: boolean;
    onchange: () => void;
    class?: string;
    children: Snippet;
  } = $props();
</script>

<!-- A borderless select for toolbars. -->
<select
  bind:value
  class={['inline-select', active && 'active', className]}
  aria-label={label}
  {disabled}
  {onchange}
>
  {@render children()}
</select>

<style>
  @layer components {
    .inline-select {
      width: auto;
      min-height: 0;
      padding: 5px 22px 5px 4px;
      border: 0;
      background-color: transparent;
      background-position: right 2px center;
      font-size: 12px;
      color: var(--text-secondary);
    }
    .inline-select:focus {
      outline: none;
    }
    .inline-select:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    .active {
      color: var(--accent);
      font-weight: 500;
    }
  }
</style>
