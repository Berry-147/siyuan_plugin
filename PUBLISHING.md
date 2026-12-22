# 上架思源社区集市 · 准备说明（Berry-147/siyuan_plugin）

按 <https://github.com/siyuan-note/bazaar> 的提交流程整理。仓库信息已按 GitHub 创建页面填写为：

- Owner：`Berry-147`
- 仓库名：`siyuan_plugin`
- 仓库地址：<https://github.com/Berry-147/siyuan_plugin>
- 许可证：MIT（Copyright (c) 2026 Berry-147）
- 插件包名（`plugin.json` 的 `name`）：`siyuan-shiki-code-preview`（包名与仓库名不要求一致）

## 已准备的材料

| 文件 | 用途 |
| --- | --- |
| `LICENSE` | MIT 许可证（Copyright (c) 2026 Berry-147） |
| `plugins-line.txt` | 要加到 `siyuan-note/bazaar` 的 `plugins.txt` 中的一行：`Berry-147/siyuan_plugin` |
| `PR_BODY.md` | 提交 PR 时使用的正文模板（勾选确认项后再提交） |
| `prepare.ps1` | 可选：把插件源码、LICENSE、PUBLISHING 汇总到 `temp/shiki-bazaar-publish/repo/`，并把 ZIP 复制为 `temp/shiki-bazaar-publish/release/package.zip` |
| 源码目录 | `data/storage/ai/agent/plugin-projects/20261222180154-ag2cyjl/source/` |
| 构建好的 `package.zip` | `data/storage/ai/agent/plugin-projects/20261222180154-ag2cyjl/artifacts/576c6baf8723363cb622e5cc4dbf6cbdfb5c91382a0ebc105fd1d6b578d4d218.zip`（包哈希 `576c6baf…d218`） |

## 发布步骤

1. **创建 GitHub 仓库**
   - 在创建页面确认所有者 `Berry-147`、仓库名 `siyuan_plugin`、公开（Public）、许可证 MIT，然后点击「创建仓库」。
   - 如果使用 GitHub 自带的 MIT 模板生成 `LICENSE`，可以直接用 GitHub 生成的版本替换本目录的 `LICENSE`（内容一致即可）。

2. **上传仓库文件**
   - 在 `E:\work space\siyuan` 下运行一次 `powershell -ExecutionPolicy Bypass -File temp\shiki-bazaar-publish\prepare.ps1`，会生成 `temp\shiki-bazaar-publish\repo\`（包含 `plugin.json`、`index.js`、`index.css`、`README.md`、`LICENSE`、`PUBLISHING.md`、`i18n/`）和 `temp\shiki-bazaar-publish\release\package.zip`。
   - 如果仓库已由 GitHub 初始化为空仓库，可以直接把 `repo\` 中的文件上传到仓库根目录；确保根目录有 `plugin.json`、`README.md`、`index.js`（`package.zip` 不提交到仓库）。
   - 也可以手动从 `source\` 目录上传全部文件，再补上 `LICENSE`。

3. **发布 Latest Release（关键）**
   - 新建 Release，标签建议 `v0.1.5`，勾选 **Set as the latest release**。
   - 上传资产，文件名必须为 **`package.zip`**：选择 `temp\shiki-bazaar-publish\release\package.zip`（由脚本复制生成），或手动把 `artifacts/576c6baf…d218.zip` 复制并改名为 `package.zip`；不要重新压缩，避免路径分隔符问题。
   - Bazaar 检查要求 `package.zip` 根目录直接包含 `README.md`、`plugin.json`、`index.js`；当前 ZIP 已满足。

4. **Fork 并修改 `siyuan-note/bazaar`**
   - Fork `https://github.com/siyuan-note/bazaar`，同步 `main`。
   - 在根目录 `plugins.txt` 新增唯一一行：`Berry-147/siyuan_plugin`。
   - 按 `owner/repo` 字典序，它应插在 `Bazi`/`Be...` 附近：在 `BekDee/siyuan-work-timeline` 之后、`bestdonger/siyuan-link-click-guard` 之前（插错位置 CI 会自动重排，不影响检查）。
   - 一个 PR 只新增这一个包，不要混入其他改动。

5. **提交 PR**
   - 向 `siyuan-note/bazaar:main` 提交 PR，正文使用 `PR_BODY.md` 并勾选确认项。
   - 等待 `PR Check` 工作流；首次上架需要人工审核，如果检查失败按评论修改，不要重复新建 PR。
   - 合并后数分钟内集市索引更新；重启思源即可在集市中看到（需要刷新集市索引缓存）。

## 当前已知状态

- 本机已安装并启用的插件是 `0.1.5`（本地安装清单中 `author=Local`，仅本机有效）；上架用 ZIP 的清单已改为 `author=Berry-147` 且 `url=https://github.com/Berry-147/siyuan_plugin`，代码与本地版本一致。
- 插件运行时需要访问 `https://cdn.jsdelivr.net/npm/shiki@4.7.0/+esm` 加载 Shiki；离线时回退思源原生高亮。插件不写入笔记数据。
- 可选：在仓库根目录放 `icon.png`（≤64 KB）和 `preview.png`（≤512 KB），并在 `plugin.json` 加 `"icon"`/`"preview"` 字段来改善集市展示；当前未提供，不影响上架检查。
