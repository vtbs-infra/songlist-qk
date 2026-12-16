<script lang="ts">
  import { untrack, onDestroy } from 'svelte';
  import { refreshAll } from '$app/navigation';
  import { themes, modes, corners, titles } from '#lib/domain/options';
  import { cleanSettings, themeNames, type Settings } from '#lib/domain/settings';
  import { pointText } from '#lib/domain/catalog';
  import { compressAvatar } from '#lib/domain/avatar';
  import Mark from './Mark.svelte';
  import Hero from './Hero.svelte';
  import Icon from './Icon.svelte';
  import Card from './Card.svelte';
  import CardHead from './CardHead.svelte';

  let { initial, welcome, finish }: { initial: Settings; welcome: boolean; finish: () => void } =
    $props();
  let saved = $state.raw(untrack(() => initial));
  let form = $state(untrack(() => ({ ...initial })));
  // The preview can show serif titles even when the site uses sans.
  $effect(() => {
    if (form.font === 'serif') void import('../styles/serif.css');
  });
  let uploading = $state(false);
  let busy = $state(false);
  let status = $state('');
  let problem = $state('');
  let avatar = $state.raw<Blob>();
  let local = $state('');
  let input: HTMLInputElement;
  let dark = $state<boolean>();
  const moods = {
    vermilion: '极简 · 温纸朱红',
    mono: '极简 · 纯白锐墨',
    sage: '墨韵枝叶 · 林影',
    indigo: '流云潮汐 · 星轨',
    plum: '落樱掠影 · 梅枝'
  };
  const samples = [
    ['小半', '抒情 · 民谣', '可唱'],
    ['群青', '流行 · 节奏', '学习中']
  ];
  const photo = $derived(local || (form.avatar ? '/avatar/' + form.avatar : ''));
  const changed = $derived(!!avatar || JSON.stringify(saved) !== JSON.stringify(form));
  const isDark = $derived(
    dark ??
      (form.mode === 'dark' ||
        (form.mode === 'system' && window.matchMedia('(prefers-color-scheme:dark)').matches))
  );
  const sample = $derived(
    pointText(
      { title: '小半', artist: '陈粒', version: '现场版', language: 'zh', tags: [], status: 'ready' },
      form.template
    )
  );
  function resetPhoto() {
    if (local) URL.revokeObjectURL(local);
    local = '';
    avatar = undefined;
  }
  onDestroy(() => {
    if (local) URL.revokeObjectURL(local);
  });
  function undo() {
    resetPhoto();
    form = { ...saved };
    status = problem = '';
    dark = undefined;
  }
  async function select() {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    uploading = true;
    problem = status = '';
    try {
      const blob = await compressAvatar(file);
      resetPhoto();
      avatar = blob;
      local = URL.createObjectURL(blob);
    } catch (e) {
      problem = (e as Error).message;
    } finally {
      uploading = false;
    }
  }
  async function save() {
    if (uploading || busy) return;
    if (!changed && welcome) {
      finish();
      return;
    }
    busy = true;
    problem = status = '';
    try {
      const body = new FormData();
      body.set('settings', JSON.stringify(cleanSettings(form)));
      if (avatar) body.set('avatar', avatar, 'avatar');
      const res = await fetch('/api/admin/settings', { method: 'POST', body });
      if (res.status === 401) {
        location.replace('/admin');
        return;
      }
      const value = (await res.json()) as Settings & { message?: string };
      if (!res.ok) throw new Error(value.message || '保存失败，请重试');
      saved = value;
      undo();
      status = '已保存，公开首页已更新';
      await refreshAll();
      if (welcome) finish();
    } catch (e) {
      problem = (e as Error).message;
    } finally {
      busy = false;
    }
  }
</script>

{#if welcome}
  <div class="intro mb-6">
    <span class="font-mono text-accent text-xs">02 / 03</span>
    <h3 class="mt-1 text-xl">给歌单选个样式</h3>
    <p class="mt-1 text-secondary text-sm">
      站名和管理员密码已设置。可以先用默认样式，稍后在「页面设置」中修改。
    </p>
  </div>
{/if}
<form
  onsubmit={(e) => {
    e.preventDefault();
    void save();
  }}
  oninput={() => (status = '')}
>
  <fieldset disabled={busy || uploading} class="grid gap-6 min-w-0">
    <Card class="flex flex-wrap items-center gap-5">
      <button
        type="button"
        class="portrait"
        aria-label={photo ? '更换头像' : '上传头像'}
        onclick={() => input.click()}
      >
        {#if photo}<img src={photo} alt="当前头像" />{:else}<Icon name="plus" size={18} /><span>
            上传头像
          </span>{/if}
      </button>
      <div class="min-w-0 flex-1">
        <CardHead
          title="主播头像"
          note="替换首页右侧的默认图形。居中裁成方形，自动压缩至 64 KiB 以内。"
        />
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label="选择头像"
          hidden
          bind:this={input}
          onchange={select}
        />
        <div class="flex flex-wrap items-center gap-2.5 mt-3">
          <button type="button" class="btn-secondary btn-sm" onclick={() => input.click()}>
            <Icon name="upload" size={14} />{uploading ? '正在压缩…' : photo ? '更换头像' : '上传头像'}
          </button>
          {#if photo}<button
              type="button"
              class="btn-ghost btn-sm remove"
              onclick={() => {
                resetPhoto();
                form.avatar = null;
                problem = '';
              }}
            >
              移除
            </button>{/if}
          {#if avatar}<span class="text-accent text-xs font-medium">
              {avatar.type.split('/')[1].toUpperCase()} · {(avatar.size / 1024).toFixed(1)} KiB
            </span>{/if}
        </div>
      </div>
    </Card>
    <Card>
      <CardHead title="主题与视觉风格" note="点击即可在右侧预览底纹、按钮和深浅色效果。" />
      <div class="swatches mt-5">
        {#each themes as theme (theme)}
          <button
            type="button"
            class="swatch"
            aria-pressed={form.theme === theme}
            onclick={() => (form.theme = theme)}
          >
            <span class="theme-sample swatch-art" data-theme={theme} data-mode="light">
              <i></i><b></b>
            </span>
            <span class="flex items-center justify-between gap-2 px-3 py-2">
              <span class="min-w-0">
                <span class="block truncate text-xs font-medium text-primary">{themeNames[theme]}</span>
                <span class="block truncate text-muted mood">{moods[theme]}</span>
              </span>
              {#if form.theme === theme}<Icon name="check" size={14} class="text-accent shrink-0" />{/if}
            </span>
          </button>
        {/each}
      </div>
      <div class="controls mt-5 pt-4 border-t border-hairline">
        <div>
          <span class="field">标题字体</span>
          <div class="segments" role="group" aria-label="标题字体">
            {#each titles as font (font)}<button
                type="button"
                aria-pressed={form.font === font}
                onclick={() => (form.font = font)}
              >
                {font === 'sans' ? '现代无衬线' : '典雅宋体'}
              </button>{/each}
          </div>
        </div>
        <div>
          <span class="field">界面圆角</span>
          <div class="segments" role="group" aria-label="界面圆角">
            {#each corners as corner, i (corner)}<button
                type="button"
                aria-pressed={form.corners === corner}
                onclick={() => (form.corners = corner)}
              >
                {['利落', '均衡', '圆润'][i]}
              </button>{/each}
          </div>
        </div>
        <div>
          <span class="field">默认明暗</span>
          <div class="segments" role="group" aria-label="默认明暗">
            {#each modes as mode, i (mode)}<button
                type="button"
                aria-pressed={form.mode === mode}
                onclick={() => {
                  form.mode = mode;
                  dark = undefined;
                }}
              >
                {['跟随系统', '浅色', '深色'][i]}
              </button>{/each}
          </div>
        </div>
      </div>
    </Card>
    {#if !welcome}
      <Card class="grid gap-4">
        <CardHead title="站点文案与链接" note="设置首页标题、简介、公告和直播间入口。" />
        <div class="grid gap-4 sm:grid-cols-2">
          <label>站名 *<input required bind:value={form.name} /></label>
          <label>主标题 *<input required bind:value={form.title} /></label>
        </div>
        <label>
          简介<textarea rows="2" bind:value={form.description} placeholder="点一下歌名，复制后发到直播间"
          ></textarea>
        </label>
        <label>公告<input bind:value={form.announcement} placeholder="例如每周五晚 8 点歌回" /></label>
        <div class="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <label>
            直播间链接<input
              type="url"
              bind:value={form.link}
              placeholder="https://&emsp;留空时隐藏按钮"
            />
          </label>
          <label>按钮文字<input bind:value={form.linkText} required={!!form.link} /></label>
        </div>
      </Card>
      <Card class="flex items-center justify-between gap-4">
        <CardHead
          title="愿望单"
          note="开启后观众可以写下想听的歌。关闭后隐藏所有许愿入口，已收到的愿望仍可在后台处理。"
        />
        <input type="checkbox" aria-label="接收观众愿望" bind:checked={form.wishes} />
      </Card>
      <Card class="grid gap-4">
        <CardHead title="点歌模板" note="观众点击复制时写入剪贴板的文字。" />
        <label>模板<input required bind:value={form.template} /></label>
        <p class="text-xs text-secondary">必须包含 {'{歌名}'}，可加 {'{原唱}'} 和 {'{版本}'}。</p>
        <p class="example">示例&emsp;{sample}</p>
      </Card>
    {/if}
  </fieldset>
  <aside>
    <div class="flex items-center justify-between mb-2.5 text-xs text-muted">
      <span>公开首页实时预览</span>
      <button type="button" class="toggle" aria-pressed={isDark} onclick={() => (dark = !isDark)}>
        切换{isDark ? '浅色' : '深色'}预览
      </button>
    </div>
    <div
      class="theme-sample preview"
      data-theme={form.theme}
      data-mode={isDark ? 'dark' : 'light'}
      data-font={form.font}
      data-corners={form.corners}
    >
      <div class="flex items-center justify-between h-10 px-5 border-b border-hairline text-xs">
        <span class="flex items-center gap-2 font-medium min-w-0">
          <Mark small /><span class="truncate">
            {form.name}
          </span>
        </span>
        <Icon name={isDark ? 'sun' : 'moon'} size={12} class="text-muted shrink-0" />
      </div>
      <Hero
        preview
        name={form.name}
        title={form.title}
        announcement={form.announcement}
        description={form.description || '这里会收录可以点唱的歌曲。'}
        link={form.link}
        linkText={form.linkText}
        avatar={photo}
        wish={form.wishes ? () => {} : undefined}
      />
      <div class="px-5 py-4">
        <div class="flex gap-5 pb-2 border-b border-hairline text-xs text-secondary">
          <span class="current">全部</span><span>国语</span><span>日语</span>
        </div>
        {#each samples as [title, tags, state], i (title)}
          <div
            class="flex items-center justify-between gap-3 py-3 border-b border-hairline last:border-0"
          >
            <div class="flex items-baseline gap-3 min-w-0">
              <span class="font-mono number" class:text-accent={!i}>
                {String(i + 1).padStart(3, '0')}
              </span>
              <span class="min-w-0">
                <span class="block truncate text-sm font-medium">{title}</span>
                <span class="block truncate text-muted number">{tags}</span>
              </span>
            </div>
            <span class="text-xs" class:text-accent={state === '学习中'}>{state}</span>
          </div>
        {/each}
      </div>
    </div>
  </aside>
  <div class="save">
    {#if problem}<p role="alert">{problem}</p>{/if}
    <div class="flex items-center justify-between flex-wrap gap-3">
      <span class="text-secondary text-xs flex items-center gap-1.5" role="status">
        {#if !changed}<Icon name="check" size={13} />{/if}{changed
          ? '有未保存的修改'
          : status || '设置已保存'}
      </span>
      <div class="flex gap-2.5">
        {#if changed}<button
            type="button"
            class="btn-ghost btn-sm"
            disabled={busy || uploading}
            onclick={undo}
          >
            撤销修改
          </button>{/if}
        <button class="btn-primary btn-sm" disabled={busy || uploading || (!changed && !welcome)}>
          {busy ? '保存中…' : welcome ? (changed ? '保存并继续' : '使用默认样式') : '保存全部设置'}
        </button>
      </div>
    </div>
  </div>
</form>

<style>
  .segments {
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    gap: 4px;
    padding: 4px;
    border: 1px solid var(--border-hairline);
    border-radius: var(--control);
    background: var(--bg-canvas);
  }
  .segments button {
    padding: 6px 4px;
    border-radius: max(0px, var(--control) - 2px);
    font-size: 12px;
    color: var(--text-secondary);
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }
  .segments button:hover {
    color: var(--text-primary);
  }
  .segments button[aria-pressed='true'] {
    background: var(--ink-bg);
    color: var(--ink-fg);
    font-weight: 500;
  }
  form {
    display: grid;
    grid-template-columns: minmax(0, 1.04fr) minmax(0, 0.96fr);
    gap: 24px 40px;
    align-items: start;
  }
  .portrait {
    display: grid;
    place-content: center;
    justify-items: center;
    flex: none;
    width: 84px;
    height: 84px;
    padding: 4px;
    border: 1px solid var(--border-hairline);
    border-radius: 50%;
    background: var(--bg-canvas);
    color: var(--text-muted);
    font-size: 10px;
    transition:
      border-color 120ms ease,
      color 120ms ease;
  }
  .portrait:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
  img {
    width: 100%;
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: 50%;
  }
  .remove:hover {
    color: var(--danger);
  }
  .swatches {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }
  .controls {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
  }
  .field {
    display: block;
    margin-bottom: 6px;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .swatch {
    overflow: hidden;
    border: 1px solid var(--border-hairline);
    border-radius: var(--control);
    text-align: left;
    transition:
      border-color 120ms ease,
      box-shadow 120ms ease;
  }
  .swatch:hover {
    border-color: var(--border-strong);
  }
  .swatch[aria-pressed='true'] {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent-soft);
  }
  .mood {
    font-size: 10.5px;
  }
  .theme-sample {
    --pattern: none;
    --glow: none;
    color: var(--text-primary);
    background: var(--bg-canvas);
  }
  .swatch-art {
    display: block;
    position: relative;
    height: 70px;
    padding: 15px;
    border-bottom: 1px solid var(--border-hairline);
    background:
      var(--pattern, none) right center/cover no-repeat,
      var(--bg-hero);
  }
  .swatch-art i,
  .swatch-art b {
    display: block;
    width: 40%;
    height: 6px;
    background: var(--text-primary);
    border-radius: 3px;
  }
  .swatch-art b {
    margin-top: 15px;
    background: var(--ink-bg);
    width: 25%;
    height: 12px;
    border-radius: 2px;
  }
  .swatch-art:after {
    content: '';
    position: absolute;
    right: 10%;
    bottom: 19%;
    border-radius: 50%;
    width: 9px;
    height: 9px;
    background: var(--accent);
  }
  label,
  input,
  textarea {
    min-width: 0;
  }
  aside {
    position: sticky;
    top: 76px;
  }
  .toggle {
    padding: 4px 10px;
    border: 1px solid var(--border-hairline);
    border-radius: var(--control);
    background: var(--bg-surface);
    font-size: 11px;
    color: var(--text-secondary);
    transition: color 120ms ease;
  }
  .toggle:hover {
    color: var(--text-primary);
  }
  .preview {
    border: 1px solid var(--border-hairline);
    border-radius: var(--control);
    overflow: hidden;
    overflow-wrap: anywhere;
    --control: 6px;
    --title: 'Newsreader Variable', 'Noto Serif SC', serif;
  }
  .preview[data-font='sans'] {
    --title: var(--body);
  }
  .preview[data-corners='sharp'] {
    --control: 2px;
  }
  .preview[data-corners='soft'] {
    --control: 12px;
  }
  .current {
    position: relative;
    font-weight: 500;
    color: var(--text-primary);
  }
  .current::after {
    content: '';
    position: absolute;
    inset: auto 0 -9px;
    height: 2px;
    background: var(--accent);
  }
  .number {
    font-size: 11px;
  }
  .save {
    position: sticky;
    bottom: 12px;
    grid-column: 1;
    padding: 12px 16px;
    border: 1px solid var(--border-hairline);
    border-radius: var(--control);
    background: var(--bg-surface);
    box-shadow: var(--shadow-dialog);
  }
  .save p {
    margin-bottom: 10px;
  }
  .example {
    padding: 10px 12px;
    border-radius: var(--control);
    background: var(--bg-canvas);
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  @media (max-width: 900px) {
    form {
      grid-template-columns: minmax(0, 1fr);
    }
    aside {
      position: static;
    }
  }
  @media (max-width: 520px) {
    .swatches {
      grid-template-columns: 1fr 1fr;
    }
    .controls {
      grid-template-columns: 1fr;
    }
    .save {
      bottom: 4px;
    }
  }
</style>
