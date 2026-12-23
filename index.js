const siyuan = require("siyuan");
const {Plugin, Setting, showMessage} = siyuan;

const SETTINGS_FILE = "settings.json";
const SHIKI_VERSION = "4.7.0";
const SHIKI_CDN_URL = `https://cdn.jsdelivr.net/npm/shiki@${SHIKI_VERSION}/+esm`;
const THEMES = {light: "github-light-default", dark: "dark-plus"};
const LIGHT_BACKGROUND = "#f3f4f6";
const DEFAULT_SETTINGS = Object.freeze({enabled: true, lineNumbers: true});
const BLOCK_CLASS = "shiki-preview-block";
const HOVER_CLASS = "shiki-preview-hover";
const PREVIEW_CLASS = "shiki-preview";
const THEME_ATTR = "data-shiki-preview-theme";
const LINES_ATTR = "data-shiki-preview-lines";
const BLOCK_SELECTOR = '.code-block[data-type="NodeCodeBlock"]';
const MAX_CONCURRENT_RENDERS = 2;
const PLAIN_LANGUAGES = new Set(["", "text", "plaintext", "plain", "txt", "none"]);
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

const normalizeLangKey = (lang) => String(lang || "").trim().toLowerCase().replace(/^language-/, "");
const normalizeCode = (text) => {
    let code = String(text || "").replace(/\r\n?/g, "\n");
    if (code.endsWith("\n")) {
        code = code.slice(0, -1);
    }
    return code;
};
const makeKey = (info) => `${normalizeLangKey(info.langRaw)}\u0000${info.wrap ? "1" : "0"}\u0000${info.code}`;
const replaceCount = (template, count) => String(template || "").replace(/\$\{count\}/g, String(count));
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
        this.statusTimer = 0;
        this.startupScanTimer = 0;
        this.exitTimers = new Set();
        this.themeObserver = null;
        this.themeMediaQuery = null;
        this.themeMediaHandler = null;
        this.eventHandlers = {};
        this.overlaySyncRaf = 0;
        this.layer = null;
        this.resizeObserver = null;
        this.clipCache = null;
        this.onViewportChange = () => this._scheduleOverlaySync();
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
        if (this.overlaySyncRaf) {
            cancelAnimationFrame(this.overlaySyncRaf);
            this.overlaySyncRaf = 0;
        }
        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
        if (this.layer && this.layer.parentNode) {
            this.layer.parentNode.removeChild(this.layer);
        }
        this.layer = null;
        this._clearGlobalThemeVars();
        document.documentElement.removeAttribute(THEME_ATTR);
        document.documentElement.removeAttribute(LINES_ATTR);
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
            }
        } catch (error) {
            console.warn(`[${this.name}] load settings failed`, error);
        }
    }

    _saveSettings() {
        const data = {enabled: !!this.settings.enabled, lineNumbers: !!this.settings.lineNumbers};
        Promise.resolve(this.saveData(SETTINGS_FILE, data)).catch((error) => {
            console.error(`[${this.name}] save settings failed`, error);
            if (!this.disposed && typeof showMessage === "function") {
                showMessage(this.i18n.saveSettingsFailed || "Failed to save settings.", 5000, "error");
            }
        });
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
        this.eventHandlers = {
            "loaded-protyle-static": onLoaded,
            "loaded-protyle-dynamic": onLoaded,
            "switch-protyle": onLoaded,
            "switch-protyle-mode": onLoaded,
            "destroy-protyle": onDestroyed,
        };
        for (const [type, handler] of Object.entries(this.eventHandlers)) {
            this.eventBus.on(type, handler);
        }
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
        this.watchers.delete(root);
        for (const [block, state] of Array.from(this.states.entries())) {
            if (root.contains(block)) {
                this._destroyState(block, state);
            }
        }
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
            status: "idle",
            visible: false,
            editing: this._isBlockFocused(block),
            queued: false,
            rendering: false,
            needsRender: false,
            focusPreviewAfterRender: false,
            pendingKey: "",
            intersectionObserver: null,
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
            const key = makeKey(info);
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

    _clearPreviewVisuals(block, state) {
        if (state && state.previewEl && state.previewEl.parentNode) {
            state.previewEl.parentNode.removeChild(state.previewEl);
        }
        if (state) {
            state.previewEl = null;
        }
        block.classList.remove(BLOCK_CLASS, HOVER_CLASS);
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
        try {
            for (const [block, state] of this.states) {
                if (state.previewEl) {
                    this._positionOverlay(block, state);
                }
            }
        } finally {
            this.clipCache = null;
        }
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
        let el = block.parentElement;
        while (el && el !== document.body && el !== document.documentElement) {
            const style = window.getComputedStyle(el);
            const clipsX = ["hidden", "clip", "auto", "scroll", "overlay"].includes(style.overflowX);
            const clipsY = ["hidden", "clip", "auto", "scroll", "overlay"].includes(style.overflowY);
            if (clipsX || clipsY) {
                const rect = el.getBoundingClientRect();
                if (clipsY) {
                    top = Math.max(top, rect.top);
                    bottom = Math.min(bottom, rect.bottom);
                }
                if (clipsX) {
                    left = Math.max(left, rect.left);
                    right = Math.min(right, rect.right);
                }
            }
            el = el.parentElement;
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

    _positionOverlay(block, state) {
        const preview = state.previewEl;
        if (!preview) {
            return;
        }
        if (this.disposed || !this.settings.enabled || state.editing || !block.isConnected ||
            !block.classList.contains(BLOCK_CLASS)) {
            preview.style.display = "none";
            return;
        }
        const info = this._getBlockInfo(block);
        if (!info) {
            preview.style.display = "none";
            return;
        }
        if (preview.parentNode !== this.layer) {
            this._ensureLayer().appendChild(preview);
        }
        const rect = info.hljs.getBoundingClientRect();
        if (!rect || rect.width <= 1 || rect.height <= 1) {
            preview.style.display = "none";
            return;
        }
        const maxHeight = this._isMaxHeightBlock(block);
        const style = window.getComputedStyle(info.hljs);
        const padTop = maxHeight ? 0 : (parseFloat(style.paddingTop) || 0);
        const top = rect.top + padTop;
        const height = rect.height - padTop;
        if (height <= 1) {
            preview.style.display = "none";
            return;
        }
        const left = rect.left;
        const width = rect.width;
        const right = left + width;
        const bottom = top + height;
        const clipRect = this._getEditorClipRect(block);
        const visibleTop = Math.max(top, clipRect.top);
        const visibleLeft = Math.max(left, clipRect.left);
        const visibleBottom = Math.min(bottom, clipRect.bottom);
        const visibleRight = Math.min(right, clipRect.right);
        if (visibleBottom - visibleTop <= 1 || visibleRight - visibleLeft <= 1) {
            preview.style.display = "none";
            return;
        }
        preview.setAttribute("data-max-height", maxHeight ? "true" : "false");
        preview.style.left = `${left}px`;
        preview.style.top = `${top}px`;
        preview.style.width = `${width}px`;
        preview.style.height = `${height}px`;
        const insetTop = Math.max(0, visibleTop - top);
        const insetBottom = Math.max(0, bottom - visibleBottom);
        const insetLeft = Math.max(0, visibleLeft - left);
        const insetRight = Math.max(0, right - visibleRight);
        if (insetTop > 0 || insetBottom > 0 || insetLeft > 0 || insetRight > 0) {
            preview.style.clipPath = `inset(${insetTop}px ${insetRight}px ${insetBottom}px ${insetLeft}px)`;
        } else {
            preview.style.removeProperty("clip-path");
        }
        preview.style.display = "block";
    }

    _disableAllPreviews() {
        for (const [block, state] of this.states) {
            this._clearPreviewVisuals(block, state);
            state.status = "idle";
            state.key = "";
            state.needsRender = false;
        }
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
        const key = makeKey(info);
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
        const key = makeKey(info);
        state.pendingKey = key;
        const langKey = normalizeLangKey(info.langRaw);

        if (PLAIN_LANGUAGES.has(langKey)) {
            const built = this._buildPreviewDom(
                info.code.split("\n"),
                {lightBg: LIGHT_BACKGROUND, lightFg: "#1f2328", darkBg: "#1e1e1e", darkFg: "#d4d4d4"},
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
        const latestKey = makeKey(latest);
        if (latestKey !== key) {
            state.pendingKey = latestKey;
            state.needsRender = true;
            return;
        }
        let shikiLang = this._resolveShikiLanguage(shiki, latest.langRaw);
        if (!shikiLang) {
            let cdnShiki;
            try {
                cdnShiki = await this._loadCdnShiki();
            } catch (error) {
                if (!this.disposed) {
                    console.warn(`[${this.name}] online Shiki fallback failed for "${latest.langRaw}"`, error);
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
            const afterCdnKey = makeKey(afterCdn);
            if (afterCdnKey !== key) {
                state.pendingKey = afterCdnKey;
                state.needsRender = true;
                return;
            }
            shiki = cdnShiki;
            shikiLang = this._resolveShikiLanguage(shiki, afterCdn.langRaw);
            if (!shikiLang) {
                this._markInactive(block, state, key, "unsupported");
                return;
            }
        }
        let html;
        try {
            html = await shiki.codeToHtml(latest.code, {
                lang: shikiLang,
                themes: {light: THEMES.light, dark: THEMES.dark},
                defaultColor: "light",
            });
        } catch (error) {
            if (!this.disposed) {
                console.warn(`[${this.name}] Shiki highlight failed for "${latest.langRaw}"`, error);
                this._markInactive(block, state, key, "failed");
            }
            return;
        }
        if (this.disposed || !this.settings.enabled || epoch !== this.epoch ||
            !this._isCurrent(block, state) || state.editing) {
            return;
        }
        const after = this._getBlockInfo(block);
        if (!after) {
            return;
        }
        const afterKey = makeKey(after);
        if (afterKey !== key) {
            state.pendingKey = afterKey;
            state.needsRender = true;
            return;
        }
        let built;
        try {
            built = this._buildPreviewFromShikiHtml(html, after);
        } catch (error) {
            console.warn(`[${this.name}] parse Shiki output failed`, error);
            this._markInactive(block, state, key, "failed");
            return;
        }
        this._applyPreview(block, state, built, key, epoch);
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

    _buildPreviewFromShikiHtml(html, info) {
        const template = document.createElement("template");
        template.innerHTML = String(html || "");
        const pre = template.content.querySelector("pre");
        const codeEl = pre && pre.querySelector("code");
        if (!pre || !codeEl) {
            throw new Error("Shiki returned no <pre><code> output");
        }
        let lineEls = Array.from(codeEl.querySelectorAll("span.line"));
        let lines = lineEls.map((line) => line.innerHTML);
        if (lines.length === 0) {
            lines = [""];
        }
        const vars = {
            lightBg: LIGHT_BACKGROUND,
            lightFg: pre.style.color || pre.style.getPropertyValue("--shiki-light").trim() || "#1f2328",
            darkBg: pre.style.getPropertyValue("--shiki-dark-bg").trim() || "#1e1e1e",
            darkFg: pre.style.getPropertyValue("--shiki-dark").trim() || "#d4d4d4",
        };
        return this._buildPreviewDom(lines, vars, true, info);
    }

    _buildPreviewDom(lines, vars, isHtml, info) {
        const preview = document.createElement("div");
        preview.className = PREVIEW_CLASS;
        preview.setAttribute("contenteditable", "false");
        preview.setAttribute("data-shiki-preview", "1");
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
        return {el: preview, vars};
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
        const layer = this._ensureLayer();
        layer.appendChild(preview);
        this._setGlobalThemeVars(built.vars);
        this._copyNativeTypography(this._getBlockInfo(block), preview);
        block.classList.add(BLOCK_CLASS);
        state.previewEl = preview;
        state.key = key;
        state.status = "ready";
        state.needsRender = false;
        preview.addEventListener("click", (event) => this._onPreviewClick(block, event));
        preview.addEventListener("wheel", (event) => this._onPreviewWheel(block, event), {passive: false});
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
        this._positionOverlay(block, state);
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

    _onPreviewWheel(block, event) {
        if (this.disposed) {
            return;
        }
        const state = this.states.get(block);
        const preview = state && state.previewEl;
        if (!preview || event.ctrlKey) {
            return;
        }
        let deltaX = event.deltaX || 0;
        let deltaY = event.deltaY || 0;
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
            const maxTop = preview.scrollHeight - preview.clientHeight;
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
                    const before = scroller.scrollTop;
                    scroller.scrollTop = before + remainingY;
                    if (scroller.scrollTop !== before) {
                        handled = true;
                    }
                }
            }
        }
        if (handled) {
            event.preventDefault();
            this._scheduleOverlaySync();
        }
    }

    _onPreviewClick(block, event) {
        if (this.disposed || event.button !== 0) {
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
        block.classList.remove(BLOCK_CLASS, HOVER_CLASS);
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
            parts.push(replaceCount(this.i18n.statusReady || "${count} code blocks rendered", ready));
        }
        if (unsupported > 0) {
            parts.push(replaceCount(this.i18n.statusUnsupported || "${count} code blocks use native highlighting", unsupported));
        }
        return parts.join(" · ");
    }
};
