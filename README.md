# Fermata Room · 延音室

为个人歌手、虚拟主播与直播歌回打造的极简出版物风格歌单与点歌愿望单网站。

基于 **SvelteKit 2 + Svelte 5 + Tailwind CSS 4 + Cloudflare Pages + Cloudflare D1** 构建，无需注册第三方数据库或对象存储（无需 Supabase / R2），只需 **1 个 D1 绑定 + 1 个管理员密码** 即可免费自部署上线。

---

## 核心特性

### 1. 极简出版物视觉与 5 套高区分度主题
- 内置 **5 套经 WCAG AA 对比度校验的主题**，全部针对浅色与深色模式独立调优：
  - **2 套纯净极简主题**：`宣纸朱砂`（温纸暖韵 · 朱红点缀）、`极简黑白`（纯白/纯黑画廊锐墨）
  - **3 套非对称艺术画意主题**：`青苔林间`（水墨枝叶疏影）、`晴空靛蓝`（流云潮汐与星轨）、`樱雾绯梅`（微风掠影与落樱梅枝），纹样采用原生矢量路径与左侧文字区可读性渐显遮罩，无机械网格平铺。
- 支持自定义 **标题字体**（典雅宋体 / 现代无衬线）、**界面圆角**（利落 / 均衡 / 圆润）、**访客默认明暗模式**。
- **纯净的主播头像位**：未上传时显示默认延音记号 Logo，上传主播头像后自动替换主页右侧 Logo；支持粘贴外链或本地上传（浏览器端 Canvas 自动压缩后存入 D1，经 `/api/assets/avatar` 带 `ETag` 缓存输出，无需对象存储）。
- **主题分享与进阶定制**：支持一键导出 / 导入主题配置 JSON 供主播间分享复用；支持可选自定义 CSS（**严格隔离于公开首页**，绝不注入登录页或管理后台，防止误写样式锁死后台）。

### 2. 轻量流畅的观众点歌体验（`/`）
- **高效点歌动线**：吸顶搜索工具栏、`/` 快捷键聚焦搜索、语种 Tab 切换（支持方向键无障碍导航）、状态/标签联动筛选、点一下歌名即一键复制点歌指令（支持自定义点歌前缀，浏览器限制剪贴板时自动提供手动复制弹窗）。
- **随机抽歌**：仅从当前筛选范围内的可唱曲目（或显式筛选「学习中」时）随机抽取，自动排除暂不开放曲目。
- **匿名愿望单**：观众可写下想听的歌名、歌手、语种与留言，内置 Cloudflare D1 原子限流防刷。

### 3. 专注高效的后台管理（`/admin`）
- **歌单一键导入（仅 `/admin` 后台启用，公开页完全不暴露）**：
  - 支持 **网易云音乐**（公开歌单链接/ID/单曲）、**QQ 音乐**（公开歌单链接/分享短链）及 **纯文本**（每行 `歌名 - 歌手`）批量解析；
  - 预览表支持逐行编辑、语种不确定提醒、与现有曲库及同批次自动去重，导入过程使用 D1 单事务批处理。
- **曲库批量管理**：按关键词、状态与公开性筛选、多选批量公开/隐藏/改状态/删除、单曲新增与编辑。
- **愿望单收件箱**：一键「接受并加入曲库（学习中）」、关联到曲库已有曲目、标记暂不采纳或删除（条件原子更新，防并发重复建歌）。
- **所见即所得「页面设置」**：清晰分组卡片 + 右侧独立深浅色实时预览（不干扰后台外观）+ 切换 Tab 保留草稿 + 独立吸底全局保存栏与一键撤销修改。

---

## 页面与路由结构

| 路径 | 说明 |
| :--- | :--- |
| `/` | 公开歌单首页（曲目浏览、筛选、一键复制点歌、随机抽歌、提交愿望） |
| `/admin/login` | 管理员登录页（基于 D1 原子限流保护，Cookie `HttpOnly` + HMAC 签名） |
| `/admin` | 后台管理（曲库管理、歌单导入、愿望单处理、页面设置与实时预览） |
| `/api/assets/avatar` | 主播上传头像的只读缓存接口（支持 `ETag` / `304 Not Modified`） |

---

## 本地开发

环境要求：**Node.js 22.19+**（满足 Wrangler 4 最低运行要求）。

```bash
git clone -b songlist_xt https://github.com/vtbs-infra/songlist-qk.git songlist_xt
cd songlist_xt
npm install
cp .dev.vars.example .dev.vars
```

编辑 `.dev.vars`，填入本地后台密码（例如 `ADMIN_PASSWORD=admin`），然后启动开发服务：

```bash
npm run dev
```

打开 `http://localhost:5173` 即可预览公开页，访问 `http://localhost:5173/admin/login` 登录后台。本地开发会自动使用 `wrangler.dev.jsonc` 驱动的本地 D1 模拟器，无需提前配置线上资源。

---

## 部署到 Cloudflare Pages + D1

### 方式一：Cloudflare Dashboard 关联 GitHub 自动部署（推荐）

仓库默认忽略 `wrangler.jsonc`（仅保留示例文件 `wrangler.example.jsonc`），以免覆盖你在 Cloudflare 控制台配置的数据库绑定。

1. Fork 或推送本仓库到你的 GitHub 账号。
2. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Storage & Databases → D1 SQL Database** → 创建新数据库（例如 `fermata-room-db`）。
3. 进入 **Workers & Pages → Create → Pages → Connect to Git**，选择你的仓库并填写构建参数：
   - **Framework preset**：`SvelteKit`（或 `None`）
   - **Build command**：`npm run build`
   - **Build output directory**：`.svelte-kit/cloudflare`
4. 进入该 Pages 项目的 **Settings**：
   - **Variables and Secrets**：添加 Secret 环境变量 `ADMIN_PASSWORD`（你的后台管理员密码）。
   - **Bindings**：添加 D1 Database 绑定，Variable name 必须填写 **`DB`**，并选择第 2 步创建的数据库。
5. 返回 **Deployments** 触发一次 **Retry deployment / 重新部署**，使环境变量与 D1 绑定在运行环境生效。
6. 上线后首次访问会自动建表初始化；登录 `/admin` 后可在「页面设置」底部一键载入 12 首示例曲目，或直接通过「导入歌单」导入你的网易云 / QQ 音乐 / 文本曲库。

### 方式二：Wrangler CLI 手动部署

```bash
# 1. 复制示例配置并填入你在 Cloudflare 创建的真实 database_id
cp wrangler.example.jsonc wrangler.jsonc
npx wrangler login
npx wrangler d1 create fermata-room-db

# 2. 可选：手动执行远程迁移（首次访问也会自动幂等初始化）
npm run db:migrate:remote

# 3. 构建并部署到 Cloudflare Pages
npm run deploy
```

> 部署完成后，请务必在 Cloudflare Pages 控制台 **Settings → Variables and Secrets** 中添加 `ADMIN_PASSWORD` Secret，并触发一次重新部署，使密码环境变量正式生效。

---

## 常用命令

| 命令 | 说明 |
| :--- | :--- |
| `npm run dev` | 启动本地 SvelteKit 开发服务（连接本地 D1 模拟） |
| `npm run check` | 运行 `svelte-kit sync` 与 TypeScript / Svelte 5 类型检查 |
| `npm run build` | 执行 Cloudflare Pages 生产构建（输出至 `.svelte-kit/cloudflare`） |
| `npm run preview` | 使用 Wrangler Pages 本地运行已构建的生产产物 |
| `npm run deploy` | 构建并通过 Wrangler 部署至 Cloudflare Pages |
| `npm run db:migrate:local` | 对本地 D1 模拟器执行 `migrations/0001_init.sql` |
| `npm run db:migrate:remote` | 对线上 D1 数据库执行 `migrations/0001_init.sql` |

---

## 环境变量说明

| 变量名 | 必填 | 说明 |
| :--- | :---: | :--- |
| `ADMIN_PASSWORD` | 是 | 后台管理员登录密码（生产环境请设置为高强度随机密码，勿提交到仓库） |
| `SESSION_SECRET` | 否 | 独立的 Session Cookie 签名密钥（留空时自动由 `ADMIN_PASSWORD` 派生） |

---

## 常见问题

- **生产环境提示「尚未绑定 Cloudflare D1 数据库」？**
  请检查 Cloudflare Pages 项目的 **Settings → Bindings** 中是否添加了变量名为 `DB` 的 D1 绑定，并在保存绑定后重新部署一次。
- **网易云 / QQ 音乐导入失败怎么办？**
  请确认歌单设为「公开」且可匿名访问；若音乐平台临时接口限制，可直接复制曲目文本（每行 `歌名 - 歌手`）切换到「纯文本粘贴」导入，效果同样干净。
- **自定义 CSS 写错会导致后台打不开吗？**
  不会。自定义 CSS 仅在公开首页 `/` 注入，`/admin` 与 `/admin/login` 完全隔离，随时可回后台修改或清空。

---

## 开源协议

本项目采用 [The Parity Public License 7.0.0](./LICENSE)（`Parity-7.0.0`）协议开源。使用或基于本项目二次开发时请遵守协议中的源码公开与声明保留条款。
