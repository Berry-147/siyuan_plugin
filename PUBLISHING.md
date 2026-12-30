# 上架与更新说明（Berry-147/siyuan_plugin）

当前状态：

- GitHub 仓库：<https://github.com/Berry-147/siyuan_plugin>（MIT，作者 `Berry-147`）
- 插件已收录思源社区集市（`siyuan-note/bazaar` PR #2741 已合并）
- `v0.1.7`：修复未内置语言不会联网按需加载的问题
- `v0.1.8`：修复点击代码块进入原生编辑后、光标移出却不恢复 Shiki 预览的问题
- `v0.2.0`：新增 Antigravity 高区分配色规则（含明/暗双主题），保留原版配色并支持随心切换（设置页、顶部栏、代码块悬停工具栏、命令面板）；新增整块折叠/展开与函数/类/块级局部折叠

## 打包与发布流程

1. 确保仓库根目录包含完整发布文件：`plugin.json`、`index.js`、`index.css`、`README.md`、`PUBLISHING.md`、`LICENSE`、`i18n/`、`vendor/`（且文本文件使用 LF 换行）。
2. 将上述文件打包为 `package.zip`（ZIP 根目录直接包含 `plugin.json`、`index.js`、`README.md`、`vendor/` 等，不能多套一层文件夹）。
3. 推送源码到 `main` 分支后，创建对应版本的 **Latest Release**（如 `v0.2.0`），勾选 `Set as the latest release`，上传附件并命名为 `package.zip`。
4. 不需要重新提集市 PR：插件已在 `siyuan-note/bazaar` 列表中，发布新的 Latest Release 后由 Stage 自动更新索引（一般每小时一次）。

## 验证建议

- **配色规则切换**：在代码块右上角悬停工具栏、顶部栏图标和插件设置页切换「新版（Antigravity 风格）」与「原版（GitHub Light / Dark+）」，确认浅色/深色模式下各语法成分配色即时生效且无闪断。
- **代码块折叠**：验证超过阈值的长代码块默认折叠并显示底部展开条、点击展开/折叠按钮正常、点击左侧折叠箭头可局部折叠/展开 Python 函数或类、点击正文进入编辑时自动展开全部代码。
- **点击编辑恢复（v0.1.8 回归）**：点击预览进入原生编辑后，点击代码块外区域、移出选区、窗口失焦或按 `Esc` 均能恢复 Shiki 预览。
- **离线与在线回退**：断网时内置 35 种语言正常高亮；联网时未内置语言按需加载并复用模块。
