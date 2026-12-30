const siyuan = require("siyuan");
const {Plugin, Setting, showMessage} = siyuan;

const SETTINGS_FILE = "settings.json";
const SHIKI_VERSION = "4.7.0";
const SHIKI_CDN_URL = `https://cdn.jsdelivr.net/npm/shiki@${SHIKI_VERSION}/+esm`;
const DEFAULT_THEME_PRESET = "antigravity";
const THEME_PRESETS = Object.freeze({
    antigravity: Object.freeze({
        id: "antigravity",
        light: "antigravity-light",
        dark: "antigravity-dark",
        lightBg: "#f6f7f9",
        lightFg: "#1f2328",
        darkBg: "#1b1e23",
        darkFg: "#e2e6ec",
    }),
    classic: Object.freeze({
        id: "classic",
        light: "github-light-default",
        dark: "dark-plus",
        lightBg: "#f3f4f6",
        lightFg: "#1f2328",
        darkBg: "#1e1e1e",
        darkFg: "#d4d4d4",
    }),
});
const DEFAULT_AUTO_FOLD_LINES = 20;
const FOLD_PREVIEW_LINES = 12;
const MIN_MANUAL_FOLD_LINES = 4;
const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    lineNumbers: true,
    themePreset: DEFAULT_THEME_PRESET,
    foldEnabled: true,
    autoFoldLines: DEFAULT_AUTO_FOLD_LINES,
    fixPastedCodeBlocks: true,
    autoDetectLang: true,
});
const BLOCK_CLASS = "shiki-preview-block";
const HOVER_CLASS = "shiki-preview-hover";
const COLLAPSED_CLASS = "shiki-preview-collapsed";
const INNER_FOLDED_CLASS = "shiki-preview-inner-folded";
const HAS_FOLD_BAR_CLASS = "shiki-preview-has-fold-bar";
const HOST_CLASS = "shiki-preview-host";
const PREVIEW_CLASS = "shiki-preview";
const THEME_ATTR = "data-shiki-preview-theme";
const LINES_ATTR = "data-shiki-preview-lines";
const FOLD_ATTR = "data-shiki-preview-fold";
const PRESET_ATTR = "data-shiki-preview-preset";
const BLOCK_SELECTOR = '.code-block[data-type="NodeCodeBlock"]';
const MAX_CONCURRENT_RENDERS = 2;
const PLAIN_LANGUAGES = new Set(["", "text", "plaintext", "plain", "txt", "none"]);
const INDENT_FOLD_LANGUAGES = new Set(["python", "py", "python3", "yaml", "yml", "coffeescript", "nim", "haskell"]);
const TOPBAR_ICON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="8 7 3 12 8 17"/><polyline points="16 7 21 12 16 17"/><line x1="14" y1="5" x2="10" y2="19"/></svg>`;
const LANGUAGE_ALIASES = Object.freeze({
    "c++": "cpp",
    "cxx": "cpp",
    "cc": "cpp",
    "h++": "cpp",
    "c#": "csharp",
    "cs": "csharp",
    "sh": "shellscript",
    "bash": "shellscript",
    "zsh": "shellscript",
    "shell": "shellscript",
    "yml": "yaml",
    "js": "javascript",
    "ts": "typescript",
    "py": "python",
    "python3": "python",
    "rb": "ruby",
    "rs": "rust",
    "kt": "kotlin",
    "kts": "kotlin",
    "md": "markdown",
    "objc": "objective-c",
    "objcpp": "objective-cpp",
    "dockerfile": "docker",
    "ps1": "powershell",
    "pwsh": "powershell",
    "protobuf": "proto",
    "tf": "terraform",
    "tfvars": "terraform",
    "makefile": "make",
    "mk": "make",
    "golang": "go",
    "htm": "html",
    "svg": "xml",
    "mysql": "sql",
    "postgresql": "sql",
    "vbs": "vb",
    "latex": "latex",
    "tex": "tex",
});

const dynamicImport = new Function("url", "return import(url)");

const getDirectChild = (parent, className) => {
    if (!parent || !parent.children) {
        return null;
    }
    for (let i = 0; i < parent.children.length; i++) {
        if (parent.children[i].classList.contains(className)) {
            return parent.children[i];
        }
    }
    return null;
};

const PASTE_LANG_IGNORE = new Set([
    "copy", "copied", "run", "wrap", "expand", "collapse", "fold",
    "code", "text", "plaintext", "复制", "已复制", "运行", "折叠", "展开", "新版", "原版",
]);

const extractRichCodeLanguage = (container) => {
    if (!container) {
        return "";
    }
    const attrLang = container.getAttribute("data-language") || container.getAttribute("data-lang");
    if (attrLang && /^[a-zA-Z0-9_+#.-]{1,24}$/.test(attrLang.trim())) {
        return attrLang.trim().toLowerCase();
    }
    const codeWithClass = container.querySelector('code[class*="language-"], code[class*="lang-"]');
    if (codeWithClass) {
        const match = /\b(?:language|lang)-([a-zA-Z0-9_+#.-]{1,24})\b/i.exec(codeWithClass.className || "");
        if (match) {
            return match[1].toLowerCase();
        }
    }
    // Check header bar above the code body (e.g. Antigravity .md-code-surface > .min-h-7 > .font-sans).
    const bodyEl = container.querySelector(".code-block, .code-line, code");
    const candidates = container.querySelectorAll("div, span, p");
    for (let i = 0; i < candidates.length; i++) {
        const el = candidates[i];
        if (bodyEl && (el === bodyEl || bodyEl.contains(el) || el.contains(bodyEl))) {
            continue;
        }
        if (el.closest(".code-block, .code-line, .line-content, button")) {
            continue;
        }
        if (el.children.length > 0) {
            continue;
        }
        const text = String(el.textContent || "").trim();
        if (!text || text.length > 24) {
            continue;
        }
        const lower = text.toLowerCase();
        if (PASTE_LANG_IGNORE.has(lower)) {
            continue;
        }
        if (/^[a-zA-Z][a-zA-Z0-9_+#.-]{0,23}$/.test(text)) {
            return lower;
        }
    }
    return "";
};

const extractRichCodeText = (container) => {
    const lineEls = container.querySelectorAll(".code-line");
    if (lineEls.length > 0) {
        const lines = [];
        for (let i = 0; i < lineEls.length; i++) {
            const lineEl = lineEls[i];
            const contentEl = lineEl.querySelector(".line-content");
            let text;
            if (contentEl) {
                text = contentEl.textContent || "";
            } else {
                const clone = lineEl.cloneNode(true);
                clone.querySelectorAll(".line-number, .shiki-line-no, .shiki-fold-gutter, button").forEach((n) => n.remove());
                text = clone.textContent || "";
            }
            lines.push(text.replace(/\r?\n$/, ""));
        }
        return lines.join("\n");
    }
    const codeEl = container.querySelector("code");
    if (codeEl) {
        return normalizeCode(codeEl.textContent || "");
    }
    const blockEl = container.querySelector(".code-block");
    if (blockEl) {
        return normalizeCode(blockEl.textContent || "");
    }
    return null;
};

const sanitizePastedCodeBlockHtml = (html) => {
    if (typeof html !== "string" || !html) {
        return null;
    }
    if (!/(?:md-code-surface|code-line|line-content)/i.test(html)) {
        return null;
    }
    if (typeof DOMParser !== "function") {
        return null;
    }
    let doc;
    try {
        doc = new DOMParser().parseFromString(html, "text/html");
    } catch (error) {
        return null;
    }
    if (!doc || !doc.body) {
        return null;
    }
    const targets = [];
    const seen = new Set();
    const candidates = doc.body.querySelectorAll("pre, .md-code-surface");
    for (let i = 0; i < candidates.length; i++) {
        const el = candidates[i];
        if (el.tagName === "PRE") {
            if (!el.querySelector(".md-code-surface, .code-line, .line-content")) {
                continue;
            }
            targets.push(el);
            seen.add(el);
        } else {
            const parentPre = el.closest("pre");
            if (parentPre && seen.has(parentPre)) {
                continue;
            }
            if (!el.querySelector(".code-line, .line-content, .code-block, code")) {
                continue;
            }
            targets.push(el);
            seen.add(el);
        }
    }
    if (targets.length === 0) {
        return null;
    }
    let changed = false;
    for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        if (!target.parentNode) {
            continue;
        }
        const codeText = extractRichCodeText(target);
        if (codeText === null) {
            continue;
        }
        const lang = extractRichCodeLanguage(target);
        const pre = doc.createElement("pre");
        const code = doc.createElement("code");
        if (lang) {
            code.className = `language-${lang}`;
        }
        code.textContent = codeText.endsWith("\n") ? codeText : `${codeText}\n`;
        pre.appendChild(code);
        target.parentNode.replaceChild(pre, target);
        changed = true;
    }
    return changed ? doc.body.innerHTML : null;
};

const detectCodeLanguage = (code) => {
    const text = String(code || "").trim();
    if (!text || text.length < 4) {
        return "";
    }
    const lines = text.split("\n");
    const firstLine = lines[0].trim();

    // 1. Shebang detection (highest confidence)
    if (firstLine.startsWith("#!")) {
        if (/\bpython[23]?\b/i.test(firstLine)) return "python";
        if (/\b(ba|z|da|a|k)?sh\b/i.test(firstLine)) return "shellscript";
        if (/\b(node|deno|bun)\b/i.test(firstLine)) return "javascript";
        if (/\bruby\b/i.test(firstLine)) return "ruby";
        if (/\bphp\b/i.test(firstLine)) return "php";
        if (/\bpwsh\b/i.test(firstLine)) return "powershell";
    }

    // 2. Exact JSON structure detection
    if ((text.startsWith("{") && text.endsWith("}")) || (text.startsWith("[") && text.endsWith("]"))) {
        if (text.length <= 200000) {
            try {
                const parsed = JSON.parse(text);
                if (parsed && typeof parsed === "object") {
                    return "json";
                }
            } catch (error) {
                // not valid JSON, fall through to heuristic scoring
            }
        }
    }

    // 3. Diff / Patch detection
    if (/^diff --git\s/m.test(text) || (/^---\s+\S+/m.test(text) && /^\+\+\+\s+\S+/m.test(text) && /^@@\s+-\d+/m.test(text))) {
        return "diff";
    }

    const scores = Object.create(null);
    const add = (lang, pts) => {
        scores[lang] = (scores[lang] || 0) + pts;
    };

    const countMatches = (re, cap) => {
        const matches = text.match(re);
        return matches ? Math.min(matches.length, cap) : 0;
    };

    // XML / HTML
    if (/^<\?xml\b/i.test(text)) add("xml", 12);
    if (/<!DOCTYPE\s+html\b/i.test(text)) add("html", 14);
    if (/\bxmlns(?::[a-zA-Z0-9_-]+)?\s*=/i.test(text)) add("xml", 7);
    const xmlTagHits = countMatches(/<(?:package|launch|robot|xacro:[a-zA-Z0-9_-]+|node|param|remap|arg|include|group|link|joint|gazebo|sensor|plugin|manifest|project|dependencies|dependency|configuration|property|buildtool_depend|depend|exec_depend|export|svg|path|rect|circle|defs)\b/g, 4);
    if (xmlTagHits > 0) add("xml", xmlTagHits * 4);
    const htmlTagHits = countMatches(/<(?:html|head|body|div|span|section|article|header|footer|main|nav|script|style|meta|h[1-6]|ul|ol|li|table|thead|tbody|tr|td|th|form|input|button|a\s+href=|img\s+src=)\b/gi, 4);
    if (htmlTagHits > 0) add("html", htmlTagHits * 4);
    const closeTags = countMatches(/<\/[a-zA-Z][a-zA-Z0-9_:-]*>/g, 4);
    const selfCloseTags = countMatches(/<[a-zA-Z][a-zA-Z0-9_:-]*(?:\s+[^<>]*)?\/>/g, 4);
    if (closeTags > 0 || selfCloseTags > 0) {
        add("xml", Math.min(closeTags + selfCloseTags, 4) * 2);
        if (htmlTagHits > 0) add("html", Math.min(closeTags, 3) * 2);
    }

    // Dockerfile
    const dockerHits = countMatches(/^\s*(?:FROM|RUN|COPY|ADD|WORKDIR|ENV|ARG|EXPOSE|ENTRYPOINT|CMD|LABEL|USER|VOLUME)\s+/gm, 5);
    if (/^\s*FROM\s+\S+/m.test(text) && dockerHits >= 2) {
        add("docker", 10 + dockerHits);
    }

    // CMake
    const cmakeHits = countMatches(/\b(?:cmake_minimum_required|find_package|add_executable|add_library|target_link_libraries|target_include_directories|ament_target_dependencies|ament_package|ament_auto_add_executable|set\s*\(\s*[A-Z_]+|install\s*\(\s*(?:TARGETS|DIRECTORY))\s*\(/gi, 4);
    if (cmakeHits > 0) add("cmake", cmakeHits * 6);

    // Makefile
    if (/^\.PHONY\s*:/m.test(text)) add("make", 10);
    if (/^[A-Za-z0-9_./-]+\s*:[^=]/m.test(text) && /^\t\S+/m.test(text)) add("make", 8);

    // Python
    const pyImport = countMatches(/^\s*(?:from\s+[\w.]+\s+import\s+\S+|import\s+[\w.]+(?:\s+as\s+\w+)?\s*$)/gm, 3);
    if (pyImport > 0) add("python", pyImport * 4);
    const pyDef = countMatches(/^\s*(?:async\s+)?def\s+[a-zA-Z_]\w*\s*\([^)]*\)\s*(?:->\s*[^:]+)?\s*:/gm, 3);
    if (pyDef > 0) add("python", pyDef * 7);
    const pyClass = countMatches(/^\s*class\s+[a-zA-Z_]\w*(?:\s*\([^)]*\))?\s*:/gm, 2);
    if (pyClass > 0) add("python", pyClass * 7);
    if (/if\s+__name__\s*==\s*['"]__main__['"]\s*:/.test(text)) add("python", 10);
    const pySelf = countMatches(/\bself\.[a-zA-Z_]\w*/g, 4);
    if (pySelf > 0) add("python", pySelf * 3);
    const pyDeco = countMatches(/^\s*@[a-zA-Z_][\w.]*(?:\([^)]*\))?\s*$/gm, 2);
    if (pyDeco > 0) add("python", pyDeco * 4);
    const pyBlock = countMatches(/^\s*(?:if|elif|else|for|while|try|except|finally|with)\b[^;\n]*:\s*(?:#.*)?$/gm, 3);
    if (pyBlock > 0) add("python", pyBlock * 3);
    if (/"""[\s\S]*?"""|'''[\s\S]*?'''/.test(text)) add("python", 3);
    if (/\b(?:None|True|False)\b/.test(text)) add("python", 2);
    if (/\b(?:print|len|range|enumerate|isinstance|super)\s*\(/.test(text)) add("python", 2);
    const semiLines = countMatches(/;\s*(?:\/\/.*)?$/gm, 5);
    if (semiLines >= 2) add("python", -4);

    // C / C++
    const cInclude = countMatches(/^\s*#include\s*(?:<[^>]+>|"[^"]+")/gm, 3);
    if (cInclude > 0) {
        add("cpp", cInclude * 5);
        add("c", cInclude * 5);
    }
    const cStdHeaders = countMatches(/^\s*#include\s*<(?:stdio|stdlib|stdint|stdbool|string|math|unistd|errno|fcntl|pthread|signal)\.h>/gm, 3);
    if (cStdHeaders > 0) add("c", cStdHeaders * 4);
    const cppHeaders = countMatches(/^\s*#include\s*(?:<(?:iostream|vector|string|memory|map|unordered_map|set|algorithm|functional|thread|mutex|chrono|optional|variant|sstream|fstream|rclcpp\/[^>\n]+)>|"[^"]+\.(?:hpp|hxx|hh)")/gm, 3);
    if (cppHeaders > 0) add("cpp", cppHeaders * 5);
    const cppStrong = countMatches(/\b(?:std::\w+|rclcpp::\w+|namespace\s+\w+|using\s+namespace\b|template\s*<|nullptr\b|constexpr\b|std::(?:vector|string|shared_ptr|unique_ptr|make_shared|cout|endl)|public:|private:|protected:|virtual\b|override\b)/g, 5);
    if (cppStrong > 0) add("cpp", cppStrong * 6);
    if (/\b(?:int|void|auto|bool|double|float|size_t)\s+\w+(?:::\w+)?\s*\([^)]*\)\s*(?:const\s*)?\{/.test(text)) {
        add("cpp", 4);
        add("c", 4);
    }
    if (/\b(?:printf|scanf|malloc|calloc|free|sizeof)\s*\(/.test(text)) {
        add("c", 5);
        add("cpp", 1);
    }
    if (/^\s*#(?:define|ifdef|ifndef|pragma\s+once)\b/m.test(text)) {
        add("cpp", 4);
        add("c", 4);
    }
    if (cppStrong > 0 || cppHeaders > 0) add("c", -5);

    // Bash / Shell
    const shellCmds = countMatches(/^\s*(?:\$\s+)?(?:ros2|colcon|rosdep|sudo|apt|apt-get|dpkg|pip3?|conda|uv|git|docker|docker-compose|kubectl|systemctl|service|chmod|chown|mkdir|rmdir|cd|ls|ll|cp|mv|rm|ln|cat|less|head|tail|grep|egrep|sed|awk|curl|wget|tar|unzip|zip|ssh|scp|rsync|export|unset|source|echo|printf|kill|pkill|killall|ps|top|htop|find|xargs|tee|which|whereis|env|nohup|bash|sh|zsh|npm|pnpm|yarn|npx|python3?|gcc|g\+\+|clang|make|cmake|ninja|ip|ifconfig|ping|ss|netstat|ufw|journalctl|lsusb|dmesg)\b(?:\s|$)/gm, 5);
    if (shellCmds > 0) add("shellscript", shellCmds * 5);
    if (/^\s*(?:export\s+[A-Za-z_]\w*=|source\s+\S+|\.\s+\S+\/setup\.(?:bash|sh|zsh))/m.test(text)) add("shellscript", 7);
    if (/\$\{[A-Za-z_]\w*[^}]*\}|\$\([a-z][a-z0-9_-]*/.test(text)) add("shellscript", 4);
    if (/\|\s*(?:grep|awk|sed|tee|head|tail|sort|uniq|wc|xargs|cut|tr)\b/.test(text)) add("shellscript", 5);
    if (/2>&1|>>?\s*\/dev\/null/.test(text)) add("shellscript", 6);
    if (/^\s*(?:if\s+\[|elif\s+\[|fi\s*$|done\s*$|esac\s*$)/m.test(text)) add("shellscript", 6);
    if (/\s--[a-z][a-z0-9-]+/.test(text) && shellCmds > 0) add("shellscript", 3);
    if (/(?:^|\s)~\/[\w./-]+/.test(text)) add("shellscript", 3);
    if (pyDef > 0 || pyClass > 0 || cInclude > 0 || xmlTagHits > 0) add("shellscript", -6);

    // PowerShell
    const psCmdlet = countMatches(/\b(?:Get|Set|New|Remove|Invoke|Write|Test|Start|Stop|Select|Where|ForEach|Add|Clear|Copy|Move|Expand|Compress)-[A-Z][a-zA-Z]+\b/g, 4);
    if (psCmdlet > 0) add("powershell", psCmdlet * 6);
    if (/\$[A-Za-z_]\w*\s*=/.test(text) && /\s-(?:eq|ne|gt|lt|ge|le|match|like|and|or|not)\b/.test(text)) add("powershell", 6);

    // SQL
    const sqlStrong = countMatches(/\b(?:SELECT\s+[\s\S]+?\s+FROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+(?:TABLE|INDEX|VIEW|DATABASE)|ALTER\s+TABLE|DROP\s+TABLE)\b/gi, 3);
    if (sqlStrong > 0) add("sql", sqlStrong * 7);
    if (sqlStrong > 0 && /\b(?:WHERE|INNER\s+JOIN|LEFT\s+JOIN|GROUP\s+BY|ORDER\s+BY|LIMIT)\b/i.test(text)) add("sql", 4);

    // CSS
    if (/(?:^|\n)\s*(?:[.#]?[a-zA-Z][\w-]*|:[a-z-]+)\s*\{[^}]*?[a-z-]+\s*:\s*[^;{}]+;/m.test(text)) add("css", 7);
    if (/@(?:media|keyframes|import|supports|layer)\b/.test(text)) add("css", 6);

    // JavaScript / TypeScript
    const jsDecl = countMatches(/\b(?:const|let|var)\s+[a-zA-Z_$]\w*\s*(?::[^=]+)?=/g, 4);
    if (jsDecl > 0) {
        add("javascript", jsDecl * 3);
        add("typescript", jsDecl * 3);
    }
    if (/=>\s*(?:\{|\()/.test(text)) {
        add("javascript", 4);
        add("typescript", 4);
    }
    if (/\b(?:console\.(?:log|warn|error)|document\.(?:querySelector|getElementById|createElement)|module\.exports|export\s+(?:default\s+)?(?:function|const|class)|require\s*\(['"])/.test(text)) {
        add("javascript", 6);
        add("typescript", 5);
    }
    const tsStrong = countMatches(/\b(?:interface\s+[A-Z]\w*|type\s+[A-Z]\w*\s*=|implements\s+\w+|:\s*(?:string|number|boolean|void|any|unknown|never|Record<|Promise<|Array<))/g, 4);
    if (tsStrong > 0) {
        add("typescript", tsStrong * 6);
        add("javascript", -2);
    }

    // Rust
    const rustStrong = countMatches(/\b(?:fn\s+\w+\s*(?:<[^>]+>)?\s*\(|let\s+mut\b|pub\s+(?:fn|struct|enum|mod|trait)\b|impl(?:<[^>]+>)?\s+\w+|println!\s*\(|match\s+\w+\s*\{)/g, 4);
    if (rustStrong > 0) add("rust", rustStrong * 6);

    // Go
    const goStrong = countMatches(/(?:^\s*package\s+[a-z]\w*\s*$|\bfunc\s+(?:\([^)]+\)\s*)?\w+\s*\(|\bfmt\.Print(?:ln|f)?\s*\(|\bdefer\s+)/gm, 4);
    if (goStrong > 0) add("go", goStrong * 6);

    // Java / C#
    if (/\bpublic\s+(?:class|interface|enum)\s+\w+/.test(text) && /\bSystem\.out\.println\b/.test(text)) add("java", 10);
    if (/\bpublic\s+static\s+void\s+main\s*\(\s*String/.test(text)) add("java", 10);
    if (/\busing\s+System(?:\.\w+)*\s*;/.test(text) || /\bConsole\.Write(?:Line)?\s*\(/.test(text)) add("csharp", 10);

    // LaTeX
    const texHits = countMatches(/\\(?:documentclass|usepackage|begin\{|end\{|section\{|subsection\{|frac\{)/g, 3);
    if (texHits > 0) add("latex", texHits * 6);

    // YAML (including ROS 2 parameter YAML)
    if (pyDef === 0 && pyClass === 0 && cInclude === 0 && xmlTagHits === 0 && htmlTagHits === 0 && semiLines === 0) {
        if (/^\s*---\s*$/m.test(text)) add("yaml", 4);
        if (/^\s*(?:\/\*\*|ros__parameters)\s*:/m.test(text)) add("yaml", 9);
        const yamlKeyLines = countMatches(/^\s*(?:-\s+)?[a-zA-Z0-9_./*-]+:\s*(?:[^:\n{}]+|$)/gm, 6);
        const yamlListLines = countMatches(/^\s+-\s+\S+/gm, 4);
        if (yamlKeyLines >= 2) {
            add("yaml", Math.min(yamlKeyLines, 5) * 3 + Math.min(yamlListLines, 2) * 2);
        }
    }

    // TOML / INI
    const iniHeaders = countMatches(/^\s*\[[A-Za-z0-9_.-]+\]\s*$/gm, 3);
    const kvAssigns = countMatches(/^\s*[A-Za-z0-9_.-]+\s*=\s*\S+/gm, 5);
    if (iniHeaders > 0 && kvAssigns > 0) {
        if (/^\s*[A-Za-z0-9_.-]+\s*=\s*(?:"[^"]*"|'[^']*'|true|false|\[)/m.test(text)) {
            add("toml", 8 + iniHeaders * 2);
        } else {
            add("ini", 8 + iniHeaders * 2);
        }
    }

    let bestLang = "";
    let bestScore = 0;
    for (const [lang, score] of Object.entries(scores)) {
        if (score > bestScore) {
            bestScore = score;
            bestLang = lang;
        }
    }
    return bestScore >= 5 ? bestLang : "";
};

const normalizeThemePreset = (value) => (
    Object.prototype.hasOwnProperty.call(THEME_PRESETS, value) ? value : DEFAULT_THEME_PRESET
);
const normalizeAutoFoldLines = (value) => {
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) {
        return DEFAULT_AUTO_FOLD_LINES;
    }
    return Math.min(500, Math.floor(num));
};
const normalizeLangKey = (lang) => String(lang || "").trim().toLowerCase().replace(/^language-/, "");
const normalizeCode = (text) => {
    let code = String(text || "").replace(/\r\n?/g, "\n");
    if (code.endsWith("\n")) {
        code = code.slice(0, -1);
    }
    return code;
};
const makeCodeSignature = (info) => `${normalizeLangKey(info.langRaw)}\u0000${info.code}`;
const makeKey = (info, preset, foldEnabled, autoDetectLang) => (
    `${normalizeThemePreset(preset)}\u0000${foldEnabled ? "1" : "0"}\u0000${autoDetectLang ? "1" : "0"}\u0000${normalizeLangKey(info.langRaw)}\u0000${info.wrap ? "1" : "0"}\u0000${info.code}`
);
const replaceTemplate = (template, vars) => String(template || "").replace(/\$\{(\w+)\}/g, (_, k) => (
    Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : ""
));
const replaceCount = (template, count) => replaceTemplate(template, {count});

const getLineIndent = (line) => {
    let spaces = 0;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === " ") {
            spaces++;
        } else if (ch === "\t") {
            spaces += 4;
        } else {
            break;
        }
    }
    return spaces;
};

const stripStringsAndLineComment = (line, isHashComment) => {
    let out = "";
    let quote = "";
    let escaped = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (quote) {
            if (escaped) {
                escaped = false;
            } else if (ch === "\\") {
                escaped = true;
            } else if (ch === quote) {
                quote = "";
            }
            continue;
        }
        if (ch === "'" || ch === '"' || ch === "`") {
            quote = ch;
            continue;
        }
        if (isHashComment && ch === "#") {
            break;
        }
        if (!isHashComment && ch === "/" && line[i + 1] === "/") {
            break;
        }
        out += ch;
    }
    return out;
};

const computeFoldRanges = (rawLines, langKey) => {
    const ranges = new Map();
    if (!Array.isArray(rawLines) || rawLines.length < 2) {
        return ranges;
    }
    const isIndentLang = INDENT_FOLD_LANGUAGES.has(langKey);
    const isHashComment = isIndentLang || langKey === "shellscript" || langKey === "bash" || langKey === "sh" ||
        langKey === "ruby" || langKey === "powershell" || langKey === "toml" || langKey === "ini" ||
        langKey === "r" || langKey === "make" || langKey === "cmake" || langKey === "docker";

    if (isIndentLang) {
        const trimmed = rawLines.map((l) => l.trim());
        const indents = rawLines.map((l) => getLineIndent(l));
        for (let i = 0; i < rawLines.length - 1; i++) {
            const t = trimmed[i];
            if (!t || t.startsWith("#")) {
                continue;
            }
            let next = i + 1;
            while (next < rawLines.length && !trimmed[next]) {
                next++;
            }
            if (next >= rawLines.length || indents[next] <= indents[i]) {
                continue;
            }
            let end = next;
            for (let k = next + 1; k < rawLines.length; k++) {
                if (!trimmed[k]) {
                    continue;
                }
                if (indents[k] <= indents[i]) {
                    break;
                }
                end = k;
            }
            if (end > i) {
                ranges.set(i, end);
            }
        }
    }

    // Also match multi-line bracket blocks ({...}, [...], (...)) for both brace languages and multi-line Python calls.
    const stack = [];
    const openToClose = {"{": "}", "[": "]", "(": ")"};
    const closeSet = new Set(["}", "]", ")"]);
    for (let i = 0; i < rawLines.length; i++) {
        const clean = stripStringsAndLineComment(rawLines[i], isHashComment);
        for (let c = 0; c < clean.length; c++) {
            const ch = clean[c];
            if (openToClose[ch]) {
                stack.push({line: i, close: openToClose[ch]});
            } else if (closeSet.has(ch)) {
                for (let s = stack.length - 1; s >= 0; s--) {
                    if (stack[s].close === ch) {
                        const start = stack[s].line;
                        stack.splice(s, 1);
                        if (i > start) {
                            const existing = ranges.get(start);
                            if (existing === undefined || i > existing) {
                                ranges.set(start, i);
                            }
                        }
                        break;
                    }
                }
            }
        }
    }

    return ranges;
};
const parseRgbLuminance = (value) => {
    const match = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i.exec(value || "");
    if (!match) {
        return null;
    }
    const alpha = match[4] === undefined ? 1 : parseFloat(match[4]);
    if (alpha === 0) {
        return null;
    }
    return 0.2126 * parseFloat(match[1]) + 0.7152 * parseFloat(match[2]) + 0.0722 * parseFloat(match[3]);
};

module.exports = class ShikiCodePreviewPlugin extends Plugin {
    constructor(options) {
        super(options);
        this.disposed = false;
        this.settings = {...DEFAULT_SETTINGS};
        this.watchers = new Map();
        this.states = new Map();
        this.shiki = null;
        this.shikiLoading = null;
        this.shikiFailure = null;
        this.shikiSource = "";
        this.cdnShiki = null;
        this.cdnShikiLoading = null;
        this.cdnShikiFailure = null;
        this.localVendorFailed = false;
        this.reloadNonce = 0;
        this.loadErrorShown = false;
        this.renderQueue = [];
        this.renderActive = 0;
        this.epoch = 0;
        this.statusEl = null;
        this.topBarEl = null;
        this.themeSelectEl = null;
        this.autoFoldInputEl = null;
        this.statusTimer = 0;
        this.startupScanTimer = 0;
        this.exitTimers = new Set();
        this.themeObserver = null;
        this.themeMediaQuery = null;
        this.themeMediaHandler = null;
        this.eventHandlers = {};
        this.overlaySyncRaf = 0;
        this.smoothScroll = null;
        this.layer = null;
        this.localLayers = new Map();
        this.resizeObserver = null;
        this.clipCache = null;
        this.hostRectCache = null;
        this.clipAncestors = new WeakMap();
        this.onViewportChange = (event) => this._handleViewportChange(event);
        this.onFocusOut = (event) => this._handleFocusOut(event);
        this.onDocKeyDown = (event) => this._handleDocKeyDown(event);
        this.onSelectionChange = () => this._handleSelectionChange();
        this.onOutsidePointerDown = (event) => this._handleOutsidePointerDown(event);
        this.onWindowBlur = () => this._handleWindowBlur();
    }

    async onload() {
        this.disposed = false;
        await this._loadSettings();
        if (this.disposed) {
            return;
        }
        this._setupSetting();
        this._setupTopBar();
        this._registerCommands();
        this._bindEvents();
        this._setupThemeObserver();
        this._setupResizeObserver();
        this._bindGlobalInteractions();
        this._applyRootSettings();
        // 启用插件时布局可能已经就绪，不能只依赖 onLayoutReady；先扫描一次，再补一次延迟扫描。
        this._scanAllOpenEditors();
        this.startupScanTimer = window.setTimeout(() => {
            this.startupScanTimer = 0;
            if (!this.disposed) {
                this._scanAllOpenEditors();
            }
        }, 400);
    }

    onLayoutReady() {
        if (this.disposed) {
            return;
        }
        this._scanAllOpenEditors();
        this._scheduleStatusUpdate();
    }

    onunload() {
        this.disposed = true;
        this.epoch++;
        this._unbindEvents();
        this._unbindGlobalInteractions();
        if (this.themeObserver) {
            this.themeObserver.disconnect();
            this.themeObserver = null;
        }
        if (this.themeMediaQuery && this.themeMediaHandler) {
            if (typeof this.themeMediaQuery.removeEventListener === "function") {
                this.themeMediaQuery.removeEventListener("change", this.themeMediaHandler);
            } else if (typeof this.themeMediaQuery.removeListener === "function") {
                this.themeMediaQuery.removeListener(this.themeMediaHandler);
            }
        }
        this.themeMediaQuery = null;
        this.themeMediaHandler = null;
        for (const [, watcher] of this.watchers) {
            if (watcher.timer) {
                clearTimeout(watcher.timer);
            }
            watcher.observer.disconnect();
        }
        this.watchers.clear();
        for (const [block, state] of Array.from(this.states.entries())) {
            this._destroyState(block, state);
        }
        this.states.clear();
        this.renderQueue = [];
        this.renderActive = 0;
        if (this.statusTimer) {
            clearTimeout(this.statusTimer);
            this.statusTimer = 0;
        }
        if (this.startupScanTimer) {
            clearTimeout(this.startupScanTimer);
            this.startupScanTimer = 0;
        }
        this.statusEl = null;
        this.topBarEl = null;
        this.themeSelectEl = null;
        this.autoFoldInputEl = null;
        if (this.overlaySyncRaf) {
            cancelAnimationFrame(this.overlaySyncRaf);
            this.overlaySyncRaf = 0;
        }
        this._cancelSmoothScroll();
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
        if (this.layer && this.layer.parentNode) {
            this.layer.parentNode.removeChild(this.layer);
        }
        this.layer = null;
        this._clearAllLocalLayers();
        this._clearGlobalThemeVars();
        document.documentElement.removeAttribute(THEME_ATTR);
        document.documentElement.removeAttribute(LINES_ATTR);
        document.documentElement.removeAttribute(FOLD_ATTR);
        document.documentElement.removeAttribute(PRESET_ATTR);
    }

    /* ------------------------------------------------------------------ */
    /* Settings                                                            */
    /* ------------------------------------------------------------------ */

    async _loadSettings() {
        try {
            const data = await this.loadData(SETTINGS_FILE);
            if (data && typeof data === "object" && !Array.isArray(data)) {
                if (typeof data.enabled === "boolean") {
                    this.settings.enabled = data.enabled;
                }
                if (typeof data.lineNumbers === "boolean") {
                    this.settings.lineNumbers = data.lineNumbers;
                }
                if (typeof data.themePreset === "string") {
                    this.settings.themePreset = normalizeThemePreset(data.themePreset);
                }
                if (typeof data.foldEnabled === "boolean") {
                    this.settings.foldEnabled = data.foldEnabled;
                }
                if (data.autoFoldLines !== undefined) {
                    this.settings.autoFoldLines = normalizeAutoFoldLines(data.autoFoldLines);
                }
                if (typeof data.fixPastedCodeBlocks === "boolean") {
                    this.settings.fixPastedCodeBlocks = data.fixPastedCodeBlocks;
                }
                if (typeof data.autoDetectLang === "boolean") {
                    this.settings.autoDetectLang = data.autoDetectLang;
                }
            }
        } catch (error) {
            console.warn(`[${this.name}] load settings failed`, error);
        }
    }

    _saveSettings() {
        const data = {
            enabled: !!this.settings.enabled,
            lineNumbers: !!this.settings.lineNumbers,
            themePreset: normalizeThemePreset(this.settings.themePreset),
            foldEnabled: !!this.settings.foldEnabled,
            autoFoldLines: normalizeAutoFoldLines(this.settings.autoFoldLines),
            fixPastedCodeBlocks: !!this.settings.fixPastedCodeBlocks,
            autoDetectLang: !!this.settings.autoDetectLang,
        };
        Promise.resolve(this.saveData(SETTINGS_FILE, data)).catch((error) => {
            console.error(`[${this.name}] save settings failed`, error);
            if (!this.disposed && typeof showMessage === "function") {
                showMessage(this.i18n.saveSettingsFailed || "Failed to save settings.", 5000, "error");
            }
        });
    }

    _getThemePreset() {
        return THEME_PRESETS[normalizeThemePreset(this.settings.themePreset)];
    }

    _getPresetLabel(presetId) {
        const id = normalizeThemePreset(presetId || this.settings.themePreset);
        if (id === "classic") {
            return this.i18n.themePresetClassic || "Classic (GitHub Light / Dark+)";
        }
        return this.i18n.themePresetAntigravity || "New (Antigravity Style)";
    }

    _getPresetShortLabel(presetId) {
        const id = normalizeThemePreset(presetId || this.settings.themePreset);
        if (id === "classic") {
            return this.i18n.themeShortClassic || "Classic";
        }
        return this.i18n.themeShortAntigravity || "New";
    }

    _setThemePreset(presetId, notify) {
        if (this.disposed) {
            return;
        }
        const next = normalizeThemePreset(presetId);
        if (this.settings.themePreset === next) {
            return;
        }
        this.settings.themePreset = next;
        this._saveSettings();
        if (this.themeSelectEl) {
            this.themeSelectEl.value = next;
        }
        this._updateTopBarTitle();
        this._applySettings();
        if (notify && typeof showMessage === "function") {
            const msg = replaceTemplate(
                this.i18n.switchThemeSwitched || "Shiki code block style switched to: ${preset}",
                {preset: this._getPresetLabel(next)}
            );
            showMessage(msg, 2400, "info");
        }
    }

    _toggleThemePreset(notify) {
        const next = this.settings.themePreset === "antigravity" ? "classic" : "antigravity";
        this._setThemePreset(next, notify);
    }

    _setupTopBar() {
        if (typeof this.addTopBar !== "function") {
            return;
        }
        try {
            this.topBarEl = this.addTopBar({
                icon: TOPBAR_ICON_SVG,
                title: replaceTemplate(
                    this.i18n.switchThemeTooltip || "Switch Shiki code block style (Current: ${preset})",
                    {preset: this._getPresetLabel()}
                ),
                position: "right",
                callback: () => {
                    if (!this.disposed) {
                        this._toggleThemePreset(true);
                    }
                },
            });
            this._updateTopBarTitle();
        } catch (error) {
            console.warn(`[${this.name}] addTopBar failed`, error);
        }
    }

    _updateTopBarTitle() {
        if (!this.topBarEl) {
            return;
        }
        const title = replaceTemplate(
            this.i18n.switchThemeTooltip || "Switch Shiki code block style (Current: ${preset})",
            {preset: this._getPresetLabel()}
        );
        this.topBarEl.setAttribute("aria-label", title);
        this.topBarEl.setAttribute("title", title);
    }

    _registerCommands() {
        if (typeof this.addCommand !== "function") {
            return;
        }
        try {
            this.addCommand({
                langKey: "switchThemeCommand",
                hotkey: "",
                callback: () => {
                    if (!this.disposed) {
                        this._toggleThemePreset(true);
                    }
                },
            });
        } catch (error) {
            console.warn(`[${this.name}] addCommand failed`, error);
        }
    }

    _createCheckbox(checked, onChange) {
        const input = document.createElement("input");
        input.type = "checkbox";
        input.className = "b3-switch";
        input.checked = !!checked;
        input.addEventListener("change", () => onChange(!!input.checked));
        return input;
    }

    _setupSetting() {
        if (typeof Setting !== "function") {
            return;
        }
        try {
            this.setting = new Setting({
                confirmCallback: () => {
                    if (this.disposed) {
                        return;
                    }
                    this._applyRootSettings();
                    this._saveSettings();
                    this._scheduleStatusUpdate();
                },
                destroyCallback: () => {
                    this.statusEl = null;
                    this.themeSelectEl = null;
                    this.autoFoldInputEl = null;
                },
            });

            const statusEl = document.createElement("div");
            statusEl.className = "shiki-preview-settings__status";
            this.statusEl = statusEl;
            statusEl.textContent = this._buildStatusText();
            this.setting.addItem({
                title: this.i18n.statusTitle || "Status",
                actionElement: statusEl,
            });

            this.setting.addItem({
                title: this.i18n.enablePreview || "Enable Shiki preview",
                description: this.i18n.enablePreviewDesc || "",
                actionElement: this._createCheckbox(this.settings.enabled, (checked) => {
                    if (this.disposed || this.settings.enabled === checked) {
                        return;
                    }
                    this.settings.enabled = checked;
                    this._saveSettings();
                    this._applySettings();
                }),
            });

            const themeSelect = document.createElement("select");
            themeSelect.className = "b3-select fn__size200 shiki-preview-settings__select";
            const presets = [
                {value: "antigravity", label: this._getPresetLabel("antigravity")},
                {value: "classic", label: this._getPresetLabel("classic")},
            ];
            for (const item of presets) {
                const option = document.createElement("option");
                option.value = item.value;
                option.textContent = item.label;
                themeSelect.appendChild(option);
            }
            themeSelect.value = normalizeThemePreset(this.settings.themePreset);
            themeSelect.addEventListener("change", () => {
                if (!this.disposed) {
                    this._setThemePreset(themeSelect.value, false);
                }
            });
            this.themeSelectEl = themeSelect;
            this.setting.addItem({
                title: this.i18n.themePreset || "Highlight rules & color preset",
                description: this.i18n.themePresetDesc || "",
                actionElement: themeSelect,
            });

            this.setting.addItem({
                title: this.i18n.showLineNumbers || "Show line numbers",
                description: this.i18n.showLineNumbersDesc || "",
                actionElement: this._createCheckbox(this.settings.lineNumbers, (checked) => {
                    if (this.disposed || this.settings.lineNumbers === checked) {
                        return;
                    }
                    this.settings.lineNumbers = checked;
                    this._saveSettings();
                    this._applyRootSettings();
                    this._scheduleStatusUpdate();
                }),
            });

            this.setting.addItem({
                title: this.i18n.enableFold || "Enable code folding",
                description: this.i18n.enableFoldDesc || "",
                actionElement: this._createCheckbox(this.settings.foldEnabled, (checked) => {
                    if (this.disposed || this.settings.foldEnabled === checked) {
                        return;
                    }
                    this.settings.foldEnabled = checked;
                    this._saveSettings();
                    this._applySettings();
                }),
            });

            const autoFoldInput = document.createElement("input");
            autoFoldInput.type = "number";
            autoFoldInput.min = "0";
            autoFoldInput.max = "500";
            autoFoldInput.step = "1";
            autoFoldInput.className = "b3-text-field shiki-preview-settings__number";
            autoFoldInput.value = String(normalizeAutoFoldLines(this.settings.autoFoldLines));
            autoFoldInput.addEventListener("change", () => {
                if (this.disposed) {
                    return;
                }
                const next = normalizeAutoFoldLines(autoFoldInput.value);
                autoFoldInput.value = String(next);
                if (this.settings.autoFoldLines === next) {
                    return;
                }
                this.settings.autoFoldLines = next;
                this._saveSettings();
                for (const [block, state] of this.states) {
                    if (state.userCollapsed === null && state.previewEl && !state.editing) {
                        this._applyFoldState(block, state);
                    }
                }
                this._scheduleOverlaySync();
            });
            this.autoFoldInputEl = autoFoldInput;
            this.setting.addItem({
                title: this.i18n.autoFoldLines || "Auto-fold threshold (lines)",
                description: this.i18n.autoFoldLinesDesc || "",
                actionElement: autoFoldInput,
            });

            this.setting.addItem({
                title: this.i18n.autoDetectLang || "Auto-detect language when unspecified",
                description: this.i18n.autoDetectLangDesc || "",
                actionElement: this._createCheckbox(this.settings.autoDetectLang, (checked) => {
                    if (this.disposed || this.settings.autoDetectLang === checked) {
                        return;
                    }
                    this.settings.autoDetectLang = checked;
                    this._saveSettings();
                    this._applySettings();
                }),
            });

            this.setting.addItem({
                title: this.i18n.fixPastedCodeBlocks || "Fix pasted rich-HTML code blocks",
                description: this.i18n.fixPastedCodeBlocksDesc || "",
                actionElement: this._createCheckbox(this.settings.fixPastedCodeBlocks, (checked) => {
                    if (this.disposed || this.settings.fixPastedCodeBlocks === checked) {
                        return;
                    }
                    this.settings.fixPastedCodeBlocks = checked;
                    this._saveSettings();
                }),
            });

            const reloadButton = document.createElement("button");
            reloadButton.type = "button";
            reloadButton.className = "b3-button b3-button--outline shiki-preview-settings__reload";
            reloadButton.textContent = this.i18n.reload || "Reload";
            reloadButton.addEventListener("click", () => {
                if (!this.disposed) {
                    this._reloadPreview();
                }
            });
            this.setting.addItem({
                title: this.i18n.reload || "Reload",
                description: this.i18n.reloadDesc || "",
                actionElement: reloadButton,
            });
        } catch (error) {
            console.error(`[${this.name}] setup settings failed`, error);
        }
    }

    _applySettings() {
        if (this.disposed) {
            return;
        }
        this.epoch++;
        this._applyRootSettings();
        if (!this.settings.enabled) {
            this._disableAllPreviews();
        } else {
            this._refreshPreviews();
        }
        this._scheduleStatusUpdate();
    }

    _reloadPreview() {
        if (this.disposed) {
            return;
        }
        this.shiki = null;
        this.shikiLoading = null;
        this.shikiFailure = null;
        this.shikiSource = "";
        this.cdnShiki = null;
        this.cdnShikiLoading = null;
        this.cdnShikiFailure = null;
        this.localVendorFailed = false;
        this.reloadNonce++;
        this.loadErrorShown = false;
        this.epoch++;
        if (!this.settings.enabled) {
            this._disableAllPreviews();
            this._scheduleStatusUpdate();
            return;
        }
        this._refreshPreviews();
        this._scheduleStatusUpdate();
    }

    _applyRootSettings() {
        if (this.disposed) {
            return;
        }
        const html = document.documentElement;
        html.setAttribute(THEME_ATTR, this._isDarkMode() ? "dark" : "light");
        html.setAttribute(LINES_ATTR, this.settings.lineNumbers ? "true" : "false");
        html.setAttribute(FOLD_ATTR, this.settings.foldEnabled ? "true" : "false");
        html.setAttribute(PRESET_ATTR, normalizeThemePreset(this.settings.themePreset));
    }

    _isDarkMode() {
        const html = document.documentElement;
        const body = document.body;
        for (const el of [html, body]) {
            if (!el) {
                continue;
            }
            const value = (el.getAttribute("data-theme-mode") || el.getAttribute("data-theme") || "").trim().toLowerCase();
            if (value === "dark" || value === "1") {
                return true;
            }
            if (value === "light" || value === "0") {
                return false;
            }
        }
        const classNames = `${html.className || ""} ${body ? body.className || "" : ""}`;
        if (/(^|\s)(body--dark|theme-dark|theme--dark)(\s|$)/.test(classNames)) {
            return true;
        }
        if (/(^|\s)(body--light|theme-light|theme--light)(\s|$)/.test(classNames)) {
            return false;
        }
        try {
            const mode = window.siyuan && window.siyuan.config && window.siyuan.config.appearance
                ? window.siyuan.config.appearance.mode : undefined;
            if (mode === 1 || mode === "1" || mode === "dark") {
                return true;
            }
            if (mode === 0 || mode === "0" || mode === "light") {
                return false;
            }
        } catch (error) {
            // ignore and fall through to computed background
        }
        const target = body || html;
        if (!target || typeof window.getComputedStyle !== "function") {
            return false;
        }
        const style = window.getComputedStyle(target);
        const luminance = parseRgbLuminance(style.backgroundColor);
        if (luminance !== null) {
            return luminance < 128;
        }
        return false;
    }

    _setupThemeObserver() {
        if (typeof MutationObserver !== "function") {
            return;
        }
        const observer = new MutationObserver(() => {
            if (!this.disposed) {
                this._applyRootSettings();
            }
        });
        const options = {attributes: true, attributeFilter: ["data-theme-mode", "data-theme", "class", "style"]};
        observer.observe(document.documentElement, options);
        if (document.body) {
            observer.observe(document.body, options);
        }
        this.themeObserver = observer;
        if (typeof window.matchMedia === "function") {
            const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
            this.themeMediaQuery = mediaQuery;
            this.themeMediaHandler = () => {
                if (!this.disposed) {
                    this._applyRootSettings();
                }
            };
            if (typeof mediaQuery.addEventListener === "function") {
                mediaQuery.addEventListener("change", this.themeMediaHandler);
            } else if (typeof mediaQuery.addListener === "function") {
                mediaQuery.addListener(this.themeMediaHandler);
            }
        }
    }

    /* ------------------------------------------------------------------ */
    /* Event bus / editor watchers                                         */
    /* ------------------------------------------------------------------ */

    _bindEvents() {
        if (!this.eventBus || typeof this.eventBus.on !== "function") {
            return;
        }
        const onLoaded = (event) => this._onProtyleLoaded(event && event.detail && event.detail.protyle);
        const onDestroyed = (event) => this._onProtyleDestroyed(event && event.detail && event.detail.protyle);
        const onPaste = (event) => this._onPaste(event);
        this.eventHandlers = {
            "loaded-protyle-static": onLoaded,
            "loaded-protyle-dynamic": onLoaded,
            "switch-protyle": onLoaded,
            "switch-protyle-mode": onLoaded,
            "destroy-protyle": onDestroyed,
            "paste": onPaste,
        };
        for (const [type, handler] of Object.entries(this.eventHandlers)) {
            this.eventBus.on(type, handler);
        }
    }

    _onPaste(event) {
        if (this.disposed || !this.settings.fixPastedCodeBlocks || !event || event.defaultPrevented) {
            return;
        }
        const detail = event.detail;
        if (!detail || typeof detail.resolve !== "function" || typeof detail.textHTML !== "string" || !detail.textHTML) {
            return;
        }
        const cleanedHTML = sanitizePastedCodeBlockHtml(detail.textHTML);
        if (!cleanedHTML || cleanedHTML === detail.textHTML) {
            return;
        }
        event.preventDefault();
        const payload = {
            textHTML: cleanedHTML,
            textPlain: typeof detail.textPlain === "string" ? detail.textPlain : "",
        };
        if (detail.files !== undefined) {
            payload.files = detail.files;
        }
        detail.resolve(payload);
    }

    _unbindEvents() {
        if (this.eventBus && typeof this.eventBus.off === "function") {
            for (const [type, handler] of Object.entries(this.eventHandlers)) {
                this.eventBus.off(type, handler);
            }
        }
        this.eventHandlers = {};
    }

    _onProtyleLoaded(protyle) {
        if (this.disposed || !protyle) {
            return;
        }
        let root = null;
        try {
            root = protyle.wysiwyg && protyle.wysiwyg.element;
        } catch (error) {
            root = null;
        }
        if (root instanceof Element) {
            this._watchRoot(root);
        }
    }

    _onProtyleDestroyed(protyle) {
        if (!protyle) {
            return;
        }
        try {
            const root = protyle.wysiwyg && protyle.wysiwyg.element;
            if (root instanceof Element) {
                this._unwatchRoot(root);
            }
        } catch (error) {
            // ignore incomplete protyle objects during teardown
        }
    }

    _scanAllOpenEditors() {
        const roots = new Set();
        try {
            if (typeof siyuan.getAllEditor === "function") {
                const editors = siyuan.getAllEditor() || [];
                for (const protyle of editors) {
                    const root = protyle && protyle.wysiwyg && protyle.wysiwyg.element;
                    if (root instanceof Element) {
                        roots.add(root);
                    }
                }
            }
        } catch (error) {
            console.warn(`[${this.name}] getAllEditor failed`, error);
        }
        document.querySelectorAll(".protyle-wysiwyg").forEach((root) => roots.add(root));
        for (const root of roots) {
            this._watchRoot(root);
        }
    }

    _watchRoot(root) {
        if (this.disposed || !(root instanceof Element)) {
            return;
        }
        const existing = this.watchers.get(root);
        if (existing) {
            this._scanRoot(root);
            return;
        }
        const watcher = {timer: 0, observer: null};
        watcher.observer = new MutationObserver(() => {
            if (this.disposed) {
                return;
            }
            if (watcher.timer) {
                clearTimeout(watcher.timer);
            }
            watcher.timer = window.setTimeout(() => {
                watcher.timer = 0;
                if (!this.disposed && root.isConnected) {
                    this._scanRoot(root);
                }
            }, 100);
        });
        watcher.observer.observe(root, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ["style", "linewrap", "ligatures", "data-subtype"],
        });
        this.watchers.set(root, watcher);
        if (this.resizeObserver) {
            this.resizeObserver.observe(root);
        }
        this._scanRoot(root);
    }

    _unwatchRoot(root) {
        const watcher = this.watchers.get(root);
        if (!watcher) {
            return;
        }
        if (watcher.timer) {
            clearTimeout(watcher.timer);
        }
        watcher.observer.disconnect();
        if (this.resizeObserver) {
            this.resizeObserver.unobserve(root);
        }
        this.watchers.delete(root);
        for (const [block, state] of Array.from(this.states.entries())) {
            if (root.contains(block)) {
                this._destroyState(block, state);
            }
        }
        this._pruneUnusedLocalLayers();
    }

    _scanAllRoots() {
        for (const root of this.watchers.keys()) {
            if (root.isConnected) {
                this._scanRoot(root);
            }
        }
    }

    /* ------------------------------------------------------------------ */
    /* Block state management                                              */
    /* ------------------------------------------------------------------ */

    _ensureState(block) {
        const state = {
            block,
            previewEl: null,
            key: "",
            codeSignature: "",
            status: "idle",
            visible: false,
            editing: this._isBlockFocused(block),
            queued: false,
            rendering: false,
            needsRender: false,
            focusPreviewAfterRender: false,
            pendingKey: "",
            intersectionObserver: null,
            lineCount: 0,
            userCollapsed: null,
            collapsed: false,
            innerFolds: new Set(),
            foldRanges: new Map(),
            hljsEl: null,
            padTop: 0,
            lastGeom: null,
        };
        this.states.set(block, state);
        if (this.resizeObserver) {
            this.resizeObserver.observe(block);
        }
        if (typeof IntersectionObserver === "function") {
            state.intersectionObserver = new IntersectionObserver((entries) => {
                if (this.disposed || this.states.get(block) !== state) {
                    return;
                }
                for (const entry of entries) {
                    if (entry.target !== block) {
                        continue;
                    }
                    state.visible = entry.isIntersecting;
                    if (entry.isIntersecting && this.settings.enabled && !state.editing) {
                        this._requestRender(block);
                    }
                }
            }, {root: null, rootMargin: "640px 0px", threshold: 0});
            state.intersectionObserver.observe(block);
        } else {
            state.visible = true;
            this._requestRender(block, true);
        }
        return state;
    }

    _destroyState(block, state) {
        if (!state) {
            return;
        }
        this.states.delete(block);
        if (this.resizeObserver) {
            this.resizeObserver.unobserve(block);
        }
        if (state.intersectionObserver) {
            state.intersectionObserver.disconnect();
            state.intersectionObserver = null;
        }
        this._clearPreviewVisuals(block, state);
        state.previewEl = null;
        state.needsRender = false;
        state.editing = false;
        state.status = "idle";
        state.key = "";
    }

    _sweepStates() {
        for (const [block, state] of Array.from(this.states.entries())) {
            if (!block.isConnected || !block.classList.contains("code-block") || !getDirectChild(block, "hljs")) {
                this._destroyState(block, state);
            }
        }
    }

    _scanRoot(root) {
        if (this.disposed || !(root instanceof Element) || !root.isConnected) {
            return;
        }
        this._sweepStates();
        const blocks = root.querySelectorAll(BLOCK_SELECTOR);
        for (let i = 0; i < blocks.length; i++) {
            const block = blocks[i];
            if (!this.settings.enabled) {
                continue;
            }
            const existing = this.states.get(block);
            if (!existing) {
                this._ensureState(block);
                continue;
            }
            if (existing.editing || existing.queued || existing.rendering) {
                continue;
            }
            const info = this._getBlockInfo(block);
            if (!info) {
                this._clearPreviewVisuals(block, existing);
                existing.key = "";
                existing.status = "idle";
                continue;
            }
            const key = makeKey(info, this.settings.themePreset, this.settings.foldEnabled, this.settings.autoDetectLang);
            if (existing.status === "ready" && existing.key === key && existing.previewEl &&
                existing.previewEl.isConnected && block.classList.contains(BLOCK_CLASS)) {
                this._copyNativeTypography(info, existing.previewEl);
                continue;
            }
            if (existing.status === "ready" && existing.previewEl) {
                this._clearPreviewVisuals(block, existing);
                existing.status = "idle";
            }
            if ((existing.status === "unsupported" || existing.status === "failed") && existing.key === key) {
                if (block.classList.contains(BLOCK_CLASS)) {
                    this._clearPreviewVisuals(block, existing);
                }
                continue;
            }
            if (existing.visible) {
                this._requestRender(block, true);
            } else {
                if (existing.previewEl) {
                    this._clearPreviewVisuals(block, existing);
                }
                existing.key = key;
                existing.status = "idle";
            }
        }
        this._scheduleOverlaySync();
    }

    _clearBlockFoldLayout(block) {
        if (!block) {
            return;
        }
        block.classList.remove(COLLAPSED_CLASS, INNER_FOLDED_CLASS, HAS_FOLD_BAR_CLASS);
        block.style.removeProperty("--shiki-collapsed-height");
        block.style.removeProperty("--shiki-inner-fold-height");
    }

    _clearPreviewVisuals(block, state) {
        if (state && state.previewEl && state.previewEl.parentNode) {
            state.previewEl.parentNode.removeChild(state.previewEl);
        }
        if (state) {
            state.previewEl = null;
            state.lastGeom = null;
        }
        block.classList.remove(BLOCK_CLASS, HOVER_CLASS);
        this._clearBlockFoldLayout(block);
    }

    _ensureLayer() {
        if (!this.layer) {
            const layer = document.createElement("div");
            layer.className = "shiki-preview-layer";
            layer.setAttribute("data-shiki-preview-layer", "1");
            document.body.appendChild(layer);
            this.layer = layer;
        } else if (!this.layer.isConnected) {
            document.body.appendChild(this.layer);
        }
        return this.layer;
    }

    _getScrollHost(block) {
        if (!block || typeof block.closest !== "function") {
            return null;
        }
        const host = block.closest(".protyle-content");
        if (host instanceof Element && host.isConnected) {
            return host;
        }
        return null;
    }

    _ensureLocalLayer(host) {
        let layer = this.localLayers.get(host);
        if (!layer) {
            layer = document.createElement("div");
            layer.className = "shiki-preview-layer shiki-preview-layer--local";
            layer.setAttribute("data-shiki-preview-layer", "1");
            layer.setAttribute("contenteditable", "false");
            host.classList.add(HOST_CLASS);
            host.appendChild(layer);
            this.localLayers.set(host, layer);
        } else {
            if (!host.classList.contains(HOST_CLASS)) {
                host.classList.add(HOST_CLASS);
            }
            if (layer.parentNode !== host) {
                host.appendChild(layer);
            }
        }
        return layer;
    }

    _clearAllLocalLayers() {
        for (const [host, layer] of Array.from(this.localLayers.entries())) {
            if (layer && layer.parentNode) {
                layer.parentNode.removeChild(layer);
            }
            if (host) {
                host.classList.remove(HOST_CLASS);
            }
        }
        this.localLayers.clear();
    }

    _pruneUnusedLocalLayers() {
        for (const [host, layer] of Array.from(this.localLayers.entries())) {
            if (!host || !host.isConnected || !layer || layer.childElementCount === 0) {
                if (layer && layer.parentNode) {
                    layer.parentNode.removeChild(layer);
                }
                if (host) {
                    host.classList.remove(HOST_CLASS);
                }
                this.localLayers.delete(host);
            }
        }
    }

    _handleViewportChange(event) {
        if (this.disposed) {
            return;
        }
        // Local scroll-locked overlays move natively on the GPU compositor with .protyle-content.
        // Skip redundant JS reposition passes when scrolling a pure local .protyle-content host.
        if (event && event.type === "scroll" && event.target instanceof Element && this.localLayers.has(event.target)) {
            let needsSync = false;
            for (const [block, state] of this.states) {
                if (!state.previewEl || state.editing) {
                    continue;
                }
                if (!state.previewEl.classList.contains("shiki-preview--local")) {
                    needsSync = true;
                    break;
                }
                if (event.target.contains(block) && state.hasInnerClip) {
                    needsSync = true;
                    break;
                }
            }
            if (!needsSync) {
                return;
            }
        }
        this._scheduleOverlaySync();
    }

    _setupResizeObserver() {
        if (typeof ResizeObserver !== "function") {
            return;
        }
        this.resizeObserver = new ResizeObserver(() => {
            if (!this.disposed) {
                this._scheduleOverlaySync();
            }
        });
    }

    _setGlobalThemeVars(vars) {
        if (!vars) {
            return;
        }
        const style = document.documentElement.style;
        style.setProperty("--shiki-preview-light-bg", vars.lightBg);
        style.setProperty("--shiki-preview-light-fg", vars.lightFg);
        style.setProperty("--shiki-preview-dark-bg", vars.darkBg);
        style.setProperty("--shiki-preview-dark-fg", vars.darkFg);
    }

    _clearGlobalThemeVars() {
        const style = document.documentElement.style;
        style.removeProperty("--shiki-preview-light-bg");
        style.removeProperty("--shiki-preview-light-fg");
        style.removeProperty("--shiki-preview-dark-bg");
        style.removeProperty("--shiki-preview-dark-fg");
    }

    _copyNativeTypography(info, preview) {
        if (!info || !info.hljs || !preview || typeof window.getComputedStyle !== "function") {
            return;
        }
        const style = window.getComputedStyle(info.hljs);
        preview.style.fontFamily = style.fontFamily;
        preview.style.fontSize = style.fontSize;
        preview.style.fontWeight = style.fontWeight;
        preview.style.lineHeight = style.lineHeight;
        preview.style.letterSpacing = style.letterSpacing;
        preview.style.tabSize = style.tabSize || "4";
        preview.style.fontVariantLigatures = style.fontVariantLigatures;
    }

    _scheduleOverlaySync() {
        if (this.disposed) {
            return;
        }
        if (this.overlaySyncRaf) {
            return;
        }
        if (typeof window.requestAnimationFrame !== "function") {
            this._syncAllOverlays();
            return;
        }
        this.overlaySyncRaf = window.requestAnimationFrame(() => {
            this.overlaySyncRaf = 0;
            if (!this.disposed) {
                this._syncAllOverlays();
            }
        });
    }

    _syncAllOverlays() {
        this.clipCache = new Map();
        this.hostRectCache = new Map();
        const plans = [];
        try {
            // Pass 1 (READ ONLY): gather all layout metrics without interleaving DOM writes.
            for (const [block, state] of this.states) {
                if (!state.previewEl) {
                    continue;
                }
                plans.push(this._measureOverlay(block, state));
            }
        } finally {
            this.clipCache = null;
            this.hostRectCache = null;
        }
        // Pass 2 (WRITE ONLY): apply only changed styles.
        for (let i = 0; i < plans.length; i++) {
            this._applyOverlayPlan(plans[i]);
        }
    }

    _getInnerClipAncestors(block, host) {
        const cached = this.clipAncestors && this.clipAncestors.get(block);
        if (cached && cached.host === host && cached.list.every((item) => item.el.isConnected)) {
            return cached.list;
        }
        const list = [];
        let el = block.parentElement;
        while (el && el !== host && el !== document.body && el !== document.documentElement) {
            const style = window.getComputedStyle(el);
            const clipsX = ["hidden", "clip", "auto", "scroll", "overlay"].includes(style.overflowX);
            const clipsY = ["hidden", "clip", "auto", "scroll", "overlay"].includes(style.overflowY);
            if (clipsX || clipsY) {
                list.push({el, clipsX, clipsY});
            }
            el = el.parentElement;
        }
        if (this.clipAncestors) {
            this.clipAncestors.set(block, {host, list});
        }
        return list;
    }

    _getClipAncestors(block, protyle) {
        const key = protyle || block;
        const cached = this.clipAncestors && this.clipAncestors.get(key);
        if (cached && Array.isArray(cached) && cached.every((item) => item.el.isConnected)) {
            return cached;
        }
        const list = [];
        let el = block.parentElement;
        while (el && el !== document.body && el !== document.documentElement) {
            const style = window.getComputedStyle(el);
            const clipsX = ["hidden", "clip", "auto", "scroll", "overlay"].includes(style.overflowX);
            const clipsY = ["hidden", "clip", "auto", "scroll", "overlay"].includes(style.overflowY);
            if (clipsX || clipsY) {
                list.push({el, clipsX, clipsY});
            }
            el = el.parentElement;
        }
        if (this.clipAncestors) {
            this.clipAncestors.set(key, list);
        }
        return list;
    }

    _getEditorClipRect(block) {
        const protyle = block.closest(".protyle");
        const cacheKey = protyle || document.body;
        if (this.clipCache && this.clipCache.has(cacheKey)) {
            return this.clipCache.get(cacheKey);
        }
        let top = 0;
        let left = 0;
        let bottom = window.innerHeight;
        let right = window.innerWidth;
        const ancestors = this._getClipAncestors(block, protyle);
        for (let i = 0; i < ancestors.length; i++) {
            const item = ancestors[i];
            const rect = item.el.getBoundingClientRect();
            if (item.clipsY) {
                top = Math.max(top, rect.top);
                bottom = Math.min(bottom, rect.bottom);
            }
            if (item.clipsX) {
                left = Math.max(left, rect.left);
                right = Math.min(right, rect.right);
            }
        }
        if (protyle) {
            const protyleRect = protyle.getBoundingClientRect();
            top = Math.max(top, protyleRect.top);
            left = Math.max(left, protyleRect.left);
            bottom = Math.min(bottom, protyleRect.bottom);
            right = Math.min(right, protyleRect.right);
            // 头部的面包屑等粘性栏覆盖在滚动内容之上，预览也不能盖住它们。
            const chrome = protyle.querySelector(".protyle-breadcrumb");
            if (chrome) {
                const chromeRect = chrome.getBoundingClientRect();
                if (chromeRect.height > 0 && chromeRect.width > 0 &&
                    chromeRect.bottom > top && chromeRect.top < bottom &&
                    chromeRect.left < right && chromeRect.right > left) {
                    top = Math.max(top, chromeRect.bottom);
                }
            }
        }
        const result = {top, left, bottom, right};
        if (this.clipCache) {
            this.clipCache.set(cacheKey, result);
        }
        return result;
    }

    _isMaxHeightBlock(block) {
        return (block.getAttribute("style") || "").includes("max-height:");
    }

    _getBlockHljs(block, state) {
        if (state && state.hljsEl && state.hljsEl.isConnected && block.contains(state.hljsEl)) {
            return state.hljsEl;
        }
        const hljs = getDirectChild(block, "hljs") || block.querySelector(".hljs");
        if (state) {
            state.hljsEl = hljs;
        }
        return hljs;
    }

    _measureOverlay(block, state) {
        const preview = state.previewEl;
        if (!preview || this.disposed || !this.settings.enabled || state.editing ||
            !block.isConnected || !block.classList.contains(BLOCK_CLASS)) {
            return {state, preview, visible: false};
        }
        const hljs = this._getBlockHljs(block, state);
        if (!hljs) {
            return {state, preview, visible: false};
        }
        const rect = hljs.getBoundingClientRect();
        if (!rect || rect.width <= 1 || rect.height <= 1) {
            return {state, preview, visible: false};
        }
        const maxHeight = this._isMaxHeightBlock(block);
        const padTop = maxHeight ? 0 : (state.padTop || 0);
        const viewTop = rect.top + padTop;
        const height = rect.height - padTop;
        if (height <= 1) {
            return {state, preview, visible: false};
        }
        const viewLeft = rect.left;
        const width = rect.width;

        const host = this._getScrollHost(block);
        if (host) {
            let hostMetrics = this.hostRectCache ? this.hostRectCache.get(host) : null;
            if (!hostMetrics) {
                const hr = host.getBoundingClientRect();
                hostMetrics = {
                    left: hr.left,
                    top: hr.top,
                    scrollLeft: host.scrollLeft,
                    scrollTop: host.scrollTop,
                    clientLeft: host.clientLeft || 0,
                    clientTop: host.clientTop || 0,
                };
                if (this.hostRectCache) {
                    this.hostRectCache.set(host, hostMetrics);
                }
            }
            const left = viewLeft - hostMetrics.left + hostMetrics.scrollLeft - hostMetrics.clientLeft;
            const top = viewTop - hostMetrics.top + hostMetrics.scrollTop - hostMetrics.clientTop;

            // Check only intermediate clipping containers strictly inside host (host clips natively).
            const innerClips = this._getInnerClipAncestors(block, host);
            state.hasInnerClip = innerClips.length > 0;
            let clipPath = "";
            if (innerClips.length > 0) {
                let cTop = -Infinity;
                let cLeft = -Infinity;
                let cBottom = Infinity;
                let cRight = Infinity;
                for (let i = 0; i < innerClips.length; i++) {
                    const item = innerClips[i];
                    const cr = item.el.getBoundingClientRect();
                    if (item.clipsY) {
                        cTop = Math.max(cTop, cr.top);
                        cBottom = Math.min(cBottom, cr.bottom);
                    }
                    if (item.clipsX) {
                        cLeft = Math.max(cLeft, cr.left);
                        cRight = Math.min(cRight, cr.right);
                    }
                }
                const viewRight = viewLeft + width;
                const viewBottom = viewTop + height;
                const visibleTop = Math.max(viewTop, cTop);
                const visibleLeft = Math.max(viewLeft, cLeft);
                const visibleBottom = Math.min(viewBottom, cBottom);
                const visibleRight = Math.min(viewRight, cRight);
                if (visibleBottom - visibleTop <= 1 || visibleRight - visibleLeft <= 1) {
                    return {state, preview, host, local: true, visible: false};
                }
                const insetTop = Math.max(0, visibleTop - viewTop);
                const insetBottom = Math.max(0, viewBottom - visibleBottom);
                const insetLeft = Math.max(0, visibleLeft - viewLeft);
                const insetRight = Math.max(0, viewRight - visibleRight);
                if (insetTop > 0 || insetBottom > 0 || insetLeft > 0 || insetRight > 0) {
                    clipPath = `inset(${insetTop}px ${insetRight}px ${insetBottom}px ${insetLeft}px)`;
                }
            }
            return {state, preview, host, local: true, visible: true, left, top, width, height, clipPath, maxHeight};
        }

        // Fixed fallback for blocks rendered outside .protyle-content.
        state.hasInnerClip = false;
        const right = viewLeft + width;
        const bottom = viewTop + height;
        const clipRect = this._getEditorClipRect(block);
        const visibleTop = Math.max(viewTop, clipRect.top);
        const visibleLeft = Math.max(viewLeft, clipRect.left);
        const visibleBottom = Math.min(bottom, clipRect.bottom);
        const visibleRight = Math.min(right, clipRect.right);
        if (visibleBottom - visibleTop <= 1 || visibleRight - visibleLeft <= 1) {
            return {state, preview, local: false, visible: false};
        }
        const insetTop = Math.max(0, visibleTop - viewTop);
        const insetBottom = Math.max(0, bottom - visibleBottom);
        const insetLeft = Math.max(0, visibleLeft - viewLeft);
        const insetRight = Math.max(0, right - visibleRight);
        const clipPath = (insetTop > 0 || insetBottom > 0 || insetLeft > 0 || insetRight > 0)
            ? `inset(${insetTop}px ${insetRight}px ${insetBottom}px ${insetLeft}px)`
            : "";
        return {state, preview, local: false, visible: true, left: viewLeft, top: viewTop, width, height, clipPath, maxHeight};
    }

    _applyOverlayPlan(plan) {
        if (!plan || !plan.preview) {
            return;
        }
        const {state, preview} = plan;
        const prev = state.lastGeom;
        if (!plan.visible) {
            if (!prev || prev.visible) {
                preview.style.display = "none";
                state.lastGeom = {visible: false};
            }
            return;
        }
        if (plan.local && plan.host) {
            const localLayer = this._ensureLocalLayer(plan.host);
            if (preview.parentNode !== localLayer) {
                localLayer.appendChild(preview);
            }
            if (!preview.classList.contains("shiki-preview--local")) {
                preview.classList.add("shiki-preview--local");
                preview.style.removeProperty("transform");
            }
        } else {
            const globalLayer = this._ensureLayer();
            if (preview.parentNode !== globalLayer) {
                globalLayer.appendChild(preview);
            }
            if (preview.classList.contains("shiki-preview--local")) {
                preview.classList.remove("shiki-preview--local");
                preview.style.left = "0";
                preview.style.top = "0";
            }
        }
        const maxHeightAttr = plan.maxHeight ? "true" : "false";
        if (!prev || prev.maxHeightAttr !== maxHeightAttr) {
            preview.setAttribute("data-max-height", maxHeightAttr);
        }
        if (plan.local) {
            if (!prev || !prev.local || Math.abs(prev.left - plan.left) > 0.25) {
                preview.style.left = `${plan.left}px`;
            }
            if (!prev || !prev.local || Math.abs(prev.top - plan.top) > 0.25) {
                preview.style.top = `${plan.top}px`;
            }
        } else {
            const transform = `translate3d(${plan.left}px, ${plan.top}px, 0)`;
            if (!prev || prev.local || prev.transform !== transform) {
                preview.style.transform = transform;
            }
        }
        if (!prev || Math.abs(prev.width - plan.width) > 0.25) {
            preview.style.width = `${plan.width}px`;
        }
        if (!prev || Math.abs(prev.height - plan.height) > 0.25) {
            preview.style.height = `${plan.height}px`;
        }
        if (!prev || prev.clipPath !== plan.clipPath) {
            if (plan.clipPath) {
                preview.style.clipPath = plan.clipPath;
            } else {
                preview.style.removeProperty("clip-path");
            }
        }
        if (!prev || !prev.visible) {
            preview.style.display = "block";
        }
        state.lastGeom = {
            visible: true,
            local: !!plan.local,
            left: plan.left,
            top: plan.top,
            transform: plan.local ? "" : `translate3d(${plan.left}px, ${plan.top}px, 0)`,
            width: plan.width,
            height: plan.height,
            clipPath: plan.clipPath,
            maxHeightAttr,
        };
    }

    _positionOverlay(block, state) {
        const plan = this._measureOverlay(block, state);
        this._applyOverlayPlan(plan);
    }

    _disableAllPreviews() {
        for (const [block, state] of this.states) {
            this._clearPreviewVisuals(block, state);
            state.status = "idle";
            state.key = "";
            state.needsRender = false;
        }
        this._clearAllLocalLayers();
    }

    _refreshPreviews() {
        if (this.disposed || !this.settings.enabled) {
            return;
        }
        for (const [block, state] of this.states) {
            if (!block.isConnected) {
                continue;
            }
            if (state.editing) {
                state.key = "";
                state.needsRender = false;
                continue;
            }
            this._clearPreviewVisuals(block, state);
            state.status = "idle";
            state.key = "";
            state.needsRender = false;
            if (state.visible) {
                this._requestRender(block, true);
            }
        }
        this._scanAllRoots();
    }

    /* ------------------------------------------------------------------ */
    /* Rendering                                                           */
    /* ------------------------------------------------------------------ */

    _isCurrent(block, state) {
        return this.states.get(block) === state && block.isConnected;
    }

    _getBlockInfo(block) {
        if (!(block instanceof Element) || !block.isConnected) {
            return null;
        }
        let hljs = getDirectChild(block, "hljs");
        if (!hljs) {
            hljs = block.querySelector(".hljs");
        }
        if (!hljs) {
            return null;
        }
        const editable = hljs.querySelector('[contenteditable="true"]') || hljs.lastElementChild;
        if (!(editable instanceof Element)) {
            return null;
        }
        const langEl = block.querySelector(".protyle-action__language");
        let langRaw = langEl ? String(langEl.textContent || "").trim() : "";
        if (!langRaw) {
            langRaw = String(block.getAttribute("data-subtype") || "").trim();
        }
        const code = normalizeCode(editable.textContent || "");
        const wrapAttr = block.getAttribute("linewrap");
        const editorConfig = window.siyuan && window.siyuan.config && window.siyuan.config.editor;
        const wrap = wrapAttr === "true" || (wrapAttr !== "false" && !!(editorConfig && editorConfig.codeLineWrap));
        return {block, hljs, editable, langRaw, code, wrap};
    }

    _requestRender(block, force) {
        if (this.disposed || !this.settings.enabled) {
            return;
        }
        const state = this.states.get(block);
        if (!state || state.editing || !block.isConnected) {
            return;
        }
        const info = this._getBlockInfo(block);
        if (!info) {
            return;
        }
        const key = makeKey(info, this.settings.themePreset, this.settings.foldEnabled, this.settings.autoDetectLang);
        if (!force && state.key === key && state.status === "ready" && state.previewEl &&
            state.previewEl.isConnected && block.classList.contains(BLOCK_CLASS)) {
            return;
        }
        if (!force && state.key === key && (state.status === "unsupported" || state.status === "failed")) {
            return;
        }
        if (state.queued || state.rendering) {
            if (force || key !== state.pendingKey) {
                state.pendingKey = key;
                state.needsRender = true;
            }
            return;
        }
        state.pendingKey = key;
        this._enqueueRender(block);
    }

    _enqueueRender(block) {
        const state = this.states.get(block);
        if (!state) {
            return;
        }
        if (state.queued || state.rendering) {
            state.needsRender = true;
            return;
        }
        state.queued = true;
        this.renderQueue.push(block);
        this._drainRenderQueue();
    }

    _drainRenderQueue() {
        if (this.disposed) {
            return;
        }
        while (this.renderActive < MAX_CONCURRENT_RENDERS && this.renderQueue.length > 0) {
            const block = this.renderQueue.shift();
            const state = this.states.get(block);
            if (!state) {
                continue;
            }
            state.queued = false;
            state.rendering = true;
            state.needsRender = false;
            this.renderActive++;
            Promise.resolve()
                .then(() => this._renderBlock(block, state))
                .catch((error) => {
                    if (!this.disposed) {
                        console.warn(`[${this.name}] render block failed`, error);
                    }
                })
                .finally(() => {
                    state.rendering = false;
                    this.renderActive = Math.max(0, this.renderActive - 1);
                    const latest = this.states.get(block);
                    if (latest && latest === state && latest.needsRender && !this.disposed && this.settings.enabled) {
                        latest.needsRender = false;
                        this._enqueueRender(block);
                    }
                    if (!this.disposed) {
                        this._drainRenderQueue();
                    }
                });
        }
    }

    async _renderBlock(block, state) {
        if (this.disposed || !this.settings.enabled || !this._isCurrent(block, state)) {
            return;
        }
        const epoch = this.epoch;
        const info = this._getBlockInfo(block);
        if (!info) {
            return;
        }
        const key = makeKey(info, this.settings.themePreset, this.settings.foldEnabled, this.settings.autoDetectLang);
        state.pendingKey = key;
        const rawLangKey = normalizeLangKey(info.langRaw);
        let effectiveLangRaw = info.langRaw;
        let detectedLang = "";
        if (!rawLangKey && this.settings.autoDetectLang) {
            const guessed = detectCodeLanguage(info.code);
            if (guessed) {
                effectiveLangRaw = guessed;
                detectedLang = guessed;
            }
        }
        const langKey = normalizeLangKey(effectiveLangRaw);
        const preset = this._getThemePreset();

        if (PLAIN_LANGUAGES.has(langKey)) {
            const built = this._buildPreviewDom(
                info.code.split("\n"),
                {lightBg: preset.lightBg, lightFg: preset.lightFg, darkBg: preset.darkBg, darkFg: preset.darkFg},
                false,
                info
            );
            this._applyPreview(block, state, built, key, epoch);
            return;
        }

        let shiki;
        try {
            shiki = await this._loadShiki();
        } catch (error) {
            if (!this.disposed) {
                this._markInactive(block, state, key, "failed");
            }
            return;
        }
        if (this.disposed || !this.settings.enabled || epoch !== this.epoch ||
            !this._isCurrent(block, state) || state.editing) {
            return;
        }
        const latest = this._getBlockInfo(block);
        if (!latest) {
            return;
        }
        const latestKey = makeKey(latest, this.settings.themePreset, this.settings.foldEnabled, this.settings.autoDetectLang);
        if (latestKey !== key) {
            state.pendingKey = latestKey;
            state.needsRender = true;
            return;
        }
        let isCdnShiki = this.shikiSource === "cdn";
        let shikiLang = this._resolveShikiLanguage(shiki, effectiveLangRaw);
        if (!shikiLang) {
            let cdnShiki;
            try {
                cdnShiki = await this._loadCdnShiki();
            } catch (error) {
                if (!this.disposed) {
                    console.warn(`[${this.name}] online Shiki fallback failed for "${effectiveLangRaw}"`, error);
                    this._markInactive(block, state, key, "failed");
                }
                return;
            }
            if (this.disposed || !this.settings.enabled || epoch !== this.epoch ||
                !this._isCurrent(block, state) || state.editing) {
                return;
            }
            const afterCdn = this._getBlockInfo(block);
            if (!afterCdn) {
                return;
            }
            const afterCdnKey = makeKey(afterCdn, this.settings.themePreset, this.settings.foldEnabled, this.settings.autoDetectLang);
            if (afterCdnKey !== key) {
                state.pendingKey = afterCdnKey;
                state.needsRender = true;
                return;
            }
            shiki = cdnShiki;
            isCdnShiki = true;
            shikiLang = this._resolveShikiLanguage(shiki, effectiveLangRaw);
            if (!shikiLang) {
                this._markInactive(block, state, key, "unsupported");
                return;
            }
        }
        const shikiThemes = this._resolveThemesForShiki(preset, isCdnShiki);
        let html;
        try {
            html = await shiki.codeToHtml(latest.code, {
                lang: shikiLang,
                themes: shikiThemes,
                defaultColor: "light",
            });
        } catch (error) {
            if (isCdnShiki && preset.id !== "classic") {
                try {
                    const classic = THEME_PRESETS.classic;
                    html = await shiki.codeToHtml(latest.code, {
                        lang: shikiLang,
                        themes: {light: classic.light, dark: classic.dark},
                        defaultColor: "light",
                    });
                } catch (fallbackError) {
                    if (!this.disposed) {
                        console.warn(`[${this.name}] Shiki highlight failed for "${effectiveLangRaw}"`, fallbackError);
                        this._markInactive(block, state, key, "failed");
                    }
                    return;
                }
            } else {
                if (!this.disposed) {
                    console.warn(`[${this.name}] Shiki highlight failed for "${effectiveLangRaw}"`, error);
                    this._markInactive(block, state, key, "failed");
                }
                return;
            }
        }
        if (this.disposed || !this.settings.enabled || epoch !== this.epoch ||
            !this._isCurrent(block, state) || state.editing) {
            return;
        }
        const after = this._getBlockInfo(block);
        if (!after) {
            return;
        }
        const afterKey = makeKey(after, this.settings.themePreset, this.settings.foldEnabled, this.settings.autoDetectLang);
        if (afterKey !== key) {
            state.pendingKey = afterKey;
            state.needsRender = true;
            return;
        }
        const effectiveInfo = detectedLang ? {...after, langRaw: effectiveLangRaw, detectedLang} : after;
        let built;
        try {
            built = this._buildPreviewFromShikiHtml(html, effectiveInfo, preset);
        } catch (error) {
            console.warn(`[${this.name}] parse Shiki output failed`, error);
            this._markInactive(block, state, key, "failed");
            return;
        }
        this._applyPreview(block, state, built, key, epoch);
    }

    _resolveThemesForShiki(preset, isCdnShiki) {
        if (!isCdnShiki || preset.id === "classic") {
            return {light: preset.light, dark: preset.dark};
        }
        const custom = this.shiki && this.shiki.customThemes;
        if (custom && custom[preset.light] && custom[preset.dark]) {
            return {light: custom[preset.light], dark: custom[preset.dark]};
        }
        const classic = THEME_PRESETS.classic;
        return {light: classic.light, dark: classic.dark};
    }

    _getLocalShikiUrl() {
        const base = `${window.location.origin}/plugins/${encodeURIComponent(this.name)}/vendor/shiki-entry.js`;
        return base + (this.reloadNonce ? `?r=${this.reloadNonce}` : "");
    }

    _importModule(url) {
        return dynamicImport(url);
    }

    _acceptShiki(mod, source) {
        if (!mod || typeof mod.codeToHtml !== "function") {
            throw new Error("Shiki module has no codeToHtml export");
        }
        if (this.disposed) {
            throw new Error("Plugin disposed");
        }
        this.shiki = mod;
        this.shikiSource = source;
        this.shikiLoading = null;
        this.shikiFailure = null;
        this._scheduleStatusUpdate();
        return mod;
    }

    _loadShiki() {
        if (this.shiki) {
            return Promise.resolve(this.shiki);
        }
        if (this.shikiLoading) {
            return this.shikiLoading;
        }
        if (this.shikiFailure) {
            return Promise.reject(this.shikiFailure);
        }
        const remoteUrl = SHIKI_CDN_URL + (this.reloadNonce ? `?retry=${this.reloadNonce}` : "");
        const loadRemote = () => this._importModule(remoteUrl).then((mod) => this._acceptShiki(mod, "cdn"));
        const localUrl = this._getLocalShikiUrl();
        let attempt;
        if (this.localVendorFailed) {
            attempt = loadRemote();
        } else {
            attempt = this._importModule(localUrl).then((mod) => this._acceptShiki(mod, "local")).catch((error) => {
                this.localVendorFailed = true;
                console.warn(`[${this.name}] local Shiki bundle unavailable, falling back to CDN`, error);
                return loadRemote();
            });
        }
        const loading = attempt.catch((error) => {
            this.shikiLoading = null;
            const failure = error instanceof Error ? error : new Error(String(error));
            this.shikiFailure = failure;
            this._notifyLoadFailure();
            throw failure;
        });
        this.shikiLoading = loading;
        this._scheduleStatusUpdate();
        return loading;
    }

    _loadCdnShiki() {
        if (this.shikiSource === "cdn" && this.shiki) {
            return Promise.resolve(this.shiki);
        }
        if (this.cdnShiki) {
            return Promise.resolve(this.cdnShiki);
        }
        if (this.cdnShikiLoading) {
            return this.cdnShikiLoading;
        }
        if (this.cdnShikiFailure) {
            return Promise.reject(this.cdnShikiFailure);
        }
        const remoteUrl = SHIKI_CDN_URL + (this.reloadNonce ? `?retry=${this.reloadNonce}` : "");
        const loading = this._importModule(remoteUrl).then((mod) => {
            if (!mod || typeof mod.codeToHtml !== "function") {
                throw new Error("Shiki module has no codeToHtml export");
            }
            if (this.disposed) {
                throw new Error("Plugin disposed");
            }
            this.cdnShiki = mod;
            this.cdnShikiLoading = null;
            this.cdnShikiFailure = null;
            this._scheduleStatusUpdate();
            return mod;
        }).catch((error) => {
            this.cdnShikiLoading = null;
            const failure = error instanceof Error ? error : new Error(String(error));
            this.cdnShikiFailure = failure;
            this._scheduleStatusUpdate();
            throw failure;
        });
        this.cdnShikiLoading = loading;
        this._scheduleStatusUpdate();
        return loading;
    }

    _notifyLoadFailure() {
        this._scheduleStatusUpdate();
        if (this.disposed || this.loadErrorShown) {
            return;
        }
        this.loadErrorShown = true;
        if (typeof showMessage === "function") {
            showMessage(this.i18n.shikiLoadFailed || "Shiki failed to load; using native highlighting.", 8000, "error");
        }
    }

    _resolveShikiLanguage(shiki, langRaw) {
        if (!shiki) {
            return null;
        }
        const key = normalizeLangKey(langRaw);
        const candidates = [key];
        const alias = LANGUAGE_ALIASES[key];
        if (alias) {
            candidates.push(alias);
        }
        const infos = Array.isArray(shiki.bundledLanguagesInfo) ? shiki.bundledLanguagesInfo : null;
        if (infos) {
            for (const candidate of candidates) {
                if (!candidate) {
                    continue;
                }
                const found = infos.find((item) => item && (
                    item.id === candidate ||
                    (Array.isArray(item.aliases) && item.aliases.includes(candidate))
                ));
                if (found && found.id) {
                    return found.id;
                }
            }
        }
        const bundled = shiki.bundledLanguages;
        if (bundled) {
            for (const candidate of candidates) {
                if (candidate && Object.prototype.hasOwnProperty.call(bundled, candidate)) {
                    return candidate;
                }
            }
        }
        return null;
    }

    _buildPreviewFromShikiHtml(html, info, preset) {
        const activePreset = preset || this._getThemePreset();
        const template = document.createElement("template");
        template.innerHTML = String(html || "");
        const pre = template.content.querySelector("pre");
        const codeEl = pre && pre.querySelector("code");
        if (!pre || !codeEl) {
            throw new Error("Shiki returned no <pre><code> output");
        }
        const lineEls = Array.from(codeEl.querySelectorAll("span.line"));
        let lines = lineEls.map((line) => line.innerHTML);
        if (lines.length === 0) {
            lines = [""];
        }
        const vars = {
            lightBg: activePreset.lightBg,
            lightFg: pre.style.color || pre.style.getPropertyValue("--shiki-light").trim() || activePreset.lightFg,
            darkBg: pre.style.getPropertyValue("--shiki-dark-bg").trim() || activePreset.darkBg,
            darkFg: pre.style.getPropertyValue("--shiki-dark").trim() || activePreset.darkFg,
        };
        return this._buildPreviewDom(lines, vars, true, info);
    }

    _buildPreviewDom(lines, vars, isHtml, info) {
        const preview = document.createElement("div");
        preview.className = PREVIEW_CLASS;
        preview.setAttribute("contenteditable", "false");
        preview.setAttribute("data-shiki-preview", "1");
        preview.setAttribute("data-preset", normalizeThemePreset(this.settings.themePreset));
        if (info && info.detectedLang) {
            preview.setAttribute("data-detected-lang", info.detectedLang);
        }
        preview.setAttribute("role", "group");
        preview.setAttribute("aria-label", this.i18n.previewAriaLabel || "Shiki code preview");
        preview.setAttribute("data-wrap", info && info.wrap ? "true" : "false");
        preview.tabIndex = 0;
        preview.style.setProperty("--shiki-light-bg", vars.lightBg);
        preview.style.setProperty("--shiki-light-fg", vars.lightFg);
        preview.style.setProperty("--shiki-dark-bg", vars.darkBg);
        preview.style.setProperty("--shiki-dark-fg", vars.darkFg);

        const block = info && info.block;
        const ligatureAttr = block ? block.getAttribute("ligatures") : null;
        const editorConfig = window.siyuan && window.siyuan.config && window.siyuan.config.editor;
        const ligatures = ligatureAttr === "true" ||
            (ligatureAttr !== "false" && !!(editorConfig && editorConfig.codeLigatures));
        preview.style.fontVariantLigatures = ligatures ? "normal" : "none";

        const rawLines = info && typeof info.code === "string" ? info.code.split("\n") : lines.map(() => "");
        const langKey = normalizeLangKey(info && info.langRaw);
        const foldRanges = this.settings.foldEnabled ? computeFoldRanges(rawLines, langKey) : new Map();

        const codeWrap = document.createElement("div");
        codeWrap.className = "shiki-code";
        const fragment = document.createDocumentFragment();
        for (let i = 0; i < lines.length; i++) {
            const row = document.createElement("div");
            row.className = "shiki-line";
            row.setAttribute("data-line", String(i));
            const no = document.createElement("span");
            no.className = "shiki-line-no";
            no.setAttribute("aria-hidden", "true");
            no.textContent = String(i + 1);

            const foldGutter = document.createElement("span");
            foldGutter.className = "shiki-fold-gutter";
            if (foldRanges.has(i)) {
                const chevron = document.createElement("button");
                chevron.type = "button";
                chevron.className = "shiki-fold-chevron";
                chevron.setAttribute("data-fold-line", String(i));
                chevron.setAttribute("data-folded", "false");
                chevron.setAttribute("aria-label", this.i18n.foldLineTooltip || "Fold code section");
                chevron.title = this.i18n.foldLineTooltip || "Fold code section";
                chevron.textContent = "▾";
                foldGutter.appendChild(chevron);
            }

            const codeSpan = document.createElement("span");
            codeSpan.className = "shiki-line-code";
            if (isHtml) {
                codeSpan.innerHTML = lines[i] || "";
                const tokenEls = codeSpan.querySelectorAll("span");
                for (let j = 0; j < tokenEls.length; j++) {
                    const token = tokenEls[j];
                    const color = token.style.color;
                    if (color) {
                        token.style.setProperty("--shiki-light", color);
                    }
                    if (!token.style.getPropertyValue("--shiki-dark").trim() && color) {
                        token.style.setProperty("--shiki-dark", color);
                    }
                }
            } else {
                codeSpan.textContent = lines[i] || "";
            }
            row.appendChild(no);
            row.appendChild(foldGutter);
            row.appendChild(codeSpan);
            fragment.appendChild(row);
        }
        codeWrap.appendChild(fragment);

        const measure = document.createElement("span");
        measure.className = "shiki-measure";
        measure.setAttribute("aria-hidden", "true");
        measure.textContent = "0000000000";
        preview.appendChild(codeWrap);
        preview.appendChild(measure);
        return {
            el: preview,
            vars,
            lineCount: lines.length,
            foldRanges,
            codeSignature: info ? makeCodeSignature(info) : "",
        };
    }

    _applyPreview(block, state, built, key, epoch) {
        if (this.disposed || !this.settings.enabled || epoch !== this.epoch ||
            !this._isCurrent(block, state) || state.editing) {
            return;
        }
        const preview = built.el;
        preview.classList.add("shiki-preview-overlay");
        const old = state.previewEl;
        if (old && old !== preview && old.parentNode) {
            old.parentNode.removeChild(old);
        }
        if (state.codeSignature !== built.codeSignature) {
            state.codeSignature = built.codeSignature;
            state.innerFolds = new Set();
        }
        state.lineCount = built.lineCount || 0;
        state.foldRanges = built.foldRanges || new Map();

        const host = this._getScrollHost(block);
        const layer = host ? this._ensureLocalLayer(host) : this._ensureLayer();
        if (host) {
            preview.classList.add("shiki-preview--local");
        }
        layer.appendChild(preview);
        this._setGlobalThemeVars(built.vars);
        const infoForMetrics = this._getBlockInfo(block);
        this._copyNativeTypography(infoForMetrics, preview);
        state.hljsEl = infoForMetrics ? infoForMetrics.hljs : null;
        state.padTop = (infoForMetrics && infoForMetrics.hljs && typeof window.getComputedStyle === "function")
            ? (parseFloat(window.getComputedStyle(infoForMetrics.hljs).paddingTop) || 0)
            : 0;
        state.lastGeom = null;
        block.classList.add(BLOCK_CLASS);
        state.previewEl = preview;
        state.key = key;
        state.status = "ready";
        state.needsRender = false;

        const chevrons = preview.querySelectorAll(".shiki-fold-chevron");
        for (let i = 0; i < chevrons.length; i++) {
            const btn = chevrons[i];
            btn.addEventListener("pointerdown", (event) => event.stopPropagation());
            btn.addEventListener("click", (event) => {
                event.preventDefault();
                event.stopPropagation();
                const startLine = parseInt(btn.getAttribute("data-fold-line") || "-1", 10);
                if (!this.disposed && startLine >= 0) {
                    this._toggleInnerFold(block, state, startLine);
                }
            });
        }

        preview.addEventListener("click", (event) => this._onPreviewClick(block, event));
        if (!host) {
            preview.addEventListener("wheel", (event) => this._onPreviewWheel(block, event), {passive: false});
        }
        preview.addEventListener("mouseenter", () => {
            if (!this.disposed) {
                block.classList.add(HOVER_CLASS);
            }
        });
        preview.addEventListener("mouseleave", () => {
            block.classList.remove(HOVER_CLASS);
        });
        preview.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                event.stopPropagation();
                if (!this.disposed) {
                    this._enterEdit(block, 0, 0);
                }
            }
        });

        this._applyFoldState(block, state);
        if (state.focusPreviewAfterRender) {
            state.focusPreviewAfterRender = false;
            try {
                preview.focus({preventScroll: true});
            } catch (error) {
                try {
                    preview.focus();
                } catch (nestedError) {
                    // ignore focus failures
                }
            }
        }
        this._scheduleStatusUpdate();
    }

    /* ------------------------------------------------------------------ */
    /* Code folding (whole-block + inner gutter regions)                  */
    /* ------------------------------------------------------------------ */

    _computeLineHeightPx(block, preview) {
        const ref = preview || block;
        if (!ref || typeof window.getComputedStyle !== "function") {
            return 22;
        }
        const style = window.getComputedStyle(ref);
        const lh = parseFloat(style.lineHeight);
        if (Number.isFinite(lh) && lh > 8) {
            return lh;
        }
        const fs = parseFloat(style.fontSize);
        if (Number.isFinite(fs) && fs > 6) {
            return fs * 1.625;
        }
        return 22;
    }

    _canWholeFold(state) {
        if (!this.settings.foldEnabled || !state) {
            return false;
        }
        const autoThreshold = normalizeAutoFoldLines(this.settings.autoFoldLines);
        const minLines = autoThreshold > 0
            ? Math.min(FOLD_PREVIEW_LINES + 1, autoThreshold + 1)
            : (FOLD_PREVIEW_LINES + 1);
        return state.lineCount >= Math.max(MIN_MANUAL_FOLD_LINES, minLines);
    }

    _shouldAutoFold(state) {
        if (!this.settings.foldEnabled) {
            return false;
        }
        const threshold = normalizeAutoFoldLines(this.settings.autoFoldLines);
        return threshold > 0 && state.lineCount > threshold;
    }

    _applyFoldState(block, state) {
        const preview = state && state.previewEl;
        if (!preview || !block || !block.isConnected) {
            return;
        }
        const canFold = this._canWholeFold(state);
        const shouldCollapse = canFold && (
            state.userCollapsed !== null ? state.userCollapsed : this._shouldAutoFold(state)
        );
        state.collapsed = shouldCollapse;

        const existingBar = preview.querySelector(".shiki-fold-bar");
        if (existingBar && existingBar.parentNode) {
            existingBar.parentNode.removeChild(existingBar);
        }

        if (shouldCollapse) {
            preview.setAttribute("data-collapsed", "true");
            preview.setAttribute("data-has-fold-bar", "false");
            block.classList.remove(INNER_FOLDED_CLASS, HAS_FOLD_BAR_CLASS);
            block.style.removeProperty("--shiki-inner-fold-height");

            const previewLines = Math.min(FOLD_PREVIEW_LINES, Math.max(3, state.lineCount - 1));
            const hiddenCount = Math.max(1, state.lineCount - previewLines);
            const lh = this._computeLineHeightPx(block, preview);
            const info = this._getBlockInfo(block);
            const hljsStyle = info && info.hljs && typeof window.getComputedStyle === "function"
                ? window.getComputedStyle(info.hljs) : null;
            const padTop = hljsStyle ? (parseFloat(hljsStyle.paddingTop) || 0) : 0;
            const collapsedHeight = Math.round(padTop + lh * previewLines + 44);
            block.style.setProperty("--shiki-collapsed-height", `${collapsedHeight}px`);
            block.classList.add(COLLAPSED_CLASS);

            const bar = document.createElement("div");
            bar.className = "shiki-fold-bar";
            const fade = document.createElement("div");
            fade.className = "shiki-fold-fade";
            const barBtn = document.createElement("button");
            barBtn.type = "button";
            barBtn.className = "shiki-fold-bar-btn";
            barBtn.setAttribute("data-action", "expand-block");
            barBtn.textContent = `▾ ${replaceTemplate(
                this.i18n.foldBarExpand || "Expand all code (${total} lines, ${hidden} hidden)",
                {total: state.lineCount, hidden: hiddenCount}
            )}`;
            barBtn.addEventListener("pointerdown", (event) => event.stopPropagation());
            barBtn.addEventListener("click", (event) => {
                event.preventDefault();
                event.stopPropagation();
                if (!this.disposed) {
                    this._toggleWholeFold(block, state, false);
                }
            });
            bar.appendChild(fade);
            bar.appendChild(barBtn);
            preview.appendChild(bar);
            this._positionOverlay(block, state);
            return;
        }

        preview.setAttribute("data-collapsed", "false");
        block.classList.remove(COLLAPSED_CLASS);
        block.style.removeProperty("--shiki-collapsed-height");

        if (canFold) {
            preview.setAttribute("data-has-fold-bar", "true");
            block.classList.add(HAS_FOLD_BAR_CLASS);
            const bar = document.createElement("div");
            bar.className = "shiki-fold-bar shiki-fold-bar--expanded";
            const barBtn = document.createElement("button");
            barBtn.type = "button";
            barBtn.className = "shiki-fold-bar-btn";
            barBtn.setAttribute("data-action", "collapse-block");
            barBtn.textContent = `▴ ${replaceTemplate(
                this.i18n.foldBarCollapse || "Collapse code block (${total} lines)",
                {total: state.lineCount}
            )}`;
            barBtn.addEventListener("pointerdown", (event) => event.stopPropagation());
            barBtn.addEventListener("click", (event) => {
                event.preventDefault();
                event.stopPropagation();
                if (!this.disposed) {
                    this._toggleWholeFold(block, state, true);
                }
            });
            bar.appendChild(barBtn);
            preview.appendChild(bar);
        } else {
            preview.setAttribute("data-has-fold-bar", "false");
            block.classList.remove(HAS_FOLD_BAR_CLASS);
        }

        this._applyInnerFoldsToDom(block, state);
        this._positionOverlay(block, state);
    }

    _toggleWholeFold(block, state, keepInView) {
        if (!state || !this._canWholeFold(state)) {
            return;
        }
        const collapsing = !state.collapsed;
        state.userCollapsed = collapsing;
        this._applyFoldState(block, state);
        if (collapsing && keepInView && block && block.isConnected && typeof block.scrollIntoView === "function") {
            const host = this._getScrollHost(block);
            const topBound = host ? host.getBoundingClientRect().top : 0;
            if (block.getBoundingClientRect().top < topBound) {
                block.scrollIntoView({block: "nearest"});
            }
        }
        this._scheduleOverlaySync();
    }

    _toggleInnerFold(block, state, startLine) {
        if (!state || !this.settings.foldEnabled || !state.foldRanges || !state.foldRanges.has(startLine)) {
            return;
        }
        if (state.collapsed) {
            state.userCollapsed = false;
            this._applyFoldState(block, state);
        }
        if (state.innerFolds.has(startLine)) {
            state.innerFolds.delete(startLine);
        } else {
            state.innerFolds.add(startLine);
        }
        this._applyInnerFoldsToDom(block, state);
        this._positionOverlay(block, state);
        this._scheduleOverlaySync();
    }

    _applyInnerFoldsToDom(block, state) {
        const preview = state && state.previewEl;
        if (!preview) {
            return;
        }
        const rows = preview.querySelectorAll(".shiki-line");
        for (const startLine of Array.from(state.innerFolds)) {
            if (!state.foldRanges || !state.foldRanges.has(startLine)) {
                state.innerFolds.delete(startLine);
            }
        }
        const hiddenLines = new Set();
        for (const startLine of state.innerFolds) {
            const endLine = state.foldRanges.get(startLine);
            if (typeof endLine === "number" && endLine > startLine) {
                for (let line = startLine + 1; line <= endLine; line++) {
                    hiddenLines.add(line);
                }
            }
        }
        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const idx = parseInt(row.getAttribute("data-line") || String(i), 10);
            const isHidden = hiddenLines.has(idx);
            if (isHidden) {
                row.setAttribute("data-folded-hidden", "true");
            } else {
                row.removeAttribute("data-folded-hidden");
            }

            const chevron = row.querySelector(".shiki-fold-chevron");
            if (chevron) {
                const isFolded = state.innerFolds.has(idx);
                chevron.setAttribute("data-folded", isFolded ? "true" : "false");
                chevron.textContent = isFolded ? "▸" : "▾";
                const tip = isFolded
                    ? (this.i18n.expandLineTooltip || "Expand code section")
                    : (this.i18n.foldLineTooltip || "Fold code section");
                chevron.title = tip;
                chevron.setAttribute("aria-label", tip);
            }

            const codeSpan = row.querySelector(".shiki-line-code");
            if (codeSpan) {
                const existingPill = codeSpan.querySelector(".shiki-fold-placeholder");
                if (existingPill && existingPill.parentNode) {
                    existingPill.parentNode.removeChild(existingPill);
                }
                if (!isHidden && state.innerFolds.has(idx)) {
                    const endLine = state.foldRanges.get(idx);
                    const count = Math.max(1, endLine - idx);
                    const pill = document.createElement("button");
                    pill.type = "button";
                    pill.className = "shiki-fold-placeholder";
                    pill.textContent = `⋯ ${replaceCount(this.i18n.innerFoldLines || "${count} lines folded", count)}`;
                    pill.title = this.i18n.expandLineTooltip || "Expand code section";
                    pill.addEventListener("pointerdown", (event) => event.stopPropagation());
                    pill.addEventListener("click", (event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        if (!this.disposed) {
                            this._toggleInnerFold(block, state, idx);
                        }
                    });
                    codeSpan.appendChild(pill);
                }
            }
        }

        if (hiddenLines.size > 0 && !state.collapsed) {
            const info = this._getBlockInfo(block);
            const hljsStyle = info && info.hljs && typeof window.getComputedStyle === "function"
                ? window.getComputedStyle(info.hljs) : null;
            const padTop = hljsStyle ? (parseFloat(hljsStyle.paddingTop) || 0) : 0;
            const lh = this._computeLineHeightPx(block, preview);
            const visibleCount = Math.max(1, rows.length - hiddenLines.size);
            const codeHeight = Math.ceil(visibleCount * lh + 16);
            const foldBarHeight = preview.getAttribute("data-has-fold-bar") === "true" ? 34 : 12;
            const targetHeight = Math.ceil(padTop + codeHeight + foldBarHeight);
            block.style.setProperty("--shiki-inner-fold-height", `${targetHeight}px`);
            block.classList.add(INNER_FOLDED_CLASS);
        } else {
            block.classList.remove(INNER_FOLDED_CLASS);
            block.style.removeProperty("--shiki-inner-fold-height");
        }
    }

    _markInactive(block, state, key, status) {
        if (!this._isCurrent(block, state)) {
            return;
        }
        this._clearPreviewVisuals(block, state);
        state.key = key;
        state.status = status;
        state.needsRender = false;
        this._scheduleStatusUpdate();
    }

    /* ------------------------------------------------------------------ */
    /* Click-to-edit and native editing                                   */
    /* ------------------------------------------------------------------ */

    _isBlockFocused(block) {
        const active = document.activeElement;
        if (!(active instanceof Element) || !block.contains(active)) {
            return false;
        }
        return !!active.closest('.hljs [contenteditable="true"]');
    }

    _isEditable(block) {
        const wys = block.closest(".protyle-wysiwyg");
        if (!wys) {
            return true;
        }
        if (wys.getAttribute("data-readonly") === "true") {
            return false;
        }
        if (wys.getAttribute("contenteditable") === "false") {
            return false;
        }
        return true;
    }

    _measureCharWidth(preview) {
        const measure = preview.querySelector(".shiki-measure");
        if (!measure) {
            return 8;
        }
        const rect = measure.getBoundingClientRect();
        const width = rect.width / 10;
        return width > 0 ? width : 8;
    }

    _findEditorScroller(block) {
        let el = block.parentElement;
        while (el && el !== document.body && el !== document.documentElement) {
            const style = window.getComputedStyle(el);
            const overflowY = style.overflowY;
            if ((overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
                el.scrollHeight > el.clientHeight + 1) {
                return el;
            }
            el = el.parentElement;
        }
        return document.scrollingElement || document.documentElement;
    }

    _cancelSmoothScroll() {
        if (this.smoothScroll && this.smoothScroll.raf) {
            cancelAnimationFrame(this.smoothScroll.raf);
        }
        this.smoothScroll = null;
    }

    _smoothScrollBy(scroller, deltaY) {
        const maxTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        if (maxTop <= 0) {
            return false;
        }
        const current = scroller.scrollTop;
        const baseTarget = (this.smoothScroll && this.smoothScroll.scroller === scroller)
            ? this.smoothScroll.target
            : current;
        const nextTarget = Math.max(0, Math.min(maxTop, baseTarget + deltaY));
        if (Math.abs(nextTarget - current) < 0.5 && (!this.smoothScroll || this.smoothScroll.scroller !== scroller)) {
            return false;
        }
        if (typeof window.requestAnimationFrame !== "function") {
            scroller.scrollTop = nextTarget;
            this._syncAllOverlays();
            return true;
        }
        if (this.smoothScroll && this.smoothScroll.scroller !== scroller) {
            this._cancelSmoothScroll();
        }
        if (!this.smoothScroll) {
            this.smoothScroll = {scroller, target: nextTarget, raf: 0};
        } else {
            this.smoothScroll.target = nextTarget;
        }
        if (!this.smoothScroll.raf) {
            const step = () => {
                if (this.disposed || !this.smoothScroll || !this.smoothScroll.scroller.isConnected) {
                    this._cancelSmoothScroll();
                    return;
                }
                const s = this.smoothScroll;
                const cur = s.scroller.scrollTop;
                const diff = s.target - cur;
                if (Math.abs(diff) <= 0.75) {
                    s.scroller.scrollTop = s.target;
                    s.raf = 0;
                    this.smoothScroll = null;
                    this._syncAllOverlays();
                    return;
                }
                const stepDelta = diff * 0.34;
                const next = cur + (Math.abs(stepDelta) < 1 ? Math.sign(diff) : stepDelta);
                s.scroller.scrollTop = next;
                // Stop if browser clamped scrollTop at top/bottom boundary.
                if (Math.abs(s.scroller.scrollTop - cur) < 0.1) {
                    s.raf = 0;
                    this.smoothScroll = null;
                    this._syncAllOverlays();
                    return;
                }
                this._syncAllOverlays();
                s.raf = window.requestAnimationFrame(step);
            };
            this.smoothScroll.raf = window.requestAnimationFrame(step);
        }
        return true;
    }

    _onPreviewWheel(block, event) {
        if (this.disposed) {
            return;
        }
        const state = this.states.get(block);
        const preview = state && state.previewEl;
        if (!preview || event.ctrlKey) {
            return;
        }
        let scale = 1;
        if (event.deltaMode === 1) {
            scale = 28;
        } else if (event.deltaMode === 2) {
            scale = Math.max(240, window.innerHeight * 0.85);
        }
        let deltaX = (event.deltaX || 0) * scale;
        let deltaY = (event.deltaY || 0) * scale;
        if (event.shiftKey && deltaX === 0) {
            deltaX = deltaY;
            deltaY = 0;
        }
        let handled = false;
        const maxLeft = preview.scrollWidth - preview.clientWidth;
        if (maxLeft > 0 && deltaX !== 0) {
            const before = preview.scrollLeft;
            preview.scrollLeft = Math.max(0, Math.min(maxLeft, before + deltaX));
            if (preview.scrollLeft !== before) {
                handled = true;
            }
        }
        if (deltaY !== 0) {
            let remainingY = deltaY;
            const maxTop = state.collapsed ? 0 : (preview.scrollHeight - preview.clientHeight);
            if (maxTop > 0) {
                const before = preview.scrollTop;
                preview.scrollTop = Math.max(0, Math.min(maxTop, before + remainingY));
                const consumed = preview.scrollTop - before;
                remainingY -= consumed;
                if (consumed !== 0) {
                    handled = true;
                }
            }
            if (remainingY !== 0) {
                const scroller = this._findEditorScroller(block);
                if (scroller) {
                    // Trackpad high-frequency micro-deltas apply directly; discrete mouse wheel ticks ease smoothly.
                    if (event.deltaMode === 0 && Math.abs(remainingY) < 36) {
                        this._cancelSmoothScroll();
                        const before = scroller.scrollTop;
                        scroller.scrollTop = before + remainingY;
                        if (scroller.scrollTop !== before) {
                            handled = true;
                            this._syncAllOverlays();
                        }
                    } else if (this._smoothScrollBy(scroller, remainingY)) {
                        handled = true;
                    }
                }
            }
        }
        if (handled) {
            event.preventDefault();
        }
    }

    _onPreviewClick(block, event) {
        if (this.disposed || event.button !== 0) {
            return;
        }
        const targetEl = event.target instanceof Element ? event.target : null;
        if (targetEl && targetEl.closest(".shiki-toolbar, .shiki-fold-bar, .shiki-fold-chevron, .shiki-fold-placeholder")) {
            return;
        }
        const state = this.states.get(block);
        if (!state || state.editing || !state.previewEl) {
            return;
        }
        const selection = typeof window.getSelection === "function" ? window.getSelection() : null;
        if (selection && !selection.isCollapsed && selection.rangeCount > 0 &&
            selection.anchorNode && selection.focusNode &&
            state.previewEl.contains(selection.anchorNode) && state.previewEl.contains(selection.focusNode)) {
            return;
        }
        let lineIndex = 0;
        let col = 0;
        let lineEl = event.target && event.target.closest ? event.target.closest(".shiki-line") : null;
        if (!lineEl || !state.previewEl.contains(lineEl)) {
            const rows = state.previewEl.querySelectorAll(".shiki-line");
            if (rows.length === 0) {
                return;
            }
            lineEl = rows[rows.length - 1];
            lineIndex = rows.length - 1;
            const codeEl = lineEl.querySelector(".shiki-line-code");
            col = codeEl ? (codeEl.textContent || "").length : 0;
        } else {
            lineIndex = parseInt(lineEl.getAttribute("data-line") || "0", 10) || 0;
            const codeEl = lineEl.querySelector(".shiki-line-code");
            if (codeEl) {
                const rect = codeEl.getBoundingClientRect();
                const charWidth = this._measureCharWidth(state.previewEl);
                const text = codeEl.textContent || "";
                if (charWidth > 0) {
                    col = Math.floor((event.clientX - rect.left) / charWidth);
                }
                col = Math.max(0, Math.min(text.length, col));
            }
        }
        event.stopPropagation();
        this._enterEdit(block, lineIndex, col);
    }

    _enterEdit(block, lineIndex, col) {
        if (this.disposed) {
            return;
        }
        const state = this.states.get(block);
        if (!state || state.editing) {
            return;
        }
        if (!this._isEditable(block)) {
            return;
        }
        const info = this._getBlockInfo(block);
        if (!info) {
            return;
        }
        state.editing = true;
        state.focusPreviewAfterRender = false;
        state.lastGeom = null;
        block.classList.remove(BLOCK_CLASS, HOVER_CLASS);
        this._clearBlockFoldLayout(block);
        if (state.previewEl) {
            state.previewEl.style.display = "none";
        }
        const editable = info.editable;
        try {
            editable.focus({preventScroll: true});
        } catch (error) {
            try {
                editable.focus();
            } catch (nestedError) {
                // ignore focus failures
            }
        }
        this._setNativeCaret(editable, lineIndex, col);
    }

    _setNativeCaret(editable, lineIndex, col) {
        const text = editable.textContent || "";
        const lines = text.split("\n");
        const line = Math.max(0, Math.min(lineIndex, lines.length - 1));
        let offset = 0;
        for (let i = 0; i < line; i++) {
            offset += lines[i].length + 1;
        }
        offset += Math.max(0, Math.min(col, lines[line].length));
        offset = Math.max(0, Math.min(offset, text.length));
        try {
            const walker = document.createTreeWalker(editable, NodeFilter.SHOW_TEXT);
            let node = walker.nextNode();
            let acc = 0;
            let targetNode = null;
            let targetOffset = 0;
            while (node) {
                const length = node.nodeValue ? node.nodeValue.length : 0;
                if (offset <= acc + length) {
                    targetNode = node;
                    targetOffset = offset - acc;
                    break;
                }
                acc += length;
                node = walker.nextNode();
            }
            const range = document.createRange();
            if (targetNode) {
                range.setStart(targetNode, Math.max(0, Math.min(targetOffset, targetNode.nodeValue.length)));
                range.collapse(true);
            } else {
                range.selectNodeContents(editable);
                range.collapse(false);
            }
            const selection = window.getSelection();
            if (selection) {
                selection.removeAllRanges();
                selection.addRange(range);
            }
        } catch (error) {
            // caret positioning is best-effort; focus already moved to the native editor
        }
    }

    _handleFocusOut(event) {
        if (this.disposed) {
            return;
        }
        const target = event.target;
        if (!(target instanceof Element)) {
            return;
        }
        const block = target.closest(".code-block");
        if (!block) {
            return;
        }
        const state = this.states.get(block);
        if (!state || !state.editing) {
            return;
        }
        const related = event.relatedTarget;
        if (related instanceof Node && block.contains(related)) {
            return;
        }
        const id = window.setTimeout(() => {
            this.exitTimers.delete(id);
            this._maybeExitEdit(block);
        }, 180);
        this.exitTimers.add(id);
    }

    _maybeExitEdit(block) {
        if (this.disposed) {
            return;
        }
        const state = this.states.get(block);
        if (!state || !state.editing || !block.isConnected) {
            return;
        }
        if (this._isSelectionInBlock(block)) {
            return;
        }
        this._exitEdit(block, state, false);
    }

    _isSelectionInBlock(block) {
        if (!block || typeof window.getSelection !== "function") {
            return false;
        }
        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0) {
            return false;
        }
        for (let i = 0; i < selection.rangeCount; i++) {
            const range = selection.getRangeAt(i);
            if (block.contains(range.startContainer) || block.contains(range.endContainer)) {
                return true;
            }
        }
        return false;
    }

    _exitEditingBlocks(predicate) {
        if (this.disposed) {
            return;
        }
        for (const [block, state] of Array.from(this.states.entries())) {
            if (!state.editing || !block.isConnected) {
                continue;
            }
            if (predicate && !predicate(block, state)) {
                continue;
            }
            this._exitEdit(block, state, false);
        }
    }

    _handleSelectionChange() {
        this._exitEditingBlocks((block) => !this._isSelectionInBlock(block));
    }

    _handleOutsidePointerDown(event) {
        this._cancelSmoothScroll();
        const target = event.target;
        if (!target) {
            return;
        }
        this._exitEditingBlocks((block) => !block.contains(target));
    }

    _handleWindowBlur() {
        this._exitEditingBlocks();
    }

    _handleDocKeyDown(event) {
        if (this.disposed || event.key !== "Escape" || event.isComposing) {
            return;
        }
        const target = event.target;
        if (!(target instanceof Element)) {
            return;
        }
        let block = target.closest(".code-block");
        let state = block ? this.states.get(block) : null;
        if (block) {
            if (!state || !state.editing || !target.closest('.hljs [contenteditable="true"]')) {
                return;
            }
        } else {
            // 思源编辑时通常把焦点挂在最外层的 .protyle-wysiwyg 上，
            // 而不是代码块内部。这时用当前选区判断 Esc 属于哪个正在编辑的代码块。
            if (!target.closest(".protyle-wysiwyg")) {
                return;
            }
            for (const [candidate, candidateState] of this.states) {
                if (candidateState.editing && candidate.isConnected && this._isSelectionInBlock(candidate)) {
                    block = candidate;
                    state = candidateState;
                    break;
                }
            }
            if (!block || !state) {
                return;
            }
        }
        event.preventDefault();
        event.stopPropagation();
        this._exitEdit(block, state, true);
    }

    _exitEdit(block, state, focusPreview) {
        if (!state || !state.editing) {
            return;
        }
        state.editing = false;
        state.focusPreviewAfterRender = !!focusPreview;
        state.key = "";
        state.status = "idle";
        if (focusPreview) {
            const active = document.activeElement;
            if (active instanceof HTMLElement && block.contains(active) && typeof active.blur === "function") {
                active.blur();
            }
        }
        if (this.disposed || !this.settings.enabled) {
            this._clearPreviewVisuals(block, state);
            return;
        }
        this._requestRender(block, true);
    }

    _bindGlobalInteractions() {
        document.addEventListener("focusout", this.onFocusOut, true);
        document.addEventListener("keydown", this.onDocKeyDown, true);
        document.addEventListener("selectionchange", this.onSelectionChange);
        document.addEventListener("pointerdown", this.onOutsidePointerDown, true);
        window.addEventListener("blur", this.onWindowBlur);
        window.addEventListener("scroll", this.onViewportChange, true);
        window.addEventListener("resize", this.onViewportChange, true);
    }

    _unbindGlobalInteractions() {
        document.removeEventListener("focusout", this.onFocusOut, true);
        document.removeEventListener("keydown", this.onDocKeyDown, true);
        document.removeEventListener("selectionchange", this.onSelectionChange);
        document.removeEventListener("pointerdown", this.onOutsidePointerDown, true);
        window.removeEventListener("blur", this.onWindowBlur);
        window.removeEventListener("scroll", this.onViewportChange, true);
        window.removeEventListener("resize", this.onViewportChange, true);
        for (const id of this.exitTimers) {
            clearTimeout(id);
        }
        this.exitTimers.clear();
    }

    /* ------------------------------------------------------------------ */
    /* Status text                                                         */
    /* ------------------------------------------------------------------ */

    _scheduleStatusUpdate() {
        if (this.disposed || this.statusTimer) {
            return;
        }
        this.statusTimer = window.setTimeout(() => {
            this.statusTimer = 0;
            this._updateStatusText();
        }, 120);
    }

    _updateStatusText() {
        if (!this.statusEl) {
            return;
        }
        this.statusEl.textContent = this._buildStatusText();
    }

    _buildStatusText() {
        if (!this.settings.enabled) {
            return this.i18n.statusDisabled || "Shiki preview is disabled";
        }
        if (this.shikiLoading || this.cdnShikiLoading) {
            return this.i18n.statusLoading || "Loading Shiki…";
        }
        if (this.shikiFailure) {
            return this.i18n.statusFailed || "Shiki failed to load; using native highlighting";
        }
        let ready = 0;
        let unsupported = 0;
        for (const [block, state] of this.states) {
            if (!block.isConnected) {
                continue;
            }
            if (state.status === "ready" && block.classList.contains(BLOCK_CLASS)) {
                ready++;
            } else if (state.status === "unsupported" || state.status === "failed") {
                unsupported++;
            }
        }
        const parts = [];
        if (ready === 0) {
            parts.push(this.i18n.statusIdle || "No code blocks rendered yet");
        } else {
            parts.push(replaceTemplate(
                this.i18n.statusReady || "Shiki 4.7.0 · ${preset} · ${count} code blocks rendered",
                {count: ready, preset: this._getPresetLabel()}
            ));
        }
        if (unsupported > 0) {
            parts.push(replaceCount(this.i18n.statusUnsupported || "${count} code blocks use native highlighting", unsupported));
        }
        return parts.join(" · ");
    }
};

module.exports.detectCodeLanguage = detectCodeLanguage;
