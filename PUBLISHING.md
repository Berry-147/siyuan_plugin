# 上架与更新说明（Berry-147/siyuan_plugin）

当前状态：

- GitHub 仓库：<https://github.com/Berry-147/siyuan_plugin>（MIT，作者 `Berry-147`）
- 插件已收录思源社区集市（`siyuan-note/bazaar` PR #2741 已合并）
- 已发布的 `v0.1.7` 修复未内置语言不会联网按需加载的问题
- 待发布的 `v0.1.8` 修复点击代码块进入原生编辑后、光标移出却不恢复 Shiki 预览的问题

## 发布 v0.1.8

1. 在 `E:\work space\siyuan` 下运行：

   ```powershell
   powershell -ExecutionPolicy Bypass -File "temp\shiki-offline\build-offline.ps1"
   ```

   脚本会：
   - 下载 Shiki 4.7.0 的 core、Oniguruma WASM、主题和 35 种常用语言模块到 `temp\shiki-offline\repo\vendor\`
   - 复制最新的插件源码、`LICENSE`、本说明到 `temp\shiki-offline\repo\`
   - 生成 `temp\shiki-offline\release\package.zip`（根目录含 `README.md`、`plugin.json`、`index.js` 和 `vendor/`）

2. 把 `temp\shiki-offline\repo\` 中的全部文件上传到 `https://github.com/Berry-147/siyuan_plugin`，覆盖更新的 `index.js`、`plugin.json`、`README.md`、`i18n/`、`LICENSE`、`PUBLISHING.md`。`vendor/` 内容未变，可保留仓库中现有文件。

3. 在 GitHub 仓库新建 **Latest Release**：
   - 标签：`v0.1.8`
   - 勾选 **Set as the latest release**
   - 上传 `temp\shiki-offline\release\package.zip`，文件名保持 `package.zip`

4. 不需要重新提集市 PR：插件已在列表中，发布新的 Latest Release 后由 Stage 更新索引（一般每小时一次）。

## 验证建议

- 内置语言离线验证：断网重启思源，打开包含 Python/JavaScript 等内置语言代码块的文档，仍应显示 Shiki 配色。
- 未内置语言在线验证：联网打开包含 `dart`、`vue`、`haskell` 等未内置语言的代码块，首次应加载 jsDelivr 的 Shiki 运行时并显示与内置语言相同的配色；再次打开时不应为每个块重复请求模块。
- 未内置语言离线验证：断网时打开未内置语言代码块，应保留思源原生高亮，不应循环请求。恢复网络后在插件设置中点击「重新加载并刷新预览」重试。
- 点击进入编辑后的恢复验证：点击代码块进入原生编辑，再点击代码块之外的区域、点击其他控件、切换到其他窗口，或按 `Esc`，应自动恢复 Shiki 预览；重复多次仍应正常。
- 本机更新：可通过思源「设置 → 集市 → 插件」的本地 ZIP 安装入口更新，或等待集市索引同步到 `0.1.8`。
