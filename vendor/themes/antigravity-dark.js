const theme = Object.freeze({
  name: "antigravity-dark",
  displayName: "Antigravity Dark",
  type: "dark",
  colors: {
    "editor.background": "#1b1e23",
    "editor.foreground": "#e2e6ec",
  },
  tokenColors: [
    {
      scope: [
        "comment",
        "punctuation.definition.comment",
        "string.comment",
      ],
      settings: {
        foreground: "#7f8896",
      },
    },
    {
      scope: [
        "punctuation",
        "meta.brace",
        "punctuation.separator",
        "punctuation.terminator",
        "punctuation.accessor",
        "punctuation.definition.parameters",
        "punctuation.definition.arguments",
        "punctuation.definition.inheritance",
        "punctuation.definition.list",
        "punctuation.definition.dict",
        "punctuation.definition.block",
        "punctuation.section",
      ],
      settings: {
        foreground: "#8f9aa8",
      },
    },
    {
      scope: [
        "keyword.operator",
        "keyword.operator.assignment",
        "keyword.operator.comparison",
        "keyword.operator.arithmetic",
        "keyword.operator.bitwise",
      ],
      settings: {
        foreground: "#a5b0be",
      },
    },
    {
      scope: [
        "keyword",
        "keyword.control",
        "keyword.control.import",
        "keyword.control.flow",
        "keyword.other",
        "keyword.operator.logical",
        "keyword.operator.wordlike",
        "keyword.operator.new",
        "keyword.operator.expression",
        "keyword.operator.sizeof",
        "keyword.operator.instanceof",
        "storage",
        "storage.type",
        "storage.modifier",
        "storage.type.function",
        "storage.type.class",
        "storage.type.function.lambda",
      ],
      settings: {
        foreground: "#4fc3dc",
      },
    },
    {
      scope: [
        "entity.name.function",
        "entity.name.method",
        "entity.name.class",
        "entity.name.type.class",
        "entity.name.type.struct",
        "entity.name.type.interface",
        "entity.name.type.enum",
        "support.function.magic",
        "support.function.builtin",
        "support.type.python",
        "support.type.builtin",
        "entity.name.tag",
        "support.class.component",
        "meta.function.decorator support.type.python",
      ],
      settings: {
        foreground: "#f07b9b",
      },
    },
    {
      scope: [
        "variable.language",
        "variable.language.special.self",
        "variable.language.special.cls",
        "variable.language.this",
        "variable.parameter",
        "variable.parameter.function",
        "variable.parameter.function-call",
        "variable.parameter.function.language.special.self",
        "variable.parameter.function.language.special.cls",
        "meta.function.parameters variable",
        "meta.function.lambda.parameters variable",
        "entity.other.attribute-name",
        "entity.name.function.decorator",
        "punctuation.definition.decorator",
        "meta.decorator",
      ],
      settings: {
        foreground: "#e5b55c",
      },
    },
    {
      scope: [
        "string",
        "string.quoted",
        "string.quoted.docstring",
        "string.quoted.docstring punctuation.definition.string",
        "string punctuation.definition.string",
        "string.template",
        "string.regexp",
        "source.regexp",
      ],
      settings: {
        foreground: "#9ec068",
      },
    },
    {
      scope: [
        "constant.character.escape",
        "constant.other.placeholder",
        "punctuation.section.embedded",
        "punctuation.definition.template-expression",
      ],
      settings: {
        foreground: "#4fc3dc",
      },
    },
    {
      scope: [
        "constant.language",
        "constant.numeric",
        "constant.character",
        "constant.other.caps",
        "constant.other.enum",
        "variable.other.constant",
        "variable.other.enummember",
        "support.constant",
      ],
      settings: {
        foreground: "#d870ad",
      },
    },
    {
      scope: [
        "variable",
        "variable.other",
        "variable.other.readwrite",
        "meta.member.access",
        "entity.other.inherited-class",
        "meta.function-call.generic",
        "support.class",
        "support.type",
      ],
      settings: {
        foreground: "#e2e6ec",
      },
    },
    {
      scope: [
        "support.type.property-name.json",
        "entity.name.tag.yaml",
        "keyword.other.definition.ini",
        "support.type.property-name.css",
      ],
      settings: {
        foreground: "#4fc3dc",
      },
    },
    {
      scope: [
        "meta.embedded",
        "meta.template.expression",
        "string punctuation.section.embedded source",
      ],
      settings: {
        foreground: "#e2e6ec",
      },
    },
    {
      scope: [
        "markup.heading",
        "markup.heading entity.name",
      ],
      settings: {
        fontStyle: "bold",
        foreground: "#4fc3dc",
      },
    },
    {
      scope: "markup.bold",
      settings: {
        fontStyle: "bold",
        foreground: "#e2e6ec",
      },
    },
    {
      scope: "markup.italic",
      settings: {
        fontStyle: "italic",
        foreground: "#e2e6ec",
      },
    },
    {
      scope: "markup.inline.raw",
      settings: {
        foreground: "#f07b9b",
      },
    },
    {
      scope: ["markup.inserted", "meta.diff.header.to-file", "punctuation.definition.inserted"],
      settings: {
        foreground: "#8bd49c",
      },
    },
    {
      scope: ["markup.deleted", "meta.diff.header.from-file", "punctuation.definition.deleted"],
      settings: {
        foreground: "#f07b9b",
      },
    },
    {
      scope: ["markup.changed", "punctuation.definition.changed"],
      settings: {
        foreground: "#e5b55c",
      },
    },
    {
      scope: ["invalid", "invalid.illegal", "invalid.broken", "invalid.deprecated"],
      settings: {
        fontStyle: "italic",
        foreground: "#f87171",
      },
    },
  ],
});

export default theme;
