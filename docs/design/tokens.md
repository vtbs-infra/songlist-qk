# 设计数值

从 `songlist_xt` 分支（提交 `fd0b44d`）的 `src/app.css` 提取，可以直接采用。实现时把颜色注册进 Tailwind `@theme`，组件里写 `bg-surface`、`text-primary` 这类工具类，不写 `[var(--…)]`。

## 字体

| 用途 | 字体 | 说明 |
|---|---|---|
| 标题（典雅宋体，默认） | Newsreader → Noto Serif SC → 系统宋体 | 西文用 Newsreader，中文用 Noto Serif SC。中文字体文件大，必须按 unicode-range 分片，只下载页面用到的分片。 |
| 标题（现代无衬线） | 同正文 | 部署者在设置里选。 |
| 正文 | Source Sans 3 → PingFang SC、HarmonyOS Sans SC、Hiragino Sans GB、Noto Sans SC、Microsoft YaHei → sans-serif | 中文用系统字体，不下载。 |
| 序号和数字 | IBM Plex Mono → 系统等宽 | 只用于序号、计数和时间。 |

字体文件自托管，作为静态资源发布（不调用 Worker），`font-display: swap`。不从 Google Fonts 加载：大陆打不开，而且那个样式表会阻塞首次渲染。

正文字号 15px，行高 1.6。标题字距 0.01em，`text-wrap: balance`。

## 圆角

| 档位 | 控件 | 弹窗和抽屉 | 图片 |
|---|---|---|---|
| 利落 `sharp` | 2px | 4px | 0 |
| 均衡 `balanced`（默认） | 6px | 12px | 2px |
| 圆润 `soft` | 12px | 18px | 10px |

## 版式

- 内容最大宽度 1080px，左右留白 20px，屏幕宽度 ≥768px 时为 32px。
- 手机和桌面的分界在 768px：小于它时，曲库用卡片列表和底部抽屉筛选；否则用表格和行内筛选。
- 页头吸顶，背景用 `--bg-sticky`（半透明底色）。
- 尊重 `prefers-reduced-motion`：开启时关闭动画和过渡。
- 键盘焦点用 2px `--accent` 描边，偏移 3px。

## 对比度

2026-12-15 用脚本核对过以下 7 组，5 套主题的浅色和深色全部达到 WCAG AA：正文、次要文字、弱化文字分别配页面底色；弱化文字配 `--bg-subtle`；主按钮文字配按钮底色；强调色配页面底色（以上要求 4.5:1）；输入框边框配卡片底色（要求 3:1）。

标题区纹样压在文字下方，算不出确定数值，改动纹样后要在真机上人工看一遍。M1 把上述 7 组检查写成单元测试，以后改色或新增主题时自动核对。

## 图形

- [`assets/mark.svg`](assets/mark.svg)：未上传头像时，标题区右侧显示的大图形（延音记号）。
- [`assets/mark-small.svg`](assets/mark-small.svg)：页头站名左侧的小图形。
- [`assets/favicon.svg`](assets/favicon.svg)：默认网站图标。

图形中的颜色按注释换成对应的颜色变量，随主题变化。

## 主题配色

5 套主题按设置页中的顺序列出。每套都分浅色和深色。宣纸朱砂和极简黑白没有纹样，其余三套在标题区叠一层 SVG 纹样，页面底色上再叠一层渐晕。

### 宣纸朱砂（`vermilion`）

| 变量 | 浅色 | 深色 |
|---|---|---|
| `--bg-canvas` | `#f6f0e4` | `#1a1512` |
| `--bg-surface` | `#fffcf6` | `#231c18` |
| `--bg-subtle` | `#eae0ce` | `#302620` |
| `--bg-sticky` | `rgb(246 240 228 / 0.94)` | `rgb(26 21 18 / 0.94)` |
| `--border-hairline` | `#d8cbb8` | `#44372f` |
| `--border-input` | `#948270` | `#7d6a5d` |
| `--border-strong` | `#8e7d69` | `#8d786a` |
| `--text-primary` | `#231b15` | `#f6eee4` |
| `--text-secondary` | `#594b3e` | `#cbbca9` |
| `--text-muted` | `#67584a` | `#aa9a87` |
| `--ink-bg` | `#a63222` | `#ee7e63` |
| `--ink-fg` | `#fffcf6` | `#1a100c` |
| `--ink-hover` | `#8c2719` | `#f59780` |
| `--accent` | `#a63222` | `#f4947a` |
| `--accent-soft` | `#f3dad3` | `#46261d` |
| `--bg-hero` | `linear-gradient(135deg, #f6f0e4 0%, #f1e3ce 100%)` | `linear-gradient(135deg, #1a1512 0%, #2a1c17 100%)` |

无纹样。

### 极简黑白（`mono`）

| 变量 | 浅色 | 深色 |
|---|---|---|
| `--bg-canvas` | `#ffffff` | `#0a0a0b` |
| `--bg-surface` | `#f7f7f7` | `#141416` |
| `--bg-subtle` | `#ececec` | `#202023` |
| `--bg-sticky` | `rgb(255 255 255 / 0.94)` | `rgb(10 10 11 / 0.94)` |
| `--border-hairline` | `#dcdcdc` | `#2d2d31` |
| `--border-input` | `#767676` | `#6e6e78` |
| `--border-strong` | `#737373` | `#787880` |
| `--text-primary` | `#111111` | `#fafafa` |
| `--text-secondary` | `#4d4d4d` | `#c2c2c7` |
| `--text-muted` | `#616161` | `#9a9aa1` |
| `--ink-bg` | `#111111` | `#f5f5f5` |
| `--ink-fg` | `#ffffff` | `#0a0a0b` |
| `--ink-hover` | `#2b2b2b` | `#dcdce0` |
| `--accent` | `#111111` | `#f0f0f0` |
| `--accent-soft` | `#e6e6e6` | `#2a2a2e` |
| `--bg-hero` | `linear-gradient(180deg, #ffffff 0%, #f4f4f5 100%)` | `linear-gradient(180deg, #0a0a0b 0%, #151518 100%)` |

无纹样。

### 青苔林间（`sage`）

| 变量 | 浅色 | 深色 |
|---|---|---|
| `--bg-canvas` | `#e7f0e9` | `#0f1a15` |
| `--bg-surface` | `#f6fbf7` | `#16241d` |
| `--bg-subtle` | `#d5e5da` | `#1f3228` |
| `--bg-sticky` | `rgb(231 240 233 / 0.94)` | `rgb(15 26 21 / 0.94)` |
| `--border-hairline` | `#bfd4c6` | `#2d4539` |
| `--border-input` | `#6a8976` | `#608571` |
| `--border-strong` | `#6d8a78` | `#6a8d7b` |
| `--text-primary` | `#13261d` | `#e9f5ee` |
| `--text-secondary` | `#3b5949` | `#b4cebe` |
| `--text-muted` | `#435e4c` | `#8fae9c` |
| `--ink-bg` | `#1b5e41` | `#64d19d` |
| `--ink-fg` | `#f7fcf9` | `#0b1c14` |
| `--ink-hover` | `#134932` | `#82dfb2` |
| `--accent` | `#1b5e41` | `#73dca9` |
| `--accent-soft` | `#cce5d8` | `#1b3d2e` |
| `--bg-hero` | `linear-gradient(135deg, #e7f0e9 0%, #d4e7db 100%)` | `linear-gradient(135deg, #0f1a15 0%, #152b21 100%)` |

标题区纹样：[浅色](../../src/lib/styles/patterns/hero-sage-light.svg) · [深色](../../src/lib/styles/patterns/hero-sage-dark.svg)，`background-size: cover`，靠右居中，不平铺。页面底色叠加的渐晕：

- 浅色：`radial-gradient(ellipse 46% 34% at 92% 18%, rgb(134 196 160 / 0.22), transparent 72%), radial-gradient(ellipse 42% 32% at 6% 84%, rgb(156 207 176 / 0.2), transparent 72%)`
- 深色：`radial-gradient(ellipse 46% 34% at 92% 18%, rgb(54 148 104 / 0.16), transparent 72%), radial-gradient(ellipse 42% 32% at 6% 84%, rgb(41 118 82 / 0.14), transparent 72%)`

### 晴空靛蓝（`indigo`）

| 变量 | 浅色 | 深色 |
|---|---|---|
| `--bg-canvas` | `#e7effa` | `#0e1524` |
| `--bg-surface` | `#f7faff` | `#151f33` |
| `--bg-subtle` | `#d5e2f5` | `#1e2b45` |
| `--bg-sticky` | `rgb(231 239 250 / 0.94)` | `rgb(14 21 36 / 0.94)` |
| `--border-hairline` | `#bfd0ea` | `#2c3c5c` |
| `--border-input` | `#687fa6` | `#627aa6` |
| `--border-strong` | `#6b82ab` | `#6d83ad` |
| `--text-primary` | `#121f38` | `#ebf1fc` |
| `--text-secondary` | `#3b4e73` | `#b6c6e3` |
| `--text-muted` | `#475b80` | `#8fa3c7` |
| `--ink-bg` | `#1f4fa3` | `#72a8ff` |
| `--ink-fg` | `#f8fbff` | `#0a1426` |
| `--ink-hover` | `#173e82` | `#90bbff` |
| `--accent` | `#1f4fa3` | `#85b5ff` |
| `--accent-soft` | `#cde0fb` | `#1b3159` |
| `--bg-hero` | `linear-gradient(135deg, #e7effa 0%, #d4e4fa 100%)` | `linear-gradient(135deg, #0e1524 0%, #152544 100%)` |

标题区纹样：[浅色](../../src/lib/styles/patterns/hero-indigo-light.svg) · [深色](../../src/lib/styles/patterns/hero-indigo-dark.svg)，`background-size: cover`，靠右居中，不平铺。页面底色叠加的渐晕：

- 浅色：`radial-gradient(ellipse 46% 34% at 92% 16%, rgb(132 178 242 / 0.24), transparent 72%), radial-gradient(ellipse 42% 32% at 6% 84%, rgb(160 194 246 / 0.2), transparent 72%)`
- 深色：`radial-gradient(ellipse 46% 34% at 92% 16%, rgb(68 124 224 / 0.17), transparent 72%), radial-gradient(ellipse 42% 32% at 6% 84%, rgb(48 96 184 / 0.14), transparent 72%)`

### 樱雾绯梅（`plum`）

| 变量 | 浅色 | 深色 |
|---|---|---|
| `--bg-canvas` | `#faecf0` | `#1e1118` |
| `--bg-surface` | `#fff8fa` | `#291821` |
| `--bg-subtle` | `#f1d9e2` | `#38212d` |
| `--bg-sticky` | `rgb(250 236 240 / 0.94)` | `rgb(30 17 24 / 0.94)` |
| `--border-hairline` | `#e3c3cf` | `#4d3140` |
| `--border-input` | `#996e80` | `#92687e` |
| `--border-strong` | `#9e7384` | `#9b7287` |
| `--text-primary` | `#2d1520` | `#faedf3` |
| `--text-secondary` | `#664151` | `#d9bac8` |
| `--text-muted` | `#764f60` | `#b893a4` |
| `--ink-bg` | `#9e2a5b` | `#f082ae` |
| `--ink-fg` | `#fff8fa` | `#200c15` |
| `--ink-hover` | `#801f48` | `#f59ec1` |
| `--accent` | `#9e2a5b` | `#f597bd` |
| `--accent-soft` | `#f6d3e1` | `#4d2236` |
| `--bg-hero` | `linear-gradient(135deg, #faecf0 0%, #f5d8e3 100%)` | `linear-gradient(135deg, #1e1118 0%, #341928 100%)` |

标题区纹样：[浅色](../../src/lib/styles/patterns/hero-plum-light.svg) · [深色](../../src/lib/styles/patterns/hero-plum-dark.svg)，`background-size: cover`，靠右居中，不平铺。页面底色叠加的渐晕：

- 浅色：`radial-gradient(ellipse 46% 34% at 92% 18%, rgb(235 156 186 / 0.24), transparent 72%), radial-gradient(ellipse 42% 32% at 6% 84%, rgb(242 184 206 / 0.22), transparent 72%)`
- 深色：`radial-gradient(ellipse 46% 34% at 92% 18%, rgb(186 72 122 / 0.17), transparent 72%), radial-gradient(ellipse 42% 32% at 6% 84%, rgb(146 52 94 / 0.14), transparent 72%)`

### 各主题共用

| 变量 | 浅色 | 深色 |
|---|---|---|
| `--success` | `#256347` | `#8ed1a8` |
| `--success-soft` | `#dff0e7` | `#1d3528` |
| `--danger` | `#a81c40` | `#ff99b2` |
| `--danger-soft` | `#f8dfe6` | `#47202b` |
| `--shadow-dialog` | `0 24px 64px -24px rgb(33 31 28 / 0.24), 0 2px 8px rgb(33 31 28 / 0.06)` | `0 28px 72px -20px rgb(0 0 0 / 0.65), 0 0 0 1px rgb(245 240 231 / 0.06)` |
