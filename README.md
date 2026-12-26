# 韩国驾照中文模拟考

## 在线使用

- **GitHub Pages 公开入口**：https://unc1ew.github.io/korean-license-zh-practice/
- **完整练习网站**：https://korean-license-zh-practice.ribbedblade1.chatgpt.site/#home

GitHub Pages 从 `main` 分支的 `docs/` 发布。该入口自动打开现有完整站点，并保留链接中的页面位置（`#home`、`#exam` 等）。登录、云同步及数据库仍由现有后端提供，GitHub Pages 不运行后端。这个仓库保存完整源码，不包含线上账号数据库、密码、密钥或个人学习记录。

### 源码版本

从现有网站已发布的源码快照 `9eff3bd64dcb724fe0e790a84b34fc43d5eaeb8f` 导出。后续修改仓库不会自动更新现有完整站点；完整站点需要按原 Sites 流程构建并发布。

`public/` 保留官方题库、图片、视频和练习界面。`app/api/` 提供自定义用户名密码登录、恢复码找回和账号云同步，`lib/account-auth.ts` 管理密码散列及 HttpOnly 会话。Sites 提供 HTTPS 与 D1；账号登录不依赖 ChatGPT 身份。

## 数据

原有匿名本地记录键 `koroad-zh-simulator-v1` 保留。每个账号另用独立本地缓存；登录后可主动导入旧记录。`public/sync-model.js` 在客户端与服务器共用：历史考试按 ID 合并，错题次数按设备累加，标记使用含删除记录的时钟合并。进行中的考试采用最近保存进度，建议同一场考试只在一台设备作答。

数据库结构在 `db/schema.ts`，迁移在 `drizzle/`，按顺序应用。发布使用 Sites 技能的构建与源代码工作流。`dist/` 为生成文件，不直接修改。

## 验证

- `node --test tests/sync-model.test.mjs`
- `node node_modules/typescript/bin/tsc --noEmit`
- Sites `build-site.mjs`
- 依 README 中 Sites starter 的本地 D1 命令应用迁移，`npm start -- --port 8765` 启动构建预览。
- `node tests/account-browser.mjs` 使用本机 Chrome 与 Codex 的 Playwright，仅在本地预览中创建测试账号，验证多设备同步、隔离、合并、恢复码及交卷。
