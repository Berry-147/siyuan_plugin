# Shiki 代码块预览（siyuan-shiki-code-preview）

为思源笔记桌面端代码块提供 **Shiki 只读语法高亮预览**，内置 **新版（Antigravity 高区分风格）** 与 **原版（GitHub Light Default / VS Code Dark+）** 两套明暗双主题规则，支持随心切换，并提供**整块折叠/展开**与**函数/类/块级折叠**能力。

当前版本：`0.2.6`，最低思源版本：`3.9.0`，仅声明桌面端（`desktop`）前端。

## 功能

- **两套高亮规则与配色随心切换**：
  - **新版（Antigravity 风格）**：明暗双主题，按语义高区分着色——关键字/控制流（青蓝 `#0e6e8c`）、函数与类定义/魔术方法/内置类型（玫红 `#b84464`）、参数/`self`/关键字参数/装饰器（琥珀金 `#c0861a`）、字符串与文档字符串（橄榄绿 `#657d32`）、数字/布尔/`None`/全大写常量（深梅紫 `#7a1b4e`）、注释（冷灰 `#7a828e`），配浅灰底 `#f6f7f9` 与深色配套底 `#1b1e23`。
  - **原版（GitHub Light Default / VS Code Dark+）**：完整保留 v0.1.x 的原版高亮规则与 `#f3f4f6` / `#1e1e1e` 配色。
  - **快捷切换方式**：① 思源顶部栏快捷按钮一键切换；② 插件设置页下拉切换；③ 命令面板快捷键切换。
- **代码块折叠（整块 + 局部）**：
  - **整块折叠/展开**：超过阈值的长代码块自动折叠（默认 `20` 行，可在设置中调整或设为 `0` 关闭自动折叠），底部显示渐变与「展开全部代码」操作条；展开后底部同样提供同风格的「收起代码块」操作条，读完直接一键收起，无需滚回代码块顶部。
  - **局部结构折叠**：在代码行左侧提供折叠箭头（`▾` / `▸`），支持按缩进（Python/YAML 等）和括号块（JS/TS/C/C++/Java/Go/Rust/JSON 等）折叠函数、类或分支，并显示可点击展开的「已折叠 N 行」标签。
  - 点击代码正文进入原生编辑时自动展开全部代码，不干扰原生编辑体验。
- **未指定语言自动识别**：当代码块未填写语言标签时，纯离线自动识别 Python、Bash/Shell、C/C++、XML/URDF/Launch、HTML、YAML、JSON、TOML/INI、CMake、Makefile、Dockerfile、SQL、CSS、JS/TS、Rust、Go、Java、C#、PowerShell、LaTeX、Diff 等常见语言并直接应用 Shiki 高亮与代码折叠（可在设置中开关，明确标为 `text`/`plaintext` 时仍保持纯文本）。
- **内置常用语言离线运行时**：插件包的 `vendor/` 目录包含 Shiki 4.7.0 核心、Oniguruma WASM、4 套明暗主题与 35 种常用语言语法，**断网也能正常使用 Shiki 高亮**：
  - Python、JavaScript、TypeScript、JSX、TSX、C、C++、Java、Go、Rust、JSON、YAML、XML、HTML、CSS、Shell/Bash、Markdown、SQL、C#、Kotlin、Lua、PHP、Ruby、Swift、PowerShell、Dockerfile、Diff、INI、TOML、Makefile、CMake、LaTeX、R、Objective-C、Objective-C++。
- **无侵入只读预览**：点击预览中的某一行即可回到思源原生编辑并尽量定位光标；光标移出、点击其他区域、窗口失焦或按 `Esc` 后自动恢复 Shiki 预览。思源原生复制、语言菜单、保存、撤销均保持可用。
- **未内置语言按需在线回退**：不在内置 35 种语言内的代码块首次渲染时会从 jsDelivr 加载完整 Shiki 4.7.0 运行时；断网或加载失败仅受影响块回退思源原生高亮，不影响内置离线语言。

## 加载顺序与网络

1. **优先加载本地离线包**：`/plugins/siyuan-shiki-code-preview/vendor/shiki-entry.js`（随插件安装，不访问网络）。
2. 若本地 Shiki 未内置该语言，或本地资源不可用，则按需从 jsDelivr 加载完整 Shiki：`https://cdn.jsdelivr.net/npm/shiki@4.7.0/+esm`。运行时按会话缓存，失败状态也会缓存，不重复发起请求；可在设置中点击「重新加载并刷新预览」重试。
3. 以上均不可用时回退思源原生 highlight.js 高亮。

**只在回退到在线模式时访问 jsDelivr，且只下载静态语法/主题模块，不上传笔记代码正文**；高亮在本地完成。

## 数据写入范围

- 不调用任何写入笔记/块的接口，不修改 `.sy` 文件或文档内容。
- 预览与工具栏均位于挂在 `document.body` 上的独立只读浮层；原生代码块仅临时添加显示/折叠辅助类名，进入编辑、关闭预览、关闭文档或卸载插件后自动清理并恢复原貌。
- 仅通过 `Plugin.saveData`/`loadData` 在插件私有目录保存设置（`settings.json`：`enabled`、`lineNumbers`、`themePreset`、`foldEnabled`、`autoFoldLines`）。

## 已知限制

- 仅支持桌面端 WYSIWYG 编辑器内的代码块；导出、预览、集市 README 等只读渲染区域不处理。
- 只读预览中不支持直接编辑；点击代码正文进入原生编辑，离开后恢复预览。
- 局部结构折叠基于缩进与括号配对静态推断，覆盖常见代码结构，但不依赖语言服务器。

## 文件

- `plugin.json`：插件清单。
- `icon.png`：插件图标（`160×160`）。
- `index.js`：CommonJS 插件入口（无需构建）。
- `index.css`：预览浮层、工具栏、折叠条与设置面板样式。
- `i18n/zh_CN.json`、`i18n/en_US.json`：中英文界面文案。
- `vendor/`：本地 Shiki 4.7.0 离线运行时（`shiki-entry.js`、`core.js`、`engine.js`、`onig.wasm`、`themes/`、`langs/`）。
- `README.md`、`PUBLISHING.md`、`LICENSE`。
