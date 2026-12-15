# M1 部署与升级验收

后续复测见 [v1 浏览器验收](v1-browser.md)。下文记录本阶段的测试范围。

2026-12-15 · **M1 底座技术验证记录。** 部署按钮与自动构建、定时同步、隔离升级分组验证。所有标签只存在于演练源，正式仓库没有发布。后文保留各阶段的原始结果与限制。

## v1.0.3 结项验证

| 验证 | 结果 |
|---|---|
| 定时任务 | 12 月 15 日 13:02（新加坡时间），[首装副本定时执行](https://github.com/QKIsaac/songlist-qk-m1-install/actions/runs/49467813102)成功。当时最新版本为 v1.0.2，定时运行时间可能延迟。 |
| 发布与写回 | [公开演练源 v1.0.3](https://github.com/zclkkk/songlist-qk-m1-source/tree/7852f9462c17a6ea2f1af1ba5438de233bd51fb8)发布后，手动触发[私有副本的调用工作流](https://github.com/zclkkk/songlist-qk-m1-actions/actions/runs/49499272026)，写回 [1b370f1](https://github.com/zclkkk/songlist-qk-m1-actions/commit/1b370f127138426f2a537915699bb9f3c688c318)。基线版本与完整 SHA 匹配，调用文件保留，除 `.github` 和基线外逐文件一致。 |
| 构建 | 原工作区、演练源、私有副本的 `npm run verify` 均通过。独立副本加一份未登记 SQL 后，构建以 `Migration file count mismatch` 中止，未进入部署。 |
| 浏览器 | 该轮未独立核对真实浏览器首屏和网络请求。 |
| 绑定与升级 | 私有副本的构建产物经 CLI 部署至 `songlist-qk-m1-arch`，仅实验副本增加请求标记和管理访问限制。用版本 API 核对前后绑定同一 D1。在上版隔离预览内准备带会话的 v5 测试数据，新版后台识别 1.0.3、已安装的 update.yml 与待迁移状态。错误密码后仍为 v5，原密码登录升级至 v6，再次登录保持 v6。公开设置和快照内容未变，全量退出后新旧三个会话均返回 401。 |

**验证边界。** 首装副本的自动构建曾在 v1.0.1 和 v1.0.2 实测成功。v1.0.3 的写回与 CLI 部署验证使用私有副本，未强制更新另一账号的首装站。v1.0.3 没有新增数据库版本，测试使用模拟 v5 数据验证已有迁移。第一次部署后 CLI 输出解析中断，通过版本 API 核实实际版本后用上版预览重建了测试数据。没有更改原仓库的 `main` 或当时的开发分支。

上线前在目标账号复核 GitHub 预填、无基线新副本、实际绑定 ID、自动构建失败时旧版本可用性，以及移动端交互。这里只验证过本地失败不会进入部署，没有主动破坏线上自动构建。两个 M0 测试站仍配置兼容部署命令，保留兼容脚本。

## v1.0.2 可复用工作流

部署按钮首装不再依赖复制工作流。新站在后台输入部署仓库地址，确认上游写权限后，一次性提交[调用模板](../../ops/update.yml)到 `.github/workflows/update.yml`。已有完整旧版 sync.yml 的演练副本则原地替换文件内容。上游始终以 `@main` 提供同步逻辑，应用版本仍根据稳定标签选择。

| 验证 | 结果 |
|---|---|
| 初次调用 | 私有副本安装 12 行调用文件后，[推送触发的任务](https://github.com/zclkkk/songlist-qk-m1-actions/actions/runs/49411566815)成功调用公开演练源的 `3f2e960`，已有基线为 v1.0.1。 |
| 上游变更与写权限 | 调用文件不变，演练源增加版本检查日志并发布 [v1.0.2](https://github.com/zclkkk/songlist-qk-m1-source/tree/81e2ced166039228d02a70bf95db266e23e383c9)。[手动触发任务](https://github.com/zclkkk/songlist-qk-m1-actions/actions/runs/49412270898)解析到新提交 `81e2ced`，日志显示新检查逻辑。使用调用方的 `contents: write` 权限，自动向私有副本 main 推送 `8224507`。没有额外传递 Secret。 |
| 文件比对 | 新基线的标签、完整 SHA 与源一致。除 `.github` 和 `.songlist-upstream` 外逐文件一致，调用文件没有变更。 |
| 无重复写入 | [再次执行](https://github.com/zclkkk/songlist-qk-m1-actions/actions/runs/49412444031)返回 `Already current`，副本仍停在 `8224507`。 |
| 引导和兼容性 | 上游开发版、演练源与使用旧文件名的模拟安装版通过 verify。14 个单测通过。测试覆盖预填参数与手动复制内容一致、拒绝错误地址、管理页根据调用文件显示对应状态。副本不执行上游专用的同步脚本单测。 |

### 旧版首装副本原地切换

06:48，负责人将原 `.github/workflows/sync.yml` 的内容替换为调用模板，保留原路径。[文件提交](https://github.com/QKIsaac/songlist-qk-m1-install/commit/304706f0c82757b9c05d0fa3624a7ddc8bc0b2fe)通过 push [自动触发跨仓库任务](https://github.com/QKIsaac/songlist-qk-m1-install/actions/runs/49412639341)，引用演练源 main 的 `81e2ced`。17 秒后生成[版本升级提交](https://github.com/QKIsaac/songlist-qk-m1-install/commit/e357cd166fda2a4257f6b5401542074eb2979cea)，基线更新至 v1.0.2。与源标签相比，仅保留副本包名、独立基线、短调用文件和不引入上游 CI 这四处预期差异。无需手动运行 Actions。

[替换文件的构建](https://github.com/QKIsaac/songlist-qk-m1-install/runs/152092175531)成功时，站点仍提供旧版客户端。06:50:37，[版本升级提交的构建](https://github.com/QKIsaac/songlist-qk-m1-install/runs/152093107626)成功。随后从在线首页定位客户端入口及管理页模块，管理页 JavaScript 与本地模拟安装版逐字节一致，站名摘要与首装时一致。此次通过无凭据请求核验发布产物，没有代替用户在真实浏览器中登录和操作引导。

当时待验的是 GitHub 网页预填、定时触发和无基线的新副本首次写回。定时执行的后续结果见本页 v1.0.3 记录。以上记录仅代表演练仓库。正式上游的 main 发布可复用工作流前，不能用于生产。

## 部署按钮实测

**本轮首装没有自动建立同步基线。** [公开副本的初始提交](https://github.com/QKIsaac/songlist-qk-m1-install/commit/ce12a7e3ab53dab543f77211a9512cade66cfc8b) 位于 main，独立于演练源。与[源 v1.0.0](https://github.com/zclkkk/songlist-qk-m1-source/tree/ad3637b5be07a2540a38bdfb101a2f5179ad3bdb) 逐文件对比，只有三处差异。副本没有 `.github/workflows/ci.yml` 和 `.github/workflows/sync.yml`，package.json 的 name 被改为副本名。工作流数量为 0，没有 Actions 运行记录，也没有 `.songlist-upstream`。等待定时任务无法补回缺失的工作流。仅记录这次部署结果，不能推断所有部署入口都相同。

首装首页显示已初始化的空歌单，管理页显示登录表单，均为 200。匿名访问 `/api/admin/session` 返回 401，`/api/catalog` 返回空数组，v1.0.0 尚无 `/api/site`。现有 CLI 账号不可见首装 Worker 和 D1，尚未独立核实绑定、数据库版本或构建命令。

用首装副本的浅克隆，仅在临时仓库恢复源标签的原始 sync.yml。通过本地 Git 传输运行同一工作流，先建立 v1.0.0 基线，再应用 v1.0.1。副本名保留，没有引入上游 CI。除包名、基线和 CI 外，文件与目标完全一致，干净安装后 verify 通过。此项记录解释了 v1.0.2 改为一次性引导的原因。

## v1.0.0 → v1.0.1 原流程

本次先手动恢复同步文件，再用 GitHub 的 Run workflow 触发升级。同步提交后，Cloudflare 自动构建并发布。该流程没有验证 schedule 触发。以下均为新加坡时间。

| 时间 | 副本变更 | 结果 |
|---|---|---|
| 03:59 | [补回原始 sync.yml](https://github.com/QKIsaac/songlist-qk-m1-install/commit/d1ff7045f6f496bfc9976692a670534135fbacae) | 文件与 v1.0.0 完全一致。[push 触发同步](https://github.com/QKIsaac/songlist-qk-m1-install/actions/runs/49379234580)和[构建](https://github.com/QKIsaac/songlist-qk-m1-install/runs/151973775466)成功。 |
| 03:59 | [自动生成基线](https://github.com/QKIsaac/songlist-qk-m1-install/commit/6263625062404af9ebce083d97d64bf28b77f02d) | 标签 v1.0.0、完整 SHA 与演练源一致。[构建成功](https://github.com/QKIsaac/songlist-qk-m1-install/runs/151974758903)。 |
| 04:01 | [手动触发同步](https://github.com/QKIsaac/songlist-qk-m1-install/actions/runs/49379606085) | 工作流自动推送[升级提交](https://github.com/QKIsaac/songlist-qk-m1-install/commit/86a7c83e3b61835eb0aa17b8c788ff330531095c)。[Workers Builds](https://github.com/QKIsaac/songlist-qk-m1-install/runs/151975504687) 于 04:02 报告成功。 |
| 06:18 | 无凭据 HTTP 检查 | 首页已经是静态框架，引用的 16 个 JS 和 CSS 文件均为 200 且类型正确。站点信息只返回预期的 8 个公开字段，站名与升级前的摘要相符。管理页仍为登录态入口，匿名访问 dashboard 重定向至登录页，管理会话 API 返回 401，曲库仍为空。 |

升级后的基线指向 [v1.0.1](https://github.com/zclkkk/songlist-qk-m1-source/tree/8359b0a91dc5d450c19e5dbaee5c3e76304fde90)，完整 SHA 为 `8359b0a91dc5d450c19e5dbaee5c3e76304fde90`。实际副本相对源标签仅有三处预期差异，新增基线文件、未引入上游 CI、保留安装时的包名。直接调用演练版的公开版本查询得到 v1.0.1。站名一致不足以单独证明 D1 ID 没有变化。

## 升级期间的密码重设

该轮未独立确认重设密码后后台显示的数据库版本。06:33 再次匿名检查，站名与升级前一致，曲库仍为空，管理页显示登录表单，初始化入口已关闭，管理会话接口返回 401。未读取线上密码、会话或 D1 内容。

重设密码的提交也会执行待处理的迁移。线上没有取得重设前的迁移记录数，无法判定第六次迁移的准确执行时点。原密码跨版本登录、旧会话撤销及 D1 ID 连续性仍须分别验收。下次带迁移的版本升级应保留现有管理员，先核对升级前的数据库版本，再用同一密码登录。

## 其他验证

- 公开演练源已发布 v1.0.0，对应提交 `ad3637b5be07a2540a38bdfb101a2f5179ad3bdb`。首装使用 SSR 版和 v5 数据库。隔离私有副本在 main 首次推送后自动生成 .songlist-upstream，内容与源标签和完整 SHA 一致，上游 CI 正确跳过。手动再运行同步成功，副本 HEAD 保持不变。
- 从实际私有副本的浅克隆出发，使用本地 Git 传输演练 v1.0.1。此版包含数据库 v6 和静态首页，除基线外全部文件与目标一致，干净安装后 verify 通过。演练源发布该标签后，隔离私有副本也通过 workflow_dispatch 成功更新到相同 SHA。
- [冷启动实验](m1-cold-start.md)的两个独立 Worker 经 CLI 连续发布，均核对了最新版本的 DB ID 与各自首个版本相同。这个结果仅覆盖 CLI，无法代替部署按钮、Workers Builds 和定时同步的验收。

## 已验证的本地结果

- 专项回归在 v5 先移除管理员，打开重设页后仍为 v5。提交新密码后升至 v6，站名、主题和非空快照保留，旧会话与旧密码均失效。新密码再次登录成功，迁移记录数不变。
- Node 24.22.1，`npm run verify` 通过。类型检查零错误、零警告。ESLint、Prettier、14 个 Vitest 用例及兼容部署脚本单测通过。对比度覆盖 5 套主题、两种明暗、7 组配色。
- 使用生产构建与一次性 Miniflare D1。空库前台和登录页读取不建表。8 次并发初始化恰有一次成功。重复初始化、错误来源、错误密码、限流、会话到期、退出、撤销、重设和权限检查通过。未操作真实用户数据。
- v2、v3、v4 测试库升级后保留已有快照。v5 带管理员和快照，错误密码不迁移，正确登录升至 v6。校验和异常时停止创建新会话。模拟 DDL 冲突后可继续读取旧快照，修复后再次提交成功。
- 本轮开发版预检显示 Worker gzip 119.42 KiB。逐文件 gzip 总量为服务端 JS 130.3 KiB、前端静态资源 112.7 KiB。本项目先设 256 和 160 KiB 两个回归阈值，静态字体单独发布。构建产物已检查，不含压测路由、临时表、实验标记或旧密码绑定。
- 本地 Git 模拟同步包含自动生成基线、无变化、稳定标签、忽略预发布、保留本地设置、排除上游 CI、工作流变更及冲突停止。另用完整源码演练包在 file 协议下完成 v1.0.0 → v1.0.1 同步，除基线文件外与目标版本逐文件一致。初始版本构建和集成通过，更新后完整 verify 通过。真实副本的写权限和自动构建已验证。定时触发与隔离迁移另见本页结项记录。

## 复测操作顺序

### 1. 准备两个隔离版本

本轮演练源已升级到 v1.0.3。下面命令用于从头搭建新的演练环境。用当前源码生成的两个版本均含预渲染模板和动态首页，数据库仍由 v5 升至 v6。

使用一个空的公开测试源仓库和一个独立部署副本。测试源须公开可读。请勿使用已有的 M0 同步副本、生产站点或正式上游作为测试源。

在本地 M1 分支根目录运行下列命令，将示例中的 owner/repo 换成空测试源仓库。脚本只在本机新建临时 Git 仓库，生成两个仅供演练的提交和标签。脚本不会添加远端或执行推送。

```sh
export TEST_SOURCE=owner/repo
DEMO="$(bash scripts/experiments/releases.sh "$TEST_SOURCE")"
git -C "${DEMO:?请先生成演练仓库}" tag
git -C "${DEMO:?请先生成演练仓库}" remote add origin "https://github.com/$TEST_SOURCE.git"
```

核对测试源后，先只推送第一个版本。保留这个终端和临时目录供第二次推送使用。

```sh
git -C "${DEMO:?请先生成演练仓库}" push origin 'v1.0.0^{commit}:refs/heads/main' refs/tags/v1.0.0
```

### 2. 首装和会话

- [ ] 在无支付方式的测试账号打开 `https://deploy.workers.cloudflare.com/?url=https://github.com/owner/repo`，替换为测试源地址。记录部署副本的默认可见性、分支、是否保留 .github/workflows、是否要求手动启用 Actions。
- [ ] 新 Worker 使用默认构建和部署命令。全程不改控制台配置、不添加 Secret，记录初次自动创建的 DB 绑定 ID，检查后续版本是否一致，报告里只填是否一致。
- [ ] **部署成功立即访问 /admin 完成初始化。** 该入口允许首个提交者成为管理员。使用专用测试密码，不写入记录。核对站名、版本 1.0.0 和数据库 v5。返回首页后站名正确。
- [ ] 在另一个浏览器登录，撤销所有会话后，两端重新访问管理页应回到登录，/api/admin/session 应为 401。核对移动端布局、深浅色切换、刷新首屏和确认弹窗。
- [ ] 按[开启自动更新步骤](../../ops/README.md)验证引导，检查 GitHub 预填内容与手动复制内容相符。提交后应自动执行，部署副本应包含 .songlist-upstream，能看到 v1.0.0 和完整 SHA。若 GitHub 未触发首次运行，通过 Actions 手动运行并记下原因。核对 D1 未被更换。

### 3. 自动发布和登录迁移

先退出后台。确认初始基线就位，再从同一终端推送第二个版本。

```sh
git -C "${DEMO:?请先生成演练仓库}" push origin HEAD:refs/heads/main refs/tags/v1.0.1
```

- [ ] 等待定时同步，记录触发方式、结果和源标签。必要时可手动运行「自动更新歌单」 验证后半段，并将定时触发单独保留为待验。
- [ ] 副本自动推送后，确认 Workers Builds 自动发布新版本，原 DB ID 不变。登录前前台可读、站名保留，D1 的 app_migrations 仍有 5 条。用原密码登录，显示版本 1.0.1、数据库 v6，再次登录仍为 v6。核对错误密码不能触发升级。
- [ ] 记录首装、登录、迁移的 CPU 与错误。验证一次受控的构建失败时原版本仍可访问。对比部署者副本最新版本提示和实际运行版本。若绑定意外变化，停止写入，保留两库与日志进行排查，不强制覆盖。
- [ ] 补充闲置数小时后的[冷启动样本](m1-cold-start.md)，记录真实首次交互、部署错误和超限。
- [ ] 可选验证构建期 D1 写权限时只在隔离库测试，不输出令牌，不扩大权限。当前方案不依赖此权限。

v1.0.0 至 v1.0.3 仅存在于测试源。正式仓库仍为开发版。当前采用登录后迁移，前台只读，尚无愿望写入接口。M4 开放该接口前必须检查版本落后时拒绝写入。
