# 上架思源社区集市 · 更新说明（Berry-147/siyuan_plugin）

当前已完成：

- GitHub 仓库：<https://github.com/Berry-147/siyuan_plugin>（MIT，作者 `Berry-147`）
- 已发布 Release：`v0.1.5`（含 `package.zip`）
- 已向 `siyuan-note/bazaar` 提交 PR：#2741（`plugins.txt` 添加 `Berry-147/siyuan_plugin`，CI 已通过）

## 发布离线版 v0.1.6

v0.1.6 新增本地 Shiki 离线运行时（`vendor/`），安装后断网也能高亮常用语言。构建和发布步骤：

1. 在 `E:\work space\siyuan` 下运行：

   ```powershell
   powershell -ExecutionPolicy Bypass -File "temp\shiki-offline\build-offline.ps1"
   ```

   脚本会：
   - 下载 Shiki 4.7.0 的 core、Oniguruma WASM、主题和 35 种常用语言模块到 `temp\shiki-offline\repo\vendor\`
   - 复制最新的插件源码、`LICENSE`、本说明到 `temp\shiki-offline\repo\`
   - 生成 `temp\shiki-offline\release\package.zip`（根目录含 `README.md`、`plugin.json`、`index.js` 和 `vendor/`）

2. 把 `temp\shiki-offline\repo\` 中的全部文件上传到 `https://github.com/Berry-147/siyuan_plugin`，覆盖更新的 `index.js`、`plugin.json`、`README.md`、`i18n/`、`LICENSE`、`PUBLISHING.md`，并新增 `vendor/` 整个目录。建议使用 GitHub Desktop 或 git 上传整个 `repo\` 目录。

3. 在 GitHub 仓库新建 **Latest Release**：
   - 标签：`v0.1.6`
   - 勾选 **Set as the latest release**
   - 上传 `temp\shiki-offline\release\package.zip`，文件名保持 `package.zip`

4. 不需要重新提 PR：按集市规则，已在列表中的包更新版本时只需发布新的 Latest Release，Stage 会自动拉取更新（一般每小时更新一次索引）。PR #2741 合并后即生效；如果 PR 尚未合并，发布 v0.1.6 Release 后 CI 复检也会读取新版本。

## 验证建议

- 断网（或关闭 Wi-Fi）后重启思源，打开包含 Python/JavaScript 等代码块的文档，确认仍显示 Shiki 配色。
- 如果代码块语言不在内置的 35 种语言中，首次使用仍会回退 CDN；离线时则回退思源原生高亮。
- 如要在本机验证新包，可在思源「设置 → 集市 → 插件」中通过本地 ZIP 安装/更新（需先备份或确认可回退到当前 0.1.5）。
