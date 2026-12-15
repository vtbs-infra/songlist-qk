# v1.0 发布前演练

仅使用 [zclkkk/songlist-qk-v1-rehearsal](https://github.com/zclkkk/songlist-qk-v1-rehearsal) 和本次新建的部署副本。原仓库尚未发布正式版，演练标签和基线只在该演练源内有效。请勿接入 M1 的同步源、旧站或正式数据。

## 首装基线

- [演练版 v1.0.0](https://github.com/zclkkk/songlist-qk-v1-rehearsal/tree/v1.0.0) 为独立提交 `a5ca60180bc9efe72b89c4c1939908b8863db7de`，使用通过验收的 M4 应用，数据库版本 9。保留运行代码、迁移、工作流、测试、许可证、[部署图解](../deploy.md)和 CSV 示例。演练副本的版本检查、调用模板、同步逻辑、CI 和相关测试都指向演练源。
- 已核对远端 HEAD、main 与 v1.0.0 的提交一致。匿名读取包文件、调用模板、同步工作流、指南和示例均与本地一致。部署按钮返回 307 并指向 Cloudflare 控制台。该检查只覆盖入口。
- 演练源和本地模拟安装副本分别执行干净安装与 `npm run verify`，均通过。模拟副本按 M1 的首装结果更改包名、略去工作流，再添加短调用文件。使用文件协议运行同步逻辑，首次写回的版本与完整 SHA 正确，第二次运行无需更新。模拟副本不执行仅上游使用的工作流测试，演练源单独执行了这些测试。
- [GitHub Actions 验证](https://github.com/zclkkk/songlist-qk-v1-rehearsal/actions/runs/49581389245)通过，已在独立源发布[演练版 Release](https://github.com/zclkkk/songlist-qk-v1-rehearsal/releases/tag/v1.0.0)。

## 待人工核验

请一位未参与开发的同事从[公开指南](https://github.com/zclkkk/songlist-qk-v1-rehearsal/blob/main/docs/deploy.md)开始。仅记录是否成功、步骤、版本号和必要的错误信息，不记录密码、Cookie、令牌或数据库 ID。

- [ ] 使用部署按钮创建独立站点和副本。记录是否更改默认命令、是否需要支付方式。部署完成后第一时间初始化管理账号。
- [ ] 确认程序 1.0.0、数据库 9。保存主题和测试头像，导入 5 首示例歌曲，核对 4 首公开。用手机搜索、复制，确认隐藏曲目未公开。
- [ ] 在副本开启自动更新，检查 GitHub 预填或手动复制是否可用，核对 Actions 首轮写回的 `.songlist-upstream`。记录 Workers Builds 结果和 D1 绑定是否保持。
- [ ] **完成以上首装后再准备演练升级。** 记录发布版本、来源 SHA、同步任务和构建结果。检查原密码、主题、头像、曲目数量与可见性，验证原 D1 绑定、登录迁移和失败恢复。
- [ ] 独立验收通过后再决定正式发布。核对正式仓库的上游，更新版本和按钮，核对 CI、同步工作流和不可变标签。正式标签必须匹配相同提交的包版本和锁文件。
