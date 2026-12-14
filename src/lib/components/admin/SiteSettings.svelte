<script lang="ts">
  import { enhance } from '$app/forms';
  import { copyTextToClipboard } from '$lib/clipboard';
  import FermataMark from '$lib/components/identity/FermataMark.svelte';
  import Hero from '$lib/components/public/Hero.svelte';
  import ConfirmDialog from '$lib/components/ui/ConfirmDialog.svelte';
  import Dialog from '$lib/components/ui/Dialog.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Sheet from '$lib/components/ui/Sheet.svelte';
  import SongStatusBadge from '$lib/components/ui/SongStatus.svelte';
  import {
    COLOR_MODE_LIST,
    FONT_STYLE_LIST,
    RADIUS_STYLE_LIST,
    sanitizeCustomCss,
    THEME_PRESET_LIST
  } from '$lib/theme-presets';
  import { theme } from '$lib/theme.svelte';
  import { toast } from '$lib/toast.svelte';
  import type {
    DefaultColorMode,
    FontStyle,
    PublicSong,
    RadiusStyle,
    SiteSettings,
    SocialLink,
    ThemePreset,
    ThemeSharePayload
  } from '$lib/types';
  import {
    compressImageFile,
    isDefaultColorMode,
    isFontStyle,
    isRadiusStyle,
    isThemePreset
  } from '$lib/utils';

  let {
    settings,
    totalCount,
    learningCount,
    previewSongs = [],
    dirty = $bindable(false)
  }: {
    settings: SiteSettings;
    totalCount: number;
    learningCount: number;
    previewSongs?: PublicSong[];
    dirty?: boolean;
  } = $props();

  let siteName = $state('');
  let heroTitle = $state('');
  let tagline = $state('');
  let announcement = $state('');
  let streamUrl = $state('');
  let streamLabel = $state('前往直播间');
  let extraLinks = $state<SocialLink[]>([]);
  let copyPrefix = $state('');
  let avatarUrl = $state('');

  let avatarFileInputEl = $state<HTMLInputElement | null>(null);
  let avatarCompressedNote = $state('');

  let themePreset = $state<ThemePreset>('vermilion');
  let fontStyle = $state<FontStyle>('serif');
  let radiusStyle = $state<RadiusStyle>('balanced');
  let defaultColorMode = $state<DefaultColorMode>('system');
  let customCss = $state('');

  let avatarDataUrl = $state('');
  let clearAvatar = $state(false);
  let compressingAvatar = $state(false);
  let avatarSeq = 0;

  // Independent local preview dark mode so toggling preview never alters admin chrome or localStorage
  let previewDark = $state(false);
  let previewInitialized = false;
  let mobilePreviewOpen = $state(false);

  let saving = $state(false);
  let settingsError = $state('');
  let loadingDemo = $state(false);
  let resetting = $state(false);
  let confirmResetOpen = $state(false);
  let resetFormEl = $state<HTMLFormElement | null>(null);

  let importThemeOpen = $state(false);
  let importThemeText = $state('');
  let importThemeError = $state('');

  const FALLBACK_PREVIEW_SONGS: PublicSong[] = [
    {
      id: 'preview-1',
      title: '小半',
      artist: '陈粒',
      language: '中文',
      status: 'ready',
      tags: ['民谣', '抒情'],
      note: ''
    },
    {
      id: 'preview-2',
      title: '春を告げる',
      artist: 'yama',
      language: '日语',
      status: 'learning',
      tags: ['都市', 'R&B'],
      note: ''
    }
  ];

  const displayPreviewSongs = $derived(previewSongs.length > 0 ? previewSongs : FALLBACK_PREVIEW_SONGS);

  const normalizeLinksForCompare = (links: SocialLink[]): SocialLink[] =>
    links
      .map((l) => ({ label: l.label.trim(), url: l.url.trim() }))
      .filter((l) => l.label !== '' || l.url !== '');

  const cancelPendingAvatarCompression = () => {
    avatarSeq += 1;
    compressingAvatar = false;
  };

  const hydrateDraftFromSettings = (source: SiteSettings) => {
    cancelPendingAvatarCompression();
    siteName = source.siteName;
    heroTitle = source.heroTitle;
    tagline = source.tagline;
    announcement = source.announcement;
    streamUrl = source.streamUrl;
    streamLabel = source.streamLabel || '前往直播间';
    extraLinks = source.extraLinks.map((l) => ({ ...l }));
    copyPrefix = source.copyPrefix;
    avatarUrl = source.avatarUrl;
    themePreset = source.themePreset;
    fontStyle = source.fontStyle;
    radiusStyle = source.radiusStyle;
    defaultColorMode = source.defaultColorMode;
    customCss = source.customCss;

    avatarDataUrl = '';
    avatarCompressedNote = '';
    clearAvatar = false;
    settingsError = '';
  };

  $effect(() => {
    if (!previewInitialized) {
      previewDark = theme.isDark;
      previewInitialized = true;
    }
  });

  // Sync draft ONLY when persisted server settings actually change so unrelated catalog refreshes preserve drafts
  let syncedSettingsSnapshot = '';
  $effect(() => {
    const snapshot = JSON.stringify(settings);
    if (snapshot === syncedSettingsSnapshot) return;
    syncedSettingsSnapshot = snapshot;
    hydrateDraftFromSettings(settings);
  });

  const extraLinksJson = $derived(JSON.stringify(extraLinks));

  const livePreviewSettings = $derived<SiteSettings>({
    siteName: siteName.trim() || '延音室',
    heroTitle: heroTitle.trim() || '想听哪首？',
    tagline: tagline.trim(),
    announcement: announcement.trim(),
    streamUrl: streamUrl.trim(),
    streamLabel: streamLabel.trim() || '前往直播间',
    extraLinks: extraLinks.filter((l) => l.label.trim() && l.url.trim()),
    copyPrefix: copyPrefix.trim(),
    avatarUrl: clearAvatar ? '' : avatarDataUrl || avatarUrl.trim(),
    themePreset,
    fontStyle,
    radiusStyle,
    defaultColorMode,
    customCss
  });

  const hasUnsavedChanges = $derived.by(() => {
    if (avatarDataUrl !== '') return true;
    if (clearAvatar && settings.avatarUrl.trim() !== '') return true;
    if ((siteName.trim() || '延音室') !== (settings.siteName.trim() || '延音室')) return true;
    if (heroTitle.trim() !== settings.heroTitle.trim()) return true;
    if (tagline.trim() !== settings.tagline.trim()) return true;
    if (announcement.trim() !== settings.announcement.trim()) return true;
    if (streamUrl.trim() !== settings.streamUrl.trim()) return true;
    if ((streamLabel.trim() || '前往直播间') !== (settings.streamLabel.trim() || '前往直播间')) return true;
    if (copyPrefix.trim() !== settings.copyPrefix.trim()) return true;
    if (!clearAvatar && avatarUrl.trim() !== settings.avatarUrl.trim()) return true;
    if (themePreset !== settings.themePreset) return true;
    if (fontStyle !== settings.fontStyle) return true;
    if (radiusStyle !== settings.radiusStyle) return true;
    if (defaultColorMode !== settings.defaultColorMode) return true;
    if (sanitizeCustomCss(customCss) !== sanitizeCustomCss(settings.customCss)) return true;
    if (
      JSON.stringify(normalizeLinksForCompare(extraLinks)) !==
      JSON.stringify(normalizeLinksForCompare(settings.extraLinks))
    ) {
      return true;
    }
    return false;
  });

  $effect(() => {
    dirty = hasUnsavedChanges;
  });

  const addExtraLink = () => {
    if (extraLinks.length >= 4) return;
    extraLinks = [...extraLinks, { label: '', url: '' }];
  };

  const removeExtraLink = (index: number) => {
    extraLinks = extraLinks.filter((_, i) => i !== index);
  };

  const discardChanges = () => {
    hydrateDraftFromSettings(settings);
    if (avatarFileInputEl) avatarFileInputEl.value = '';
    toast.show('已撤销未保存的修改', 'info');
  };

  const exportThemeConfig = async () => {
    const payload: ThemeSharePayload = {
      version: 1,
      themePreset,
      fontStyle,
      radiusStyle,
      defaultColorMode,
      customCss: customCss.trim()
    };
    const json = JSON.stringify(payload, null, 2);
    const ok = await copyTextToClipboard(json);
    if (ok) {
      toast.success('已复制主题配置 JSON，可直接分享给其他主播');
    } else {
      importThemeText = json;
      importThemeError = '';
      importThemeOpen = true;
    }
  };

  const applyImportedTheme = () => {
    importThemeError = '';
    try {
      const parsed = JSON.parse(importThemeText) as Partial<ThemeSharePayload>;
      if (!parsed || typeof parsed !== 'object') throw new Error('格式无效');

      if (typeof parsed.themePreset === 'string' && isThemePreset(parsed.themePreset)) {
        themePreset = parsed.themePreset;
      }
      if (typeof parsed.fontStyle === 'string' && isFontStyle(parsed.fontStyle)) {
        fontStyle = parsed.fontStyle;
      }
      if (typeof parsed.radiusStyle === 'string' && isRadiusStyle(parsed.radiusStyle)) {
        radiusStyle = parsed.radiusStyle;
      }
      if (typeof parsed.defaultColorMode === 'string' && isDefaultColorMode(parsed.defaultColorMode)) {
        defaultColorMode = parsed.defaultColorMode;
      }
      if (typeof parsed.customCss === 'string') {
        customCss = parsed.customCss.slice(0, 8000);
      }

      importThemeOpen = false;
      importThemeText = '';
      toast.success('已载入主题配置到预览，点击底部「保存全部设置」生效');
    } catch {
      importThemeError = '无法解析主题配置 JSON，请确认粘贴内容完整。';
    }
  };

  const handleAvatarUpload = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const seq = ++avatarSeq;
    compressingAvatar = true;
    try {
      const res = await compressImageFile(file, { maxWidth: 512, maxHeight: 512, maxBytes: 140_000 });
      if (seq !== avatarSeq) return;
      avatarDataUrl = res.dataUrl;
      avatarCompressedNote = `已压缩 ${Math.round(res.bytes / 1024)} KB`;
      clearAvatar = false;
      toast.show(`头像已就绪（${Math.round(res.bytes / 1024)} KB），点击「保存全部设置」生效`, 'upload');
    } catch (err) {
      if (seq === avatarSeq) toast.error(err instanceof Error ? err.message : '头像处理失败');
    } finally {
      if (seq === avatarSeq) {
        compressingAvatar = false;
        input.value = '';
      }
    }
  };
</script>

{#snippet livePreviewCard()}
  <div class="mb-2.5 flex items-center justify-between text-xs text-[var(--text-muted)]">
    <span>公开首页实时预览</span>
    <button
      type="button"
      class="rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
      aria-pressed={previewDark}
      onclick={() => (previewDark = !previewDark)}
    >
      {previewDark ? '切换浅色预览' : '切换深色预览'}
    </button>
  </div>

  <div
    data-preview-mode={previewDark ? 'dark' : 'light'}
    data-preset={livePreviewSettings.themePreset}
    data-font={livePreviewSettings.fontStyle}
    data-radius={livePreviewSettings.radiusStyle}
    class="theme-canvas-surface overflow-hidden rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] text-[var(--text-primary)] transition-colors"
  >
    <!-- Mini Top Navigation Preview -->
    <div class="flex h-10 items-center justify-between border-b border-[var(--border-hairline)] px-5">
      <div class="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
        <FermataMark variant="nav" />
        <span>{livePreviewSettings.siteName}</span>
      </div>
      <div class="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
        <span>管理</span>
        <Icon name={previewDark ? 'sun' : 'moon'} size={12} />
      </div>
    </div>

    <Hero
      settings={livePreviewSettings}
      {totalCount}
      {learningCount}
      preview
    />

    <!-- Mini Tracklist Preview Strip (Uses streamer's actual public songs when available) -->
    <div class="px-5 py-4">
      <div class="flex items-center gap-5 border-b border-[var(--border-hairline)] pb-2 text-xs">
        <span class="relative pb-1 font-medium text-[var(--text-primary)]">
          全部
          <span class="absolute right-0 -bottom-[9px] left-0 h-[2px] bg-[var(--accent)]"></span>
        </span>
        <span class="text-[var(--text-secondary)]">中文</span>
        <span class="text-[var(--text-secondary)]">日语</span>
        <span class="text-[var(--text-secondary)]">英语</span>
      </div>

      <div class="divide-y divide-[var(--border-hairline)]">
        {#each displayPreviewSongs as song, idx (song.id)}
          <div class="flex items-center justify-between gap-3 py-3">
            <div class="flex min-w-0 items-baseline gap-3">
              <span
                class="font-mono-num text-[11px] {idx === 0 ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}"
              >
                {String(idx + 1).padStart(3, '0')}
              </span>
              <div class="min-w-0">
                <div class="truncate text-sm font-medium text-[var(--text-primary)]">{song.title}</div>
                <div class="truncate text-[11px] text-[var(--text-muted)]">
                  {song.tags.length > 0 ? song.tags.join(' · ') : song.artist || song.language}
                </div>
              </div>
            </div>
            <SongStatusBadge status={song.status} />
          </div>
        {/each}
      </div>
    </div>
  </div>
{/snippet}

<div class="grid items-start gap-8 lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)] lg:gap-10">
  <!-- Left Column: Clearly Grouped Settings + Dedicated Sticky Save Bar -->
  <div class="space-y-6 pb-4">
    <form
      method="POST"
      action="?/saveSettings"
      class="space-y-6"
      use:enhance={() => {
        saving = true;
        settingsError = '';
        return async ({ result, update }) => {
          try {
            if (result.type === 'success') {
              toast.success((result.data as { message?: string } | undefined)?.message ?? '页面设置已保存');
              syncedSettingsSnapshot = '';
              await update({ reset: false });
            } else if (result.type === 'failure') {
              settingsError = (result.data as { error?: string } | undefined)?.error ?? '保存失败';
            } else {
              await update();
            }
          } finally {
            saving = false;
          }
        };
      }}
    >
      <input type="hidden" name="avatarDataUrl" value={avatarDataUrl} />
      <input type="hidden" name="clearAvatar" value={clearAvatar ? '1' : '0'} />
      <input type="hidden" name="extraLinksJson" value={extraLinksJson} />
      <input type="hidden" name="themePreset" value={themePreset} />
      <input type="hidden" name="fontStyle" value={fontStyle} />
      <input type="hidden" name="radiusStyle" value={radiusStyle} />
      <input type="hidden" name="defaultColorMode" value={defaultColorMode} />

      <!-- Fieldset locks editable inputs while save POST + hydration completes so edits are never clobbered -->
      <fieldset disabled={saving} class="m-0 space-y-6 border-0 p-0">
        <!-- Card 1: Streamer Avatar -->
        <section
          id="avatar-upload-section"
          class="rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
        >
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center">
            <button
              type="button"
              onclick={() => avatarFileInputEl?.click()}
              disabled={compressingAvatar || saving}
              class="group relative h-[84px] w-[84px] shrink-0 overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1 transition-colors hover:border-[var(--accent)]"
              title="点击上传主播头像"
            >
              {#if livePreviewSettings.avatarUrl}
                <img
                  src={livePreviewSettings.avatarUrl}
                  alt="主播头像预览"
                  class="h-full w-full rounded-full object-cover"
                />
              {:else}
                <div
                  class="flex h-full w-full flex-col items-center justify-center rounded-full border border-dashed border-[var(--border-input)] text-[var(--text-muted)] group-hover:text-[var(--accent)]"
                >
                  <Icon name="plus" size={18} />
                  <span class="mt-0.5 text-[10px]">上传头像</span>
                </div>
              {/if}
            </button>

            <div class="min-w-0 flex-1 space-y-2.5">
              <div>
                <h3 class="font-display text-base font-medium text-[var(--text-primary)]">主播头像</h3>
                <p class="mt-0.5 text-xs text-[var(--text-secondary)]">
                  上传后替换主页右侧默认 Logo，未上传时展示默认延音记号。
                </p>
              </div>

              <div class="flex flex-wrap items-center gap-2.5">
                <input
                  bind:this={avatarFileInputEl}
                  type="file"
                  accept="image/*"
                  disabled={compressingAvatar || saving}
                  class="sr-only"
                  aria-label="上传主播头像"
                  onchange={handleAvatarUpload}
                />
                <button
                  type="button"
                  class="btn btn-secondary btn-sm"
                  disabled={compressingAvatar || saving}
                  data-loading={compressingAvatar}
                  onclick={() => avatarFileInputEl?.click()}
                >
                  <Icon name="import" size={14} />
                  <span>{livePreviewSettings.avatarUrl ? '更换头像' : '上传头像'}</span>
                </button>

                {#if livePreviewSettings.avatarUrl}
                  <button
                    type="button"
                    class="btn btn-ghost btn-sm text-[var(--text-muted)] hover:text-[var(--danger)]"
                    onclick={() => {
                      cancelPendingAvatarCompression();
                      avatarDataUrl = '';
                      avatarCompressedNote = '';
                      avatarUrl = '';
                      clearAvatar = true;
                    }}
                  >
                    恢复默认 Logo
                  </button>
                {/if}

                {#if avatarCompressedNote}
                  <span class="text-xs font-medium text-[var(--accent)]">{avatarCompressedNote}</span>
                {/if}
              </div>
            </div>
          </div>

          <div class="mt-4 border-t border-[var(--border-hairline)] pt-3.5">
            <label class="field">
              <span class="field-label">或粘贴头像链接（可选）</span>
              <input
                name="avatarUrl"
                bind:value={avatarUrl}
                oninput={() => {
                  cancelPendingAvatarCompression();
                  avatarDataUrl = '';
                  avatarCompressedNote = '';
                  clearAvatar = false;
                }}
                class="input h-9 text-xs"
                placeholder="https://..."
              />
            </label>
          </div>
        </section>

        <!-- Card 2: High-Contrast Curated Themes & Visual Style -->
        <section class="space-y-5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div>
            <h3 class="font-display text-base font-medium text-[var(--text-primary)]">主题与视觉风格</h3>
            <p class="mt-0.5 text-xs text-[var(--text-secondary)]">
              含 2 套纯净极简主题与 3 套非对称艺术画意主题，点击即可实时预览底纹、按钮与深浅色效果。
            </p>
          </div>

          <!-- 5 Distinct Theme Cards with Mini Page Swatch + Asymmetric Art Previews -->
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {#each THEME_PRESET_LIST as preset}
              {@const selected = themePreset === preset.id}
              <button
                type="button"
                onclick={() => (themePreset = preset.id)}
                aria-pressed={selected}
                class="group flex flex-col overflow-hidden rounded-[var(--radius-ctrl)] border text-left transition-all {selected
                  ? 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)]'
                  : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)]'}"
              >
                <div
                  class="relative w-full border-b p-2.5"
                  style="background-color: {preset.previewBg}; background-image: {preset.previewPattern}; background-size: {preset.previewPatternSize}; background-position: right center; background-repeat: no-repeat; border-color: {preset.previewBorder};"
                  aria-hidden="true"
                >
                  <div class="flex items-center justify-between py-1">
                    <div class="space-y-1">
                      <div class="h-1.5 w-10 rounded-full" style="background: {preset.previewText};"></div>
                      <div class="h-1 w-6 rounded-full opacity-45" style="background: {preset.previewText};"></div>
                    </div>
                    <span
                      class="h-4.5 w-4.5 rounded-full border"
                      style="background: {preset.previewSurface}; border-color: {preset.previewBorder};"
                    ></span>
                  </div>

                  <div class="mt-2.5 flex items-center justify-between gap-2">
                    <span class="h-2.5 w-8 rounded-[2px]" style="background: {preset.previewBtn};"></span>
                    <span
                      class="inline-flex items-center gap-0.5 rounded-full px-1 py-0.5"
                      style="background: {preset.previewDarkBg};"
                      title="深色模式配色"
                    >
                      <span class="h-1.5 w-1.5 rounded-full" style="background: {preset.previewDarkBtn};"></span>
                    </span>
                  </div>
                </div>

                <div class="flex items-center justify-between gap-2 bg-[var(--bg-surface)] px-3 py-2">
                  <div class="min-w-0">
                    <div class="truncate text-xs font-medium text-[var(--text-primary)]">{preset.name}</div>
                    <div class="truncate text-[10.5px] text-[var(--text-muted)]">{preset.mood}</div>
                  </div>
                  {#if selected}
                    <span class="shrink-0 text-[var(--accent)]" aria-hidden="true">
                      <Icon name="check" size={14} />
                    </span>
                  {/if}
                </div>
              </button>
            {/each}
          </div>

          <!-- Compact Segmented Controls for Typography / Radius / Default Mode -->
          <div class="grid gap-4 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-3">
            <div>
              <span class="field-label mb-1.5 block">标题字体</span>
              <div class="grid grid-cols-2 gap-1 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1">
                {#each FONT_STYLE_LIST as opt}
                  <button
                    type="button"
                    aria-pressed={fontStyle === opt.id}
                    onclick={() => (fontStyle = opt.id)}
                    class="rounded-[calc(var(--radius-ctrl)-2px)] px-2 py-1.5 text-center text-xs transition-colors {fontStyle === opt.id
                      ? 'bg-[var(--ink-bg)] font-medium text-[var(--ink-fg)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
                  >
                    {opt.label}
                  </button>
                {/each}
              </div>
            </div>

            <div>
              <span class="field-label mb-1.5 block">界面圆角</span>
              <div class="grid grid-cols-3 gap-1 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1">
                {#each RADIUS_STYLE_LIST as opt}
                  <button
                    type="button"
                    aria-pressed={radiusStyle === opt.id}
                    onclick={() => (radiusStyle = opt.id)}
                    class="rounded-[calc(var(--radius-ctrl)-2px)] px-1.5 py-1.5 text-center text-xs transition-colors {radiusStyle === opt.id
                      ? 'bg-[var(--ink-bg)] font-medium text-[var(--ink-fg)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
                  >
                    {opt.label}
                  </button>
                {/each}
              </div>
            </div>

            <div>
              <span class="field-label mb-1.5 block">默认明暗</span>
              <div class="grid grid-cols-3 gap-1 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1">
                {#each COLOR_MODE_LIST as opt}
                  <button
                    type="button"
                    aria-pressed={defaultColorMode === opt.id}
                    onclick={() => (defaultColorMode = opt.id)}
                    class="rounded-[calc(var(--radius-ctrl)-2px)] px-1 py-1.5 text-center text-[11px] transition-colors {defaultColorMode === opt.id
                      ? 'bg-[var(--ink-bg)] font-medium text-[var(--ink-fg)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}"
                  >
                    {opt.label}
                  </button>
                {/each}
              </div>
            </div>
          </div>
        </section>

        <!-- Card 3: Site Copy & Links -->
        <section class="space-y-4 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div>
            <h3 class="font-display text-base font-medium text-[var(--text-primary)]">站点文案与外链</h3>
            <p class="mt-0.5 text-xs text-[var(--text-secondary)]">设置主页标题、点歌提示、歌回公告及直播间入口。</p>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <label class="field">
              <span class="field-label">导航名称</span>
              <input name="siteName" bind:value={siteName} required maxlength="40" class="input" placeholder="延音室" />
            </label>

            <label class="field">
              <span class="field-label">首页主标题 *</span>
              <input name="heroTitle" bind:value={heroTitle} required maxlength="40" class="input" placeholder="想听哪首？" />
            </label>
          </div>

          <label class="field">
            <span class="field-label">简介与点歌提示</span>
            <input
              name="tagline"
              bind:value={tagline}
              maxlength="120"
              class="input"
              placeholder="点一下歌名，复制后发到直播间。"
            />
          </label>

          <div class="grid gap-4 sm:grid-cols-2">
            <label class="field">
              <span class="field-label">置顶歌回公告（可选）</span>
              <input
                name="announcement"
                bind:value={announcement}
                maxlength="140"
                class="input"
                placeholder="例如：周五晚 8 点歌回"
              />
            </label>

            <label class="field">
              <span class="field-label">点歌复制前缀（留空仅复制歌名）</span>
              <input name="copyPrefix" bind:value={copyPrefix} maxlength="20" class="input" placeholder="点歌" />
            </label>
          </div>

          <div class="grid gap-4 sm:grid-cols-[140px_minmax(0,1fr)]">
            <label class="field">
              <span class="field-label">主按钮文字</span>
              <input
                name="streamLabel"
                bind:value={streamLabel}
                maxlength="24"
                class="input"
                placeholder="前往直播间"
              />
            </label>

            <label class="field">
              <span class="field-label">直播间 / 主页链接（留空则隐藏）</span>
              <input
                name="streamUrl"
                bind:value={streamUrl}
                type="url"
                maxlength="260"
                class="input"
                placeholder="https://live.bilibili.com/..."
              />
            </label>
          </div>

          <!-- Secondary Social Links (Up to 4) -->
          <div class="space-y-2.5 border-t border-[var(--border-hairline)] pt-3.5">
            <div class="flex items-center justify-between">
              <span class="field-label">扩展外链（最多 4 个，如 B站主页 / 网易云 / 小红书 / 录播）</span>
              {#if extraLinks.length < 4}
                <button type="button" class="btn-link text-xs" onclick={addExtraLink}>+ 添加链接</button>
              {/if}
            </div>

            {#if extraLinks.length > 0}
              <div class="space-y-2">
                {#each extraLinks as link, idx (idx)}
                  <div class="grid grid-cols-[110px_minmax(0,1fr)_auto] items-center gap-2">
                    <input
                      bind:value={link.label}
                      maxlength="24"
                      aria-label="外链名称 {idx + 1}"
                      class="input h-9 text-xs"
                      placeholder="名称"
                    />
                    <input
                      bind:value={link.url}
                      type="url"
                      maxlength="260"
                      aria-label="外链地址 {idx + 1}"
                      class="input h-9 text-xs"
                      placeholder="https://..."
                    />
                    <button
                      type="button"
                      class="btn btn-ghost btn-icon h-9 w-9 text-[var(--text-muted)] hover:text-[var(--danger)]"
                      onclick={() => removeExtraLink(idx)}
                      aria-label="删除链接"
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                {/each}
              </div>
            {/if}
          </div>
        </section>

        <!-- Card 4: Collapsed Advanced Utilities (Clearly separated from global Save Action Bar) -->
        <details class="rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4">
          <summary class="flex cursor-pointer items-center justify-between text-xs font-medium text-[var(--text-secondary)] select-none hover:text-[var(--text-primary)]">
            <span>进阶工具（导入 / 导出配置 · 自定义 CSS）</span>
            <span class="text-[11px] font-normal text-[var(--text-muted)]">展开</span>
          </summary>

          <div class="mt-4 space-y-4 border-t border-[var(--border-hairline)] pt-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p class="text-xs font-medium text-[var(--text-primary)]">配置分享 / 迁移</p>
                <p class="text-[11px] text-[var(--text-muted)]">导入后将先应用到预览，点击下方「保存全部设置」正式生效。</p>
              </div>
              <div class="flex items-center gap-2">
                <button type="button" class="btn btn-secondary btn-sm" onclick={exportThemeConfig}>导出 JSON</button>
                <button
                  type="button"
                  class="btn btn-secondary btn-sm"
                  onclick={() => {
                    importThemeError = '';
                    importThemeOpen = true;
                  }}
                >
                  导入 JSON
                </button>
              </div>
            </div>

            <div class="space-y-1.5 border-t border-[var(--border-hairline)] pt-4">
              <label class="field">
                <span class="field-label">自定义 CSS（仅作用于公开歌单页，最多 8000 字）</span>
                <textarea
                  name="customCss"
                  bind:value={customCss}
                  maxlength="8000"
                  rows="4"
                  class="textarea font-mono-num text-xs"
                  placeholder="/* 示例：微调公开页局部排版或间距，不会影响后台管理页 */"
                ></textarea>
              </label>
            </div>
          </div>
        </details>
      </fieldset>

      <!-- Dedicated Sticky Global Save Bar (Decoupled from every section card; error appears right here) -->
      <div class="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 space-y-2 pt-2">
        {#if settingsError}
          <div class="alert alert-danger shadow-sm" role="alert">{settingsError}</div>
        {/if}

        <div
          class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-ctrl)] border bg-[var(--bg-surface)]/95 px-4 py-3 shadow-sm backdrop-blur-md transition-colors {hasUnsavedChanges
            ? 'border-[var(--accent)]'
            : 'border-[var(--border-hairline)]'}"
        >
          <div class="flex items-center gap-2 text-xs">
            {#if hasUnsavedChanges}
              <span class="h-2 w-2 rounded-full bg-[var(--accent)]" aria-hidden="true"></span>
              <span class="font-medium text-[var(--text-primary)]">有未保存的页面修改</span>
            {:else}
              <span class="text-[var(--success)]" aria-hidden="true">
                <Icon name="check" size={14} />
              </span>
              <span class="text-[var(--text-muted)]">页面设置已是最新</span>
            {/if}
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              class="btn btn-secondary btn-sm lg:hidden"
              onclick={() => (mobilePreviewOpen = true)}
            >
              预览效果
            </button>

            {#if hasUnsavedChanges}
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                disabled={saving || compressingAvatar}
                onclick={discardChanges}
              >
                撤销修改
              </button>
            {/if}

            <button
              type="submit"
              class="btn btn-primary btn-sm"
              disabled={!hasUnsavedChanges || saving || compressingAvatar}
              data-loading={saving}
            >
              保存全部设置
            </button>
          </div>
        </div>
      </div>
    </form>

    <!-- Physically Separated Maintenance & Danger Zone (Outside settings form) -->
    <section class="space-y-4 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
      <h3 class="font-display text-base font-medium text-[var(--text-primary)]">曲库维护</h3>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-sm text-[var(--text-primary)]">载入示例曲目</p>
          <p class="text-xs text-[var(--text-muted)]">向当前曲库补充 12 首不同语种的示例曲目（不重复写入）</p>
        </div>

        <form
          method="POST"
          action="?/loadDemo"
          use:enhance={() => {
            loadingDemo = true;
            return async ({ result, update }) => {
              loadingDemo = false;
              if (result.type === 'success') {
                toast.success((result.data as { message?: string } | undefined)?.message ?? '已载入示例');
                await update({ reset: false });
              } else if (result.type === 'failure') {
                toast.error((result.data as { error?: string } | undefined)?.error ?? '操作失败');
              } else {
                await update();
              }
            };
          }}
        >
          <button type="submit" class="btn btn-secondary btn-sm" disabled={loadingDemo} data-loading={loadingDemo}>
            载入示例歌单
          </button>
        </form>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
        <div>
          <p class="text-sm text-[var(--danger)]">清空全部数据</p>
          <p class="text-xs text-[var(--text-muted)]">清空所有曲目、愿望单、上传头像并恢复默认设置，不可撤销</p>
        </div>

        <button
          type="button"
          class="btn btn-danger btn-sm"
          disabled={resetting}
          data-loading={resetting}
          onclick={() => (confirmResetOpen = true)}
        >
          清空数据
        </button>
      </div>
    </section>

    <form
      bind:this={resetFormEl}
      method="POST"
      action="?/resetData"
      class="hidden"
      use:enhance={() => {
        resetting = true;
        return async ({ result, update }) => {
          resetting = false;
          if (result.type === 'success') {
            toast.success((result.data as { message?: string } | undefined)?.message ?? '已清空数据');
            syncedSettingsSnapshot = '';
            await update({ reset: false });
          } else if (result.type === 'failure') {
            toast.error((result.data as { error?: string } | undefined)?.error ?? '清空失败');
          } else {
            await update();
          }
        };
      }}
    ></form>
  </div>

  <!-- Right Column: Sticky Live WYSIWYG Public Preview (Desktop) -->
  <aside class="hidden lg:sticky lg:top-8 lg:block">
    {@render livePreviewCard()}
  </aside>
</div>

<!-- Mobile / Narrow Viewport Live Preview Sheet -->
<Sheet bind:open={mobilePreviewOpen} title="公开首页实时预览" description="即时查看当前草稿的配色、字体与头像效果">
  {@render livePreviewCard()}
</Sheet>

<!-- Theme JSON Share / Import Dialog -->
<Dialog
  bind:open={importThemeOpen}
  title="导入主题配置"
  description="粘贴其他主播分享的主题 JSON 配置，套用后可在右侧实时预览，点击「保存全部设置」生效。"
>
  {#if importThemeError}
    <div class="alert alert-danger mb-4">{importThemeError}</div>
  {/if}

  <textarea
    bind:value={importThemeText}
    rows="8"
    class="textarea font-mono-num text-xs"
    placeholder={'{\n  "version": 1,\n  "themePreset": "sage",\n  "fontStyle": "serif",\n  "radiusStyle": "balanced",\n  "defaultColorMode": "system"\n}'}
  ></textarea>

  <div class="mt-4 flex items-center justify-end gap-2.5">
    <button type="button" class="btn btn-secondary btn-sm" onclick={() => (importThemeOpen = false)}>取消</button>
    <button type="button" class="btn btn-primary btn-sm" onclick={applyImportedTheme}>应用到预览</button>
  </div>
</Dialog>

<ConfirmDialog
  bind:open={confirmResetOpen}
  title="确认清空全部曲目和愿望单？"
  description="所有歌曲、观众愿望单和上传的头像都将被永久清空，且无法撤销。"
  confirmLabel="确认清空"
  danger
  onConfirm={() => resetFormEl?.requestSubmit()}
/>
