const theme = Object.freeze({
  name: "antigravity-light",
  displayName: "Antigravity Light",
  type: "light",
  colors: {
    "editor.background": "#f6f7f9",
    "editor.foreground": "#1f2328",
  },
  tokenColors: [
    {
      scope: [
        "comment",
        "punctuation.definition.comment",
        "string.comment",
      ],
      settings: {
        foreground: "#7a828e",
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
        foreground: "#6b7280",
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
        foreground: "#59636e",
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
        foreground: "#0e6e8c",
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
        foreground: "#b84464",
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
        foreground: "#c0861a",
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
        foreground: "#657d32",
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
        foreground: "#0e6e8c",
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
        foreground: "#7a1b4e",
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
        foreground: "#1f2328",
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
        foreground: "#0e6e8c",
      },
    },
    {
      scope: [
        "meta.embedded",
        "meta.template.expression",
        "string punctuation.section.embedded source",
      ],
      settings: {
        foreground: "#1f2328",
      },
    },
    {
      scope: [
        "markup.heading",
        "markup.heading entity.name",
      ],
      settings: {
        fontStyle: "bold",
        foreground: "#0e6e8c",
      },
    },
    {
      scope: "markup.bold",
      settings: {
        fontStyle: "bold",
        foreground: "#1f2328",
      },
    },
    {
      scope: "markup.italic",
      settings: {
        fontStyle: "italic",
        foreground: "#1f2328",
      },
    },
    {
      scope: "markup.inline.raw",
      settings: {
        foreground: "#b84464",
      },
    },
    {
      scope: ["markup.inserted", "meta.diff.header.to-file", "punctuation.definition.inserted"],
      settings: {
        foreground: "#2b8a3e",
      },
    },
    {
      scope: ["markup.deleted", "meta.diff.header.from-file", "punctuation.definition.deleted"],
      settings: {
        foreground: "#b84464",
      },
    },
    {
      scope: ["markup.changed", "punctuation.definition.changed"],
      settings: {
        foreground: "#c0861a",
      },
    },
    {
      scope: ["invalid", "invalid.illegal", "invalid.broken", "invalid.deprecated"],
      settings: {
        fontStyle: "italic",
        foreground: "#c92a2a",
      },
    },
  ],
});

export default theme;
