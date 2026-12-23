import {createHighlighterCore} from "./core.js";
import {createOnigurumaEngine} from "./engine.js";
import lightTheme from "./themes/github-light-default.js";
import darkTheme from "./themes/dark-plus.js";

import python from "./langs/python.js";
import javascript from "./langs/javascript.js";
import typescript from "./langs/typescript.js";
import jsx from "./langs/jsx.js";
import tsx from "./langs/tsx.js";
import c from "./langs/c.js";
import cpp from "./langs/cpp.js";
import java from "./langs/java.js";
import go from "./langs/go.js";
import rust from "./langs/rust.js";
import json from "./langs/json.js";
import yaml from "./langs/yaml.js";
import xml from "./langs/xml.js";
import html from "./langs/html.js";
import css from "./langs/css.js";
import shellscript from "./langs/shellscript.js";
import markdown from "./langs/markdown.js";
import sql from "./langs/sql.js";
import csharp from "./langs/csharp.js";
import kotlin from "./langs/kotlin.js";
import lua from "./langs/lua.js";
import php from "./langs/php.js";
import ruby from "./langs/ruby.js";
import swift from "./langs/swift.js";
import powershell from "./langs/powershell.js";
import docker from "./langs/docker.js";
import diff from "./langs/diff.js";
import ini from "./langs/ini.js";
import toml from "./langs/toml.js";
import make from "./langs/make.js";
import cmake from "./langs/cmake.js";
import latex from "./langs/latex.js";
import r from "./langs/r.js";
import objectiveC from "./langs/objective-c.js";
import objectiveCpp from "./langs/objective-cpp.js";

const entries = [
    {id: "python", aliases: ["py", "python3"], grammar: python},
    {id: "javascript", aliases: ["js", "cjs", "mjs"], grammar: javascript},
    {id: "typescript", aliases: ["ts", "cts", "mts"], grammar: typescript},
    {id: "jsx", aliases: [], grammar: jsx},
    {id: "tsx", aliases: [], grammar: tsx},
    {id: "c", aliases: [], grammar: c},
    {id: "cpp", aliases: ["c++", "cxx", "cc", "h++", "hpp"], grammar: cpp},
    {id: "java", aliases: [], grammar: java},
    {id: "go", aliases: ["golang"], grammar: go},
    {id: "rust", aliases: ["rs"], grammar: rust},
    {id: "json", aliases: [], grammar: json},
    {id: "yaml", aliases: ["yml"], grammar: yaml},
    {id: "xml", aliases: ["svg"], grammar: xml},
    {id: "html", aliases: ["htm"], grammar: html},
    {id: "css", aliases: [], grammar: css},
    {id: "shellscript", aliases: ["bash", "sh", "zsh", "shell"], grammar: shellscript},
    {id: "markdown", aliases: ["md"], grammar: markdown},
    {id: "sql", aliases: ["mysql", "postgresql"], grammar: sql},
    {id: "csharp", aliases: ["cs", "c#"], grammar: csharp},
    {id: "kotlin", aliases: ["kt", "kts"], grammar: kotlin},
    {id: "lua", aliases: [], grammar: lua},
    {id: "php", aliases: [], grammar: php},
    {id: "ruby", aliases: ["rb"], grammar: ruby},
    {id: "swift", aliases: [], grammar: swift},
    {id: "powershell", aliases: ["ps1", "pwsh"], grammar: powershell},
    {id: "docker", aliases: ["dockerfile"], grammar: docker},
    {id: "diff", aliases: [], grammar: diff},
    {id: "ini", aliases: ["cfg", "properties"], grammar: ini},
    {id: "toml", aliases: [], grammar: toml},
    {id: "make", aliases: ["makefile", "mk"], grammar: make},
    {id: "cmake", aliases: [], grammar: cmake},
    {id: "latex", aliases: ["tex"], grammar: latex},
    {id: "r", aliases: [], grammar: r},
    {id: "objective-c", aliases: ["objc"], grammar: objectiveC},
    {id: "objective-cpp", aliases: ["objcpp"], grammar: objectiveCpp},
];

const bundledLanguagesInfo = entries.map((item) => ({
    id: item.id,
    name: item.id,
    aliases: item.aliases.slice(),
}));

const bundledLanguages = {};
for (const item of entries) {
    bundledLanguages[item.id] = true;
    for (const alias of item.aliases) {
        bundledLanguages[alias] = true;
    }
}

let highlighterPromise = null;

function getHighlighter() {
    if (!highlighterPromise) {
        const wasmUrl = new URL("./onig.wasm", import.meta.url).href;
        highlighterPromise = createHighlighterCore({
            themes: [lightTheme, darkTheme],
            langs: entries.map((item) => item.grammar),
            engine: createOnigurumaEngine(fetch(wasmUrl).then((response) => {
                if (!response.ok) {
                    throw new Error(`Failed to load Oniguruma WASM: ${response.status}`);
                }
                return response.arrayBuffer();
            })),
        }).catch((error) => {
            highlighterPromise = null;
            throw error;
        });
    }
    return highlighterPromise;
}

export async function codeToHtml(code, options = {}) {
    const highlighter = await getHighlighter();
    return highlighter.codeToHtml(code, {
        lang: options.lang,
        themes: {light: "github-light-default", dark: "dark-plus"},
        defaultColor: options.defaultColor || "light",
    });
}

export {bundledLanguagesInfo, bundledLanguages};
