<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  type Props = {
    title: string;
    description?: string | Snippet;
    closeLabel?: string;
    /** While true, Escape and the close button do nothing. */
    locked?: boolean;
    /** Runs instead of closing, for dialogs that clean up or cancel work first. */
    dismiss?: () => void;
    size?: 'narrow' | 'wide' | 'drawer';
    /** Actions that stay visible at the bottom while the content scrolls. */
    footer?: Snippet;
    children: Snippet;
  };
  let {
    title,
    description,
    closeLabel = '关闭',
    locked = false,
    dismiss,
    size,
    footer,
    children
  }: Props = $props();
  let dialog: HTMLDialogElement;
  const id = $props.id();

  export function showModal() {
    dialog.showModal();
  }
  export function close() {
    dialog.close();
  }
  export function isOpen() {
    return dialog.open;
  }
  export function scrollToTop() {
    dialog.scrollTop = 0;
  }
  function request() {
    if (locked) return;
    if (dismiss) dismiss();
    else dialog.close();
  }
</script>

<dialog
  bind:this={dialog}
  aria-labelledby={id}
  class={['dialog', size, footer && 'sticky-footer']}
  oncancel={(e) => {
    e.preventDefault();
    request();
  }}
>
  <div class="head">
    <div>
      <h2 {id}>{title}</h2>
      {#if typeof description === 'function'}<p>{@render description()}</p>
      {:else if description}<p>{description}</p>{/if}
    </div>
    <button type="button" class="btn-icon" aria-label={closeLabel} disabled={locked} onclick={request}>
      <Icon name="close" size={16} />
    </button>
  </div>
  {@render children()}
  {#if footer}<div class="foot">{@render footer()}</div>{/if}
</dialog>

<style>
  /* Layered, so callers can adjust a dialog with utility classes. Phones get a bottom sheet. */
  @layer components {
    .dialog {
      width: min(460px, 100% - 32px);
      max-height: calc(100dvh - 32px);
      margin: auto;
      padding: 0 24px 24px;
      border: 1px solid var(--border-hairline);
      border-radius: var(--panel);
      background: var(--bg-surface);
      color: var(--text-primary);
      box-shadow: var(--shadow-dialog);
      overflow-wrap: anywhere;
      overscroll-behavior: contain;
    }
    .dialog[open] {
      animation: reveal 160ms ease-out;
    }
    .dialog::backdrop {
      background: rgb(25 24 22 / 0.45);
      backdrop-filter: blur(2px);
    }
    .head {
      position: sticky;
      top: 0;
      z-index: 1;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      margin: 0 -24px 20px;
      padding: 18px 18px 14px 24px;
      border-bottom: 1px solid var(--border-hairline);
      background: var(--bg-surface);
    }
    h2 {
      font-size: 20px;
    }
    .head p {
      margin-top: 4px;
      font-size: 12px;
      line-height: 1.6;
      color: var(--text-secondary);
    }
    .sticky-footer {
      padding-bottom: 0;
      scroll-padding-block: 95px 80px;
    }
    .foot {
      position: sticky;
      bottom: 0;
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 12px;
      margin-top: 24px;
      padding-top: 16px;
      padding-bottom: calc(16px + env(safe-area-inset-bottom));
      border-top: 1px solid var(--border-hairline);
      background: var(--bg-surface);
    }
    /* A full-height panel on the right. Its content can grow to fill it. */
    .drawer {
      width: min(440px, 100%);
      height: 100dvh;
      max-width: 100%;
      max-height: 100dvh;
      margin: 0 0 0 auto;
      border-width: 0 0 0 1px;
      border-radius: 0;
    }
    .drawer[open] {
      display: flex;
      flex-direction: column;
      animation: slide 170ms ease-out;
    }
    @keyframes slide {
      from {
        transform: translateX(100%);
      }
    }
    @media (min-width: 640px) {
      .dialog {
        padding-inline: 28px;
      }
      .head {
        margin-inline: -28px;
        padding: 20px 22px 16px 28px;
      }
      h2 {
        font-size: 24px;
      }
    }
    @media (min-width: 768px) {
      .narrow {
        width: min(420px, 100% - 32px);
      }
      .wide {
        width: 720px;
      }
    }
    @media (max-width: 767px) {
      .dialog {
        width: 100%;
        max-width: 100%;
        max-height: 88dvh;
        margin: auto 0 0;
        border-width: 1px 0 0;
        border-radius: var(--panel) var(--panel) 0 0;
        padding-bottom: calc(24px + env(safe-area-inset-bottom));
      }
      .sticky-footer {
        padding-bottom: 0;
      }
      .drawer {
        height: auto;
      }
      .drawer[open] {
        animation: reveal 160ms ease-out;
      }
    }
  }
</style>
