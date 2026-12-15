<script lang="ts">
  import { untrack, onDestroy } from 'svelte';
  import { refreshAll } from '$app/navigation';
  import { themes, modes, corners, titles } from '#lib/domain/options';
  import { cleanSettings, themeNames, type Settings } from '#lib/domain/settings';
  import { pointText } from '#lib/domain/catalog';
  import { compressAvatar } from '#lib/domain/avatar';
  import Mark from './Mark.svelte';

  let { initial, welcome, finish }: { initial: Settings; welcome: boolean; finish: () => void } =
    $props();
  let saved = $state.raw(untrack(() => initial));
  let form = $state(untrack(() => ({ ...initial })));
  let uploading = $state(false);
  let busy = $state(false);
  let status = $state('');
  let problem = $state('');
  let avatar = $state.raw<Blob>();
  let local = $state('');
  let input: HTMLInputElement;
  let dark = $state<boolean>();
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
    <span class="font-mono text-accent text-sm">02 / 03</span>
    <h2 class="mt-1">给歌单选个样式</h2>
    <p class="mt-1 text-secondary">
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
  <fieldset disabled={busy || uploading} class="grid gap-5 min-w-0">
    <section class="card flex flex-wrap items-center gap-5">
      <div class="portrait">
        {#if photo}<img src={photo} alt="当前头像" />{:else}<Mark small />{/if}
      </div>
      <div class="min-w-0">
        <h2>主播头像</h2>
        <p class="text-sm text-muted mt-1">居中裁成方形，自动压缩至 64 KiB 以内。</p>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label="选择头像"
          hidden
          bind:this={input}
          onchange={select}
        />
        <div class="flex gap-4 mt-3">
          <button type="button" class="outline" onclick={() => input.click()}>
            {uploading ? '正在压缩…' : photo ? '更换头像' : '＋ 上传头像'}
          </button>
          {#if photo}<button
              type="button"
              class="text-muted"
              onclick={() => {
                resetPhoto();
                form.avatar = null;
                problem = '';
              }}
            >
              移除
            </button>{/if}
        </div>
        {#if avatar}<p class="text-muted mt-2 text-xs">
            {avatar.type.split('/')[1].toUpperCase()} · {(avatar.size / 1024).toFixed(1)} KiB
          </p>{/if}
      </div>
    </section>
    <section class="card">
      <h2>主题与视觉风格</h2>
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
            <span class="flex justify-between px-3 py-2">
              {themeNames[theme]}
              {#if form.theme === theme}<span class="text-accent">✓</span>{/if}
            </span>
          </button>
        {/each}
      </div>
      <div class="controls mt-6">
        <label>
          标题字体<select bind:value={form.font}>
            {#each titles as font (font)}<option value={font}>
                {font === 'sans' ? '现代无衬线' : '典雅宋体'}
              </option>{/each}
          </select>
        </label>
        <label>
          界面圆角<select bind:value={form.corners}>
            {#each corners as corner, i (corner)}<option value={corner}>
                {['利落', '均衡', '圆润'][i]}
              </option>{/each}
          </select>
        </label>
        <label>
          默认明暗<select bind:value={form.mode} onchange={() => (dark = undefined)}>
            {#each modes as mode, i (mode)}<option value={mode}>
                {['跟随系统', '浅色', '深色'][i]}
              </option>{/each}
          </select>
        </label>
      </div>
    </section>
    {#if !welcome}
      <section class="card grid gap-4">
        <h2>站点文案与链接</h2>
        <div class="grid gap-4 sm:grid-cols-2">
          <label>站名 *<input required bind:value={form.name} /></label>
          <label>主标题 *<input required bind:value={form.title} /></label>
        </div>
        <label>
          简介<textarea rows="2" bind:value={form.description} placeholder="点一下歌名，复制后发到直播间"
          ></textarea>
        </label>
        <label>公告<input bind:value={form.announcement} placeholder="例如每周五晚 8 点歌回" /></label>
        <label>
          直播间链接<input
            type="url"
            bind:value={form.link}
            placeholder="https://&emsp;留空时隐藏按钮"
          />
        </label>
        <label>直播间按钮文字<input bind:value={form.linkText} required={!!form.link} /></label>
      </section>
      <section class="card grid gap-3">
        <h2>愿望单</h2>
        <label class="flex flex-row justify-between items-center gap-4">
          接收观众愿望<input type="checkbox" bind:checked={form.wishes} />
        </label>
        <p class="text-secondary text-sm">关闭后隐藏所有许愿入口，已收到的愿望仍可在后台处理。</p>
      </section>
      <section class="card grid gap-3">
        <h2>点歌模板</h2>
        <label>复制到剪贴板的文字<input required bind:value={form.template} /></label>
        <p class="text-sm text-secondary">必须包含 {'{歌名}'}，可加 {'{原唱}'} 和 {'{版本}'}。</p>
        <p class="example">示例&emsp;{sample}</p>
      </section>
    {/if}
  </fieldset>
  <aside>
    <div class="flex items-center justify-between mb-3">
      <span class="text-muted text-sm">公开首页实时预览</span>
      <button type="button" class="text-accent text-sm" onclick={() => (dark = !isDark)}>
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
      <div class="flex items-center gap-2 px-5 py-3"><Mark small /><strong>{form.name}</strong></div>
      <div class="hero">
        <div>
          {#if form.announcement}<p class="text-accent mb-2">●&emsp;{form.announcement}</p>{/if}
          <h2>{form.title}</h2>
          <p class="text-secondary mt-2">{form.description || '这里会收录可以点唱的歌曲。'}</p>
          <div class="mt-4 flex flex-wrap items-center gap-3">
            {#if form.link}<span class="primary">{form.linkText} ↗</span>{/if}
            {#if form.wishes}<span class="text-accent text-sm">写下愿望</span>{/if}
          </div>
        </div>
        {#if photo}<img src={photo} alt="头像预览" />{:else}<Mark />{/if}
      </div>
      <div class="px-5 py-4 text-secondary">
        <span class="text-accent">全部</span>&emsp;国语&emsp;日语
        <div class="border-t border-hairline mt-3 pt-3 flex justify-between">
          <strong>小半</strong><span>陈粒</span><span>可唱</span>
        </div>
      </div>
    </div>
  </aside>
  <div class="save">
    {#if problem}<p role="alert">{problem}</p>{/if}
    <div class="flex items-center justify-between flex-wrap gap-3">
      <span class="text-secondary text-sm" role="status">
        {changed ? '有未保存的修改' : status || '设置已保存'}
      </span>
      <div class="flex gap-4">
        {#if changed}<button type="button" disabled={busy || uploading} onclick={undo}>
            撤销修改
          </button>{/if}
        <button class="primary" disabled={busy || uploading || (!changed && !welcome)}>
          {busy ? '保存中…' : welcome ? (changed ? '保存并继续' : '使用默认样式') : '保存全部设置'}
        </button>
      </div>
    </div>
  </div>
</form>

<style>
  form {
    display: grid;
    grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr);
    gap: 20px 36px;
    align-items: start;
  }
  .card {
    padding: clamp(18px, 2vw, 26px);
  }
  h2 {
    font-size: 20px;
  }
  .portrait {
    display: grid;
    place-items: center;
    width: 82px;
    height: 82px;
    border-radius: 50%;
    background: var(--bg-canvas);
    border: 1px dashed var(--border-input);
  }
  img {
    width: 100%;
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: 50%;
  }
  .swatches,
  .controls {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }
  .swatch {
    overflow: hidden;
    border: 1px solid var(--border-hairline);
    border-radius: var(--control);
    font-size: 14px;
    text-align: left;
  }
  .swatch[aria-pressed='true'] {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .theme-sample {
    --pattern: none;
    --glow: none;
    color: var(--text-primary);
    background: var(--bg-canvas);
  }
  .swatch-art,
  .hero {
    background:
      var(--pattern, none) right center/cover no-repeat,
      var(--bg-hero);
  }
  .swatch-art {
    display: block;
    position: relative;
    padding: 15px;
    height: 70px;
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
  select,
  input,
  textarea {
    min-width: 0;
  }
  aside {
    position: sticky;
    top: 86px;
  }
  .preview {
    border: 1px solid var(--border-hairline);
    border-radius: var(--control);
    overflow: hidden;
    overflow-wrap: anywhere;
    font-size: 14px;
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
  .hero {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 27%;
    align-items: center;
    gap: 14px;
    padding: 32px 20px;
    border-block: 1px solid var(--border-hairline);
  }
  .hero h2 {
    font-size: clamp(24px, 2.2vw, 32px);
  }
  .hero img {
    border: 4px solid var(--bg-surface);
  }
  .hero .primary {
    font-size: 13px;
    min-height: 34px;
    padding: 6px 12px;
  }
  .save {
    position: sticky;
    bottom: 12px;
    grid-column: 1;
    box-shadow: var(--shadow-dialog);
    border: 1px solid var(--border-hairline);
    background: var(--bg-surface);
    padding: 14px 18px;
    border-radius: var(--panel);
  }
  .save p {
    margin-bottom: 10px;
  }
  .example {
    padding: 12px;
    background: var(--bg-canvas);
    border-radius: var(--control);
    overflow-wrap: anywhere;
  }
  @media (max-width: 900px) {
    form {
      grid-template-columns: minmax(0, 1fr);
    }
    aside {
      position: static;
    }
    .controls {
      grid-template-columns: 1fr 1fr;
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
