# Shiki 代码块预览（siyuan-shiki-code-preview）

为思源笔记桌面端代码块提供 **Shiki 只读语法高亮预览**：使用 VS Code 同款 TextMate 语法引擎。浅色模式采用 GitHub Light Default 多色相配色（关键字、函数、变量、字符串、数字、注释区分清晰），深色模式采用 VS Code Dark+，并随思源浅色/深色外观自动切换。

当前版本：`0.1.8`，最低思源版本：`3.9.0`，仅声明桌面端（`desktop`）前端。

## 功能

- 自动处理当前已打开以及后续打开的 WYSIWYG 文档中的代码块。
- 只读 Shiki 预览，显示行号与语法配色；浅色模式使用 `#f3f4f6` 浅灰背景，行号栏带分隔线，便于与白色正文区分。
- **内置常用语言离线运行时**：插件包的 `vendor/` 目录包含 Shiki 4.7.0 核心、Oniguruma WASM、两套主题与以下语言语法，正常安装后**断网也能使用 Shiki 高亮**：
  - Python、JavaScript、TypeScript、JSX、TSX、C、C++、Java、Go、Rust、JSON、YAML、XML、HTML、CSS、Shell/Bash、Markdown、SQL、C#、Kotlin、Lua、PHP、Ruby、Swift、PowerShell、Dockerfile、Diff、INI、TOML、Makefile、CMake、LaTeX、R、Objective-C、Objective-C++。
- 点击预览中的某一行即可回到思源原生编辑，并尽量把光标放到点击的行与列；光标离开该代码块、点击其他控件、窗口失焦或按 `Esc` 后重新生成预览。
- 思源原生的复制按钮、语言菜单、保存、撤销和属性操作保持可用。
- 不在内置离线语言列表中的语言会在首次使用时从 jsDelivr 加载 Shiki 4.7.0 的完整运行时与对应语法，并沿用相同的浅色/深色主题；断网、无法识别的语言或加载失败时保留思源原生 highlight.js 高亮。
- 提供插件设置项：预览总开关、行号开关、重新加载并刷新预览。设置修改后立即生效并保存到插件私有存储。

## 加载顺序与网络

1. **优先加载本地离线包**：`/plugins/siyuan-shiki-code-preview/vendor/shiki-entry.js`（随插件安装，不访问网络）。
2. 如果本地 Shiki 无法识别代码块语言（即不在内置的 35 种语言内），或本地资源缺失/加载失败，则从 jsDelivr 加载完整 Shiki：`https://cdn.jsdelivr.net/npm/shiki@4.7.0/+esm` 及其同源 `/npm/@shikijs/...` 模块。完整运行时按页面会话缓存；失败后不会自动为每个代码块重复请求，可在设置中点击「重新加载并刷新预览」重试。
3. 以上都失败时，回退思源原生 highlight.js 高亮，不会反复请求。

**只在回退到在线模式时才会访问 jsDelivr，且只下载静态代码/语法/主题模块，不会上传笔记中的代码正文**；高亮在本机完成。可用插件设置中的「重新加载并刷新预览」重新尝试。

## 数据写入范围

- 不调用任何写入笔记/块的接口，不修改 `.sy` 文件或文档内容。
- 预览位于挂在页面上的独立只读浮层（不属于编辑器正文 DOM），代码块本身只临时添加显示类名、不插入任何额外子节点，避免进入思源的 DOM 序列化。停用插件、关闭文档或卸载后自动清理并恢复原生代码块。
- 仅通过 `Plugin.saveData`/`loadData` 在插件私有目录保存设置（`settings.json`：`enabled`、`lineNumbers`）。

## 已知限制

- 仅支持桌面端 WYSIWYG 编辑器内的代码块；导出、预览、集市 README 等只读渲染区域不处理。
- 只读预览中不支持直接编辑；需要编辑时点击代码块回到思源原生编辑。
- 纯文本（`text`/`plaintext`/`txt`）直接按纯文本渲染；不在内置离线语言列表中的语言需要联网按需加载或回退思源原生高亮。
- Shiki 内置主题与语法来自 Shiki 4.7.0；本插件不修改 Shiki 源码，仅将其模块作为本地依赖随包分发（MIT 许可）。

## 文件

- `plugin.json`：插件清单（名称、版本、前端声明、多语言显示名）。
- `index.js`：CommonJS 插件入口（无需构建）。
- `index.css`：预览与设置面板样式。
- `i18n/zh_CN.json`、`i18n/en_US.json`：界面文案。
- `vendor/`：本地 Shiki 离线运行时（`shiki-entry.js`、`core.js`、`engine.js`、`onig.wasm`、`themes/`、`langs/`）。
- `README.md`：本说明。
