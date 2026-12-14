<script lang="ts">
  let {
    variant = 'nav',
    class: className = ''
  }: {
    variant?: 'nav' | 'accent' | 'hero';
    class?: string;
  } = $props();
</script>

{#if variant === 'hero'}
  <!-- Oversized calligraphic musical fermata engraving with extended horizon hairline -->
  <svg
    viewBox="0 0 360 176"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    class="h-auto w-full select-none {className}"
    aria-hidden="true"
  >
    <!-- Calligraphic tapered fermata arch (filled engraving geometry for organic stroke modulation) -->
    <path
      d="M44 126C56 62 110 24 180 24C250 24 304 62 316 126C316.7 129.6 312.6 131.5 310.7 128.4C293 90 247 46 180 46C113 46 67 90 49.3 128.4C47.4 131.5 43.3 129.6 44 126Z"
      fill="var(--text-primary)"
    />
    <!-- Vermilion focal point -->
    <circle cx="180" cy="116" r="14" fill="var(--accent)" />
    <!-- Fine editorial baseline extending cleanly outward -->
    <line x1="8" y1="154" x2="352" y2="154" stroke="var(--border-hairline)" stroke-width="1" />
  </svg>
{:else if variant === 'accent'}
  <svg
    width="26"
    height="19"
    viewBox="0 0 32 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    class="shrink-0 {className}"
    aria-hidden="true"
  >
    <path
      d="M3 18.5C4.8 9.2 10.1 4.5 16 4.5C21.9 4.5 27.2 9.2 29 18.5C29.2 19.3 28.1 19.7 27.7 19C25.3 13 21.2 7.8 16 7.8C10.8 7.8 6.7 13 4.3 19C3.9 19.7 2.8 19.3 3 18.5Z"
      fill="var(--text-primary)"
    />
    <circle cx="16" cy="17.2" r="2.7" fill="var(--accent)" />
  </svg>
{:else}
  <svg
    width="25"
    height="19"
    viewBox="0 0 32 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    class="shrink-0 {className}"
    aria-hidden="true"
  >
    <path
      d="M3 18.5C4.8 9.2 10.1 4.5 16 4.5C21.9 4.5 27.2 9.2 29 18.5C29.2 19.3 28.1 19.7 27.7 19C25.3 13 21.2 7.8 16 7.8C10.8 7.8 6.7 13 4.3 19C3.9 19.7 2.8 19.3 3 18.5Z"
      fill="var(--text-primary)"
    />
    <circle cx="16" cy="17.2" r="2.6" fill="var(--accent)" />
  </svg>
{/if}
