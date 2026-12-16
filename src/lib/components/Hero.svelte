<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  import Mark from './Mark.svelte';

  let {
    name,
    title,
    announcement = '',
    description = '',
    link = '',
    linkText = '',
    avatar = '',
    count = 0,
    learning = 0,
    wish,
    preview = false,
    extra
  }: {
    name: string;
    title: string;
    announcement?: string;
    description?: string;
    link?: string;
    linkText?: string;
    avatar?: string;
    count?: number;
    learning?: number;
    wish?: () => void;
    preview?: boolean;
    extra?: Snippet;
  } = $props();
  const live = $derived(/^https?:\/\//i.test(link));
  const alt = $derived(name + '头像');
</script>

<section class="hero" class:preview>
  <div class="inner" class:page-width={!preview}>
    <div class="min-w-0">
      {#if announcement}<p class="notice"><i aria-hidden="true"></i><span>{announcement}</span></p>{/if}
      <div class="heading">
        <h1 class:long={title.trim().length > 10}>{title}</h1>
        {#if !preview}
          <div class="badge" class:frame={!!avatar}>
            {#if avatar}<img src={avatar} width="64" height="64" {alt} />{:else}<Mark small />{/if}
          </div>
        {/if}
      </div>
      {#if description}<p class="tagline">{description}</p>{/if}
      {#if count}
        <p class="stats">
          <span><strong class="font-mono">{count}</strong> 首曲目</span>
          {#if learning}<span aria-hidden="true">·</span><span>
              <strong class="font-mono text-accent">{learning}</strong> 首学习中
            </span>{/if}
        </p>
      {/if}
      {#if live || wish || extra}
        <div class="actions">
          {#if live && preview}<span class="btn-primary">
              {linkText || '前往直播间'}<Icon name="arrow-up-right" size={14} />
            </span>
          {:else if live}<a
              class="btn-primary"
              href={link}
              target="_blank"
              rel="external noopener noreferrer"
            >
              {linkText || '前往直播间'}<Icon name="arrow-up-right" size={14} />
            </a>{/if}
          {#if wish && preview}<span class={live ? 'btn-link' : 'btn-primary'}>写下愿望</span>
          {:else if wish}<button type="button" class={live ? 'btn-link' : 'btn-primary'} onclick={wish}>
              写下愿望
            </button>{/if}
          {@render extra?.()}
        </div>
      {/if}
    </div>
    <div class="art">
      {#if avatar}<span class="frame portrait"><img src={avatar} width="196" height="196" {alt} /></span>
      {:else}<Mark />{/if}
    </div>
  </div>
</section>

<style>
  .hero {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    overflow-wrap: anywhere;
    background: var(--bg-hero);
    border-bottom: 1px solid var(--border-hairline);
  }
  .hero::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background: var(--pattern, none) right center / cover no-repeat;
    mask-image: linear-gradient(90deg, rgb(0 0 0 / 0.18), rgb(0 0 0 / 0.45) 36%, #000 70%);
  }
  .inner {
    display: grid;
    align-items: center;
    gap: 32px;
    padding-block: 32px;
  }
  .notice {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin-bottom: 12px;
    font-size: 12px;
    font-weight: 500;
    color: var(--accent);
  }
  .notice i {
    flex: none;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentColor;
    transform: translateY(-2px);
  }
  .heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
  h1 {
    min-width: 0;
    font-size: 40px;
    line-height: 1.2;
    letter-spacing: -0.025em;
  }
  h1.long {
    font-size: 34px;
  }
  .tagline {
    max-width: 32rem;
    margin-top: 14px;
    line-height: 1.625;
    color: var(--text-secondary);
  }
  .stats {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
    margin-top: 20px;
    font-size: 12px;
    color: var(--text-muted);
  }
  .stats strong {
    font-weight: 500;
    color: var(--text-primary);
  }
  .stats .text-accent {
    color: var(--accent);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px 24px;
    margin-top: 28px;
  }
  .badge {
    flex: none;
    margin-top: 8px;
  }
  .badge.frame {
    width: 64px;
    height: 64px;
    margin-top: 0;
    padding: 4px;
  }
  .frame {
    display: block;
    border: 1px solid var(--border-hairline);
    border-radius: 50%;
    background: var(--bg-surface);
  }
  .frame img {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    object-fit: cover;
  }
  .art {
    display: none;
    justify-content: flex-end;
  }
  .art :global(svg) {
    width: 100%;
    max-width: 360px;
  }
  .portrait {
    width: 168px;
    height: 168px;
    padding: 8px;
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.05);
  }
  .preview .inner {
    gap: 20px;
    padding: 24px 20px;
  }
  .preview h1 {
    font-size: 30px;
    line-height: 1.25;
  }
  .preview h1.long {
    font-size: 24px;
    line-height: 1.375;
  }
  .preview .art {
    display: flex;
  }
  .preview .art :global(svg) {
    max-width: 210px;
  }
  .preview .portrait {
    width: 126px;
    height: 126px;
  }
  @media (min-width: 640px) {
    .preview .inner {
      grid-template-columns: 7fr 5fr;
    }
  }
  @media (min-width: 768px) {
    .hero:not(.preview) .inner {
      grid-template-columns: 7fr 5fr;
      padding-block: 44px;
    }
    .hero:not(.preview) h1 {
      font-size: 62px;
      line-height: 1.16;
    }
    .hero:not(.preview) h1.long {
      font-size: 46px;
      line-height: 1.18;
    }
    .badge {
      display: none;
    }
    .art {
      display: flex;
    }
  }
  @media (min-width: 1024px) {
    .hero:not(.preview) .portrait {
      width: 196px;
      height: 196px;
    }
  }
  @media (max-width: 767px) {
    .hero::before {
      background-position: right top;
      mask-image: linear-gradient(180deg, rgb(0 0 0 / 0.85), rgb(0 0 0 / 0.35) 65%, rgb(0 0 0 / 0.18));
    }
  }
</style>
