import { describe, it, expect, afterAll } from "vite-plus/test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import postcss from "postcss";
import { check as checkProject, checkCss, checkGlobalCss } from "../src/check.js";
import { type Config, ConfigError, resolveConfig } from "../src/config.js";
import { analyzeCss } from "../src/css.js";
import { type GlobalCss, globalCssFrom } from "../src/global.js";
import { useContentMapper } from "./fixtures/typescript.js";

const FILE = "/project/src/a.module.css";
const GLOBAL = "/project/src/global.css";

function globalCssOf(css: string): GlobalCss {
  const root = postcss.parse(css, { from: GLOBAL });
  return globalCssFrom([
    { file: GLOBAL, root, checked: true, conditional: false, listed: true, imports: [] },
  ]);
}

/** A global CSS that declares the given tokens, which restricts their categories. */
function declaring(...names: string[]): GlobalCss {
  return globalCssOf(`:root { ${names.map((name) => `${name}: 0;`).join(" ")} }`);
}

// Tokens in color, spacing, radius, shadow and font-size, and one internal name.
const designSystem = globalCssOf(`
:root {
  --gray-900: #111;
  --color-fg-base: var(--gray-900);
  --color-fg-mute: #333;
  --color-bg-base: #fff;
  --color-border-base: #ccc;
  --spacing: 0.25rem;
  --radius-md: 0.5rem;
  --shadow-md: 0 1px 2px #0003;
  --font-size-lg: 1.125rem;
}`);

const COLOR_HINT = "use a --color-* token";
const SPACING_HINT = "use var(--spacing), alone or multiplied in calc()";

/** The diagnostics of token rules and disable comments; pure.test.ts covers the pure rules. */
function diagnose(css: string, globalCss: GlobalCss = designSystem) {
  const diagnostics = checkCss(analyzeCss(css, FILE), globalCss);
  return diagnostics.filter((d) => !d.rule.startsWith("pure/"));
}

/** `rule: message` of every diagnostic, in source order. */
function check(css: string, globalCss?: GlobalCss): string[] {
  return diagnose(css, globalCss).map((d) => `${d.rule}: ${d.message}`);
}

/** `rule: message` of every diagnostic of the project's global CSS. */
function checkGlobal(globalCss: GlobalCss): string[] {
  return checkGlobalCss(globalCss).map((d) => `${d.rule}: ${d.message}`);
}

describe("checkCss: raw values", () => {
  it.each([
    ["a hex color", "color: #fff", `tokens/color: #fff is a raw value for color; ${COLOR_HINT}`],
    [
      "a named color",
      "color: white",
      `tokens/color: white is a raw value for color; ${COLOR_HINT}`,
    ],
    [
      "a color function",
      "color: oklch(0.7 0.1 200)",
      `tokens/color: oklch(0.7 0.1 200) is a raw value for color; ${COLOR_HINT}`,
    ],
    [
      "a system color",
      "background-color: Canvas",
      `tokens/color: Canvas is a raw value for color; ${COLOR_HINT}`,
    ],
    [
      "a radius",
      "border-radius: 8px",
      "tokens/radius: 8px is a raw value for radius; use a --radius-* token",
    ],
    [
      "a length",
      "padding: 13px",
      `tokens/spacing: 13px is a raw value for spacing; ${SPACING_HINT}`,
    ],
    [
      "a font size",
      "font-size: 17px",
      "tokens/font-size: 17px is a raw value for font-size; use a --font-size-* token",
    ],
    [
      "a keyword that stands for a value",
      "font-size: large",
      "tokens/font-size: large is a raw value for font-size; use a --font-size-* token",
    ],
  ])("reports %s", (_name, declaration, expected) => {
    expect(check(`.a { ${declaration}; }`)).toEqual([expected]);
  });

  it("reports every raw value of a declaration at its own position", () => {
    const diagnostics = diagnose(".a {\n  padding: 13px\n    7px;\n}");
    expect(diagnostics).toMatchObject([
      { file: FILE, line: 2, column: 12, endLine: 2, endColumn: 16, rule: "tokens/spacing" },
      { file: FILE, line: 3, column: 5, endLine: 3, endColumn: 8, rule: "tokens/spacing" },
    ]);
  });

  it("points at the value when a comment sits between the property and the value", () => {
    expect(diagnose(".a { color: /* brand */ #fff; }")).toMatchObject([{ line: 1, column: 25 }]);
  });

  it("points at the value when a comment sits inside it", () => {
    expect(diagnose(".a { padding: 0 /* x */ 13px; }")).toMatchObject([
      { line: 1, column: 25, endColumn: 29 },
    ]);
  });

  it("points at the value of a property written with a * or _ hack", () => {
    expect(diagnose(".a { *color: #fff; }")).toMatchObject([{ column: 14, endColumn: 18 }]);
    expect(diagnose(".a { _color: #fff; }")).toMatchObject([{ column: 14, endColumn: 18 }]);
  });

  it("reaches declarations in nested rules, nested at-rules, keyframes and :global", () => {
    const css = [
      ".a { .b { color: #111; } }",
      ".a { & .b { color: #222; } }",
      ".a { @media (min-width: 800px) { color: #333; } }",
      "@keyframes fade { from { color: #444; } }",
      ":global(.dark) .a { color: #555; }",
      ":global { .c { color: #666; } }",
      ".a { color: #777 !important; }",
    ].join("\n");
    expect(diagnose(css).map((d) => d.line)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("looks up vendor-prefixed properties under their unprefixed name", () => {
    expect(check(".a { -webkit-box-shadow: 0 0 1px red; }")).toEqual([
      "tokens/shadow: 0 0 1px red is a raw value for shadow; use a --shadow-* token",
    ]);
  });

  it("leaves descriptors of @font-face and @page alone", () => {
    const css = "@font-face { font-weight: 400 700; }\n@page { margin: 1in; }";
    expect(check(css, declaring("--font-weight-bold", "--spacing"))).toEqual([]);
  });

  it("leaves descriptors in a margin box of @page alone", () => {
    const css = "@page { @top-center { margin: 13px; color: red; } }";
    expect(check(css)).toEqual([]);
  });
});

describe("checkCss: raw values in shorthands", () => {
  it("reports the color of a border and nothing else", () => {
    expect(check(".a { border: 1px solid #fff; }")).toEqual([
      `tokens/color: #fff is a raw value for color; ${COLOR_HINT}`,
    ]);
  });

  it("reports each color of a gradient", () => {
    expect(check(".a { background: linear-gradient(red, blue); }")).toEqual([
      `tokens/color: red is a raw value for color; ${COLOR_HINT}`,
      `tokens/color: blue is a raw value for color; ${COLOR_HINT}`,
    ]);
    expect(diagnose(".a { background-image: linear-gradient(red, blue); }")).toMatchObject([
      { rule: "tokens/color", column: 40, endColumn: 43 },
      { rule: "tokens/color", column: 45, endColumn: 49 },
    ]);
  });

  it("reports a raw shadow once, as a shadow", () => {
    expect(check(".a { box-shadow: 0 0 4px rgb(0 0 0 / 0.2); }")).toEqual([
      "tokens/shadow: 0 0 4px rgb(0 0 0 / 0.2) is a raw value for shadow; use a --shadow-* token",
    ]);
  });

  it("reports each raw shadow of a list", () => {
    expect(
      check(
        ".a { box-shadow: var(--shadow-md), 0 0 0 2px var(--color-border-base),\n inset 0 1px red; }",
      ),
    ).toEqual([
      "tokens/shadow: 0 0 0 2px var(--color-border-base) is a raw value for shadow; use a --shadow-* token",
      "tokens/shadow: inset 0 1px red is a raw value for shadow; use a --shadow-* token",
    ]);
  });

  it("reports the color of a shadow when only color is restricted", () => {
    expect(
      check(".a { box-shadow: 0 0 4px rgb(0 0 0 / 0.2); }", declaring("--color-fg-base")),
    ).toEqual([`tokens/color: rgb(0 0 0 / 0.2) is a raw value for color; ${COLOR_HINT}`]);
  });

  it("reports colors of svg paints, outlines and text decorations", () => {
    const css =
      ".a { fill: red; stroke: #000; outline: 2px solid blue; text-decoration: underline navy; }";
    expect(check(css).map((line) => line.split(" ")[1])).toEqual(["red", "#000", "blue", "navy"]);
  });

  it("reports the size, weight and line height of the font shorthand", () => {
    const globalCss = declaring("--font-size-md", "--font-weight-bold", "--line-height-tight");
    expect(check(".a { font: italic 700 17px/1.2 sans-serif; }", globalCss)).toEqual([
      "tokens/font-weight: 700 is a raw value for font-weight; use a --font-weight-* token",
      "tokens/font-size: 17px is a raw value for font-size; use a --font-size-* token",
      "tokens/line-height: 1.2 is a raw value for line-height; use a --line-height-* token",
    ]);
    expect(check(".a { font: bold large serif; }", globalCss)).toEqual([
      "tokens/font-weight: bold is a raw value for font-weight; use a --font-weight-* token",
      "tokens/font-size: large is a raw value for font-size; use a --font-size-* token",
    ]);
  });

  it("reports the times of transition and animation shorthands", () => {
    const globalCss = declaring("--duration-fast");
    expect(check(".a { transition: color 200ms ease-out, opacity 0s; }", globalCss)).toEqual([
      "tokens/duration: 200ms is a raw value for duration; use a --duration-* token",
    ]);
    expect(check(".a { animation: spin 1s linear infinite; }", globalCss)).toHaveLength(1);
  });
});

describe("checkCss: what to write instead", () => {
  it.each([
    [["--spacing-sm", "--spacing-md"], "use a --spacing-* token"],
    [["--spacing"], "use var(--spacing), alone or multiplied in calc()"],
    [
      ["--spacing", "--spacing-sm"],
      "use a --spacing-* token, or var(--spacing), alone or multiplied in calc()",
    ],
  ])("names the kinds of token the global CSS declares: %j", (names, hint) => {
    expect(check(".a { padding: 13px; gap: var(--color-x); }", declaring(...names))).toEqual([
      `tokens/spacing: 13px is a raw value for spacing; ${hint}`,
      `tokens/spacing: --color-x is not a spacing token; ${hint}`,
    ]);
  });
});

describe("checkCss: custom properties outside the category", () => {
  it("reports a token of another category", () => {
    expect(check(".a { color: var(--radius-md); }")).toEqual([
      `tokens/color: --radius-md is not a color token; ${COLOR_HINT}`,
    ]);
    expect(check(".a { gap: var(--color-fg-base); }")).toEqual([
      `tokens/spacing: --color-fg-base is not a spacing token; ${SPACING_HINT}`,
    ]);
  });

  it("reports a custom property declared in the file at its use, not at its declaration", () => {
    const css = ".a {\n  --glow: oklch(0.72 0.17 185 / 0.24);\n  color: var(--glow);\n}";
    expect(diagnose(css)).toMatchObject([
      { line: 3, column: 10, endColumn: 21, message: `--glow is not a color token; ${COLOR_HINT}` },
    ]);
  });

  it("reports a name without the category prefix", () => {
    expect(check(".a { color: var(--nope); }")).toHaveLength(1);
    expect(check(".a { padding: calc(var(--space-2) * 2); }")).toEqual([
      `tokens/spacing: --space-2 is not a spacing token; ${SPACING_HINT}`,
    ]);
  });

  it("matches var() whatever its case and token names case-sensitively", () => {
    expect(check(".a { color: VAR(--radius-md); }")).toHaveLength(1);
    expect(check(".a { color: var(--COLOR-fg-base); }")).toHaveLength(1);
  });

  it("reports a raw value in the fallback of var()", () => {
    expect(check(".a { color: var(--color-fg-base, red); }")).toEqual([
      `tokens/color: red is a raw value for color; ${COLOR_HINT}`,
    ]);
    expect(diagnose(".a { padding: var(--spacing, 13px); }")).toMatchObject([
      { rule: "tokens/spacing", line: 1, column: 30, endColumn: 34 },
    ]);
    expect(check(".a { padding: env(safe-area-inset-left, 20px); }")).toEqual([
      `tokens/spacing: 20px is a raw value for spacing; ${SPACING_HINT}`,
    ]);
  });

  it("reports a raw value in the fallback of a var() it cannot tie to the category", () => {
    const globalCss = declaring("--duration-fast", "--color-border-base");
    expect(check(".a { transition: opacity var(--duration-fast, 200ms); }", globalCss)).toEqual([
      "tokens/duration: 200ms is a raw value for duration; use a --duration-* token",
    ]);
    expect(
      check(".a { border: var(--line, red) solid var(--color-border-base); }", globalCss),
    ).toEqual([`tokens/color: red is a raw value for color; ${COLOR_HINT}`]);
  });

  it("reports both the custom property and the fallback when neither is a token", () => {
    expect(check(".a { color: var(--nope, var(--glow, #fff)); }")).toEqual([
      `tokens/color: --nope is not a color token; ${COLOR_HINT}`,
      `tokens/color: --glow is not a color token; ${COLOR_HINT}`,
      `tokens/color: #fff is a raw value for color; ${COLOR_HINT}`,
    ]);
  });

  it("holds a category to its tokens in every property it owns", () => {
    const expected = ["tokens/shadow: --glow is not a shadow token; use a --shadow-* token"];
    expect(check(".a { box-shadow: var(--glow); }")).toEqual(expected);
    expect(check(".a { text-shadow: var(--shadow-md), var(--glow); }")).toEqual(expected);
  });
});

describe("checkCss: token names the global CSS does not declare", () => {
  it("reports a misspelt token with the declared name closest to it", () => {
    expect(check(".a { color: var(--color-fg-bsae); }")).toEqual([
      "tokens/unknown: --color-fg-bsae is not defined in the global CSS; did you mean --color-fg-base?",
    ]);
    expect(diagnose(".a { color: var(--color-fg-bsae); }")).toMatchObject([
      { line: 1, column: 13, endLine: 1, endColumn: 33 },
    ]);
  });

  it("reports one in any property, in the value of a custom property and in a fallback", () => {
    const css =
      ".a { width: calc(var(--spacing-44) * 2); --local: var(--radius-mdd); height: var(--x, var(--color-nope)); }";
    expect(check(css)).toEqual([
      "tokens/unknown: --spacing-44 is not defined in the global CSS",
      "tokens/unknown: --radius-mdd is not defined in the global CSS; did you mean --radius-md?",
      "tokens/unknown: --color-nope is not defined in the global CSS",
    ]);
  });

  it("keeps it apart from the category, so silencing a raw color leaves the misspelt token", () => {
    const css =
      ".a {\n  /* better-css-modules-disable-next-line tokens/color -- the border matches the logo */\n  border: 1px solid var(--color-brnad, #f00);\n}";
    expect(check(css)).toEqual(["tokens/unknown: --color-brnad is not defined in the global CSS"]);
  });

  it("leaves token names of a category the global CSS declares nothing for alone", () => {
    const css = ".a { z-index: var(--z-index-modl); width: var(--duration-x); }";
    expect(check(css, declaring("--color-fg-base"))).toEqual([]);
  });

  it("takes a name registered with @property alone for a token", () => {
    const globalCss = globalCssOf(
      '@property --color-accent { syntax: "<color>"; inherits: true; initial-value: red; }',
    );
    expect(check(".a { color: var(--color-accent); }", globalCss)).toEqual([]);
  });
});

// A mode that styles more than tokens can, such as rotating an icon in
// vertical writing, sets a custom property for style queries to read.
describe("checkCss: style queries", () => {
  const writing = globalCssOf(`
:root {
  --color-fg-base: #111;
  --writing: horizontal;
}
.writing-v {
  --writing: vertical;
}`);

  it("accepts a name and a value the global CSS gives it, internal or not", () => {
    const css =
      ".a { @container style(--writing: vertical) { rotate: 90deg; } }\n@container style(--color-fg-base) { .b { color: var(--color-fg-base); } }";
    expect(check(css, writing)).toEqual([]);
  });

  it("reports a misspelt name near a name the global CSS declares", () => {
    const css = ".a {\n  @container style(--writng: vertical) { rotate: 90deg; }\n}";
    expect(diagnose(css, writing)).toMatchObject([
      {
        rule: "tokens/unknown",
        line: 2,
        column: 20,
        endLine: 2,
        endColumn: 28,
        message:
          "--writng is declared neither in the global CSS nor in this stylesheet; did you mean --writing?",
      },
    ]);
  });

  it("reports a misspelt token name as in a var()", () => {
    expect(check("@container style(--color-fg-bsae) { .a {} }", writing)).toEqual([
      "tokens/unknown: --color-fg-bsae is not defined in the global CSS; did you mean --color-fg-base?",
    ]);
  });

  it("reports a keyword the global CSS never gives the name", () => {
    expect(diagnose("@container style(--writing: verticl) { .a {} }", writing)).toMatchObject([
      {
        rule: "tokens/unknown",
        column: 29,
        endColumn: 36,
        message:
          "verticl is not a value the global CSS gives --writing; it gives horizontal, vertical",
      },
    ]);
  });

  it("reads names in a name alone, in conditions joined with and / or, and after not", () => {
    const css =
      "@container style(--writng) and style((--writig: vertical) or (--writing: vertical)) { .a {} }\n@container not style(--writin: x) { .a {} }";
    expect(check(css, writing)).toEqual([
      "tokens/unknown: --writng is declared neither in the global CSS nor in this stylesheet; did you mean --writing?",
      "tokens/unknown: --writig is declared neither in the global CSS nor in this stylesheet; did you mean --writing?",
      "tokens/unknown: --writin is declared neither in the global CSS nor in this stylesheet; did you mean --writing?",
    ]);
  });

  it("does not take a name inside a var() of the compared value for a name the query reads", () => {
    expect(check("@container style((--writing: var(--writng))) { .a {} }", writing)).toEqual([]);
  });

  it("knows the names the stylesheet declares", () => {
    const css =
      ".a { --density: compact; }\n.b { @container style(--density: compact) {} @container style(--densty: compact) {} }";
    expect(check(css, writing)).toEqual([
      "tokens/unknown: --densty is declared neither in the global CSS nor in this stylesheet; did you mean --density?",
    ]);
  });

  it("leaves a name that may be set in a style attribute alone", () => {
    expect(check(".a { @container style(--open: 1) { display: block; } }", writing)).toEqual([]);
  });

  it("compares only keywords, and only with a name the global CSS gives only keywords", () => {
    const globalCss = globalCssOf(`
:root { --level: 1; --tone: quiet; }
.loud { --tone: var(--loud); }`);
    const css = "@container style(--level: 2) { .a {} } @container style(--tone: calm) { .a {} }";
    expect(check(css, globalCss)).toEqual([]);
  });

  it("checks the project's global CSS too", () => {
    const globalCss = globalCssOf(`
:root { --writing: horizontal; }
@container style(--writing: vertcal) { .icon { rotate: 90deg; } }`);
    expect(checkGlobal(globalCss)).toEqual([
      "tokens/unknown: vertcal is not a value the global CSS gives --writing; it gives horizontal",
    ]);
  });

  it("can be silenced with a reason", () => {
    const css =
      "/* better-css-modules-disable-next-line tokens/unknown -- set inline by the date picker */\n@container style(--writng: vertical) { .a {} }";
    expect(check(css, writing)).toEqual([]);
  });
});

describe("checkCss: internal names", () => {
  const message =
    "tokens/internal: --gray-900 is internal to the global CSS; use a token with a category prefix";

  it("reports a name the global CSS declares without a category prefix, in any property", () => {
    expect(check(".a { width: var(--gray-900); }")).toEqual([message]);
    expect(diagnose(".a { width: var(--gray-900); }")).toMatchObject([
      { line: 1, column: 13, endColumn: 28 },
    ]);
  });

  it("reports it once in a property of a restricted category", () => {
    expect(check(".a { color: var(--gray-900); }")).toEqual([message]);
  });

  it("reports declaring it", () => {
    const declared =
      "tokens/declaration: --gray-900 is internal to the global CSS and cannot be declared here; rename the custom property";
    expect(check(".a { --gray-900: red; }")).toEqual([declared]);
  });

  it("leaves a module's own custom properties free outside the restricted categories", () => {
    expect(check(".a { --glow: red; width: var(--glow); }")).toEqual([]);
  });
});

describe("checkCss: what passes", () => {
  it.each([
    ["a token", "color: var(--color-fg-base)"],
    ["a token with !important", "color: var(--color-fg-base) !important"],
    ["arithmetic on a token", "padding: calc(var(--spacing) * 4)"],
    ["negated token arithmetic", "margin-inline: calc(var(--spacing) * -2) auto"],
    ["light-dark() of tokens", "color: light-dark(var(--color-fg-base), var(--color-fg-mute))"],
    ["color-mix() of tokens", "color: color-mix(in oklch, var(--color-fg-base) 50%, transparent)"],
    ["a relative color from a token", "color: oklch(from var(--color-fg-base) l c h / 0.5)"],
    [
      "a gradient of tokens",
      "background: linear-gradient(to right, var(--color-bg-base), transparent)",
    ],
    ["a token in a border", "border: 1px solid var(--color-border-base)"],
    ["a shadow token", "box-shadow: var(--shadow-md)"],
    ["an image", "background: url(a.png) center / cover no-repeat"],
    ["an environment variable", "padding: env(safe-area-inset-left)"],
  ])("accepts %s", (_name, declaration) => {
    expect(check(`.a { ${declaration}; }`)).toEqual([]);
  });

  it.each([
    "margin: 0 auto",
    "padding: 0",
    "inset: 0px",
    "gap: normal",
    "box-shadow: none",
    "border-radius: 0",
    "border: none",
    "fill: none",
    "color: inherit",
    "color: initial",
    "padding: unset",
    "font-size: revert",
    "border-radius: revert-layer",
    "color: currentColor",
    "color: currentcolor",
    "background-color: transparent",
    "background: transparent",
  ])("accepts the keyword in %s", (declaration) => {
    expect(check(`.a { ${declaration}; }`)).toEqual([]);
  });

  it("accepts percentages for spacing and radius, which no token can express", () => {
    expect(
      check(".a { top: 50%; border-radius: 50%; padding: calc(100% - var(--spacing)); }"),
    ).toEqual([]);
    expect(check(".a { font-size: 120%; }")).toHaveLength(1);
  });

  it("does not restrict categories the global CSS declares no token for", () => {
    const css =
      ".a { z-index: 10; font-weight: 700; line-height: 1.5; transition: opacity 200ms ease-out; font: 700 1rem/1.5 serif; font-family: Arial; letter-spacing: 0.025em; animation-timing-function: cubic-bezier(0, 0, 0.2, 1); }";
    expect(check(css, declaring("--color-fg-base"))).toEqual([]);
  });

  it("does not restrict properties outside every category", () => {
    expect(
      check(".a { width: 280px; border-width: 3px; opacity: 0.04; aspect-ratio: 16 / 9; }"),
    ).toEqual([]);
  });

  it("reports nothing without global CSS", () => {
    expect(check(".a { color: #fff; width: var(--color-x); }", globalCssFrom([]))).toEqual([]);
  });

  it("leaves the value of a custom property free", () => {
    const css = ".a { --glow: oklch(0.72 0.17 185 / 0.24); --pad: 13px; }";
    expect(check(css)).toEqual([]);
  });

  // css-tree gives no tree for these, so not even the 13px next to them is seen.
  it("lets values it cannot parse through", () => {
    const css =
      ".a { padding: 13px if(media(width > 600px): 10px; else: 5px); margin: 13px attr(data-w type(<length>), 10px); }";
    expect(check(css)).toEqual([]);
  });
});

describe("checkCss: colors built from other colors", () => {
  it("reports a raw color mixed with a token", () => {
    expect(check(".a { color: color-mix(in oklch, var(--color-fg-base) 50%, white); }")).toEqual([
      `tokens/color: white is a raw value for color; ${COLOR_HINT}`,
    ]);
    expect(check(".a { color: light-dark(#000, var(--color-fg-base)); }")).toHaveLength(1);
  });

  it("reports a custom property that is not a token inside color-mix() and light-dark()", () => {
    expect(check(".a { color: light-dark(var(--glow), var(--color-fg-base)); }")).toEqual([
      `tokens/color: --glow is not a color token; ${COLOR_HINT}`,
    ]);
  });

  it("checks the origin of a relative color", () => {
    expect(check(".a { color: rgb(from #fff r g b / 50%); }")).toEqual([
      `tokens/color: #fff is a raw value for color; ${COLOR_HINT}`,
    ]);
    expect(check(".a { color: oklch(from var(--glow) l c h); }")).toHaveLength(1);
  });

  it("reports a color function with raw channels as a whole, even with var() inside", () => {
    expect(check(".a { color: rgb(0 0 0 / var(--alpha)); }")).toEqual([
      `tokens/color: rgb(0 0 0 / var(--alpha)) is a raw value for color; ${COLOR_HINT}`,
    ]);
  });
});

// A var() in a shorthand could stand for any component. It is taken for the
// color when nothing else in its layer is one.
describe("checkCss: var() in shorthands that hold a color", () => {
  it("takes a var() for the color of a layer that has no other", () => {
    expect(check(".a { border: 1px solid var(--glow); }")).toEqual([
      `tokens/color: --glow is taken for the color of this shorthand and is not a color token; ${COLOR_HINT}, or write the longhand`,
    ]);
    // Without shadow tokens, whose check takes the whole value.
    const colors = declaring("--color-fg-base");
    expect(check(".a { box-shadow: 0 1px 2px var(--glow); }", colors)).toEqual([
      `tokens/color: --glow is taken for the color of this shorthand and is not a color token; ${COLOR_HINT}, or write the longhand`,
    ]);
    expect(check(".a { background: var(--glow); }")).toHaveLength(1);
    expect(check(".a { outline: 2px solid var(--radius-md); }")).toHaveLength(1);
    // Each background layer is judged on its own, so the image of the first
    // one is taken for a color; `background-image` says what it is.
    expect(check(".a { background: var(--hero) center / cover, var(--color-bg-base); }")).toEqual([
      `tokens/color: --hero is taken for the color of this shorthand and is not a color token; ${COLOR_HINT}, or write the longhand`,
    ]);
  });

  it("does not take a var() for the color when the layer already has one", () => {
    expect(check(".a { border: var(--line-thin) solid var(--color-border-base); }")).toEqual([]);
    expect(check(".a { border: var(--line-thin) solid currentColor; }")).toEqual([]);
    expect(check(".a { background: var(--hero) center / cover var(--color-bg-base); }")).toEqual(
      [],
    );
  });

  it("takes a var() of a gradient color stop for a color", () => {
    const css =
      ".a { background-image: radial-gradient(110% 50% at 50% -8%, var(--glow), transparent 60%); }";
    expect(diagnose(css)).toMatchObject([
      {
        rule: "tokens/color",
        line: 1,
        column: 61,
        message: `--glow is not a color token; ${COLOR_HINT}`,
      },
    ]);
  });

  it("does not take a var() of a gradient's direction for a color", () => {
    const css =
      ".a { background: conic-gradient(from var(--angle) at 50% 50%, var(--color-fg-base), var(--color-bg-base)); }";
    expect(check(css)).toEqual([]);
  });

  // A gradient needs two color stops, so a lone var() before two of them may
  // be the direction; before one it can only be a color.
  it("leaves a lone var() before two color stops alone, as it may be the direction", () => {
    const css =
      ".a { background-image: linear-gradient(var(--direction), var(--color-fg-base), var(--color-bg-base)); }";
    expect(check(css)).toEqual([]);
  });

  it("takes a lone var() for a color when only one color stop follows", () => {
    const css = ".a { background-image: linear-gradient(var(--glow), var(--color-bg-base)); }";
    expect(check(css)).toEqual([`tokens/color: --glow is not a color token; ${COLOR_HINT}`]);
  });

  it("takes a lone var() of a color token first for a color stop", () => {
    const css =
      ".a { background-image: linear-gradient(var(--color-fg-bsae), var(--color-fg-base), var(--color-bg-base)); }";
    expect(check(css)).toEqual([
      "tokens/unknown: --color-fg-bsae is not defined in the global CSS; did you mean --color-fg-base?",
    ]);
  });

  it("does not take a var() that is a whole image or a whole shadow for a color", () => {
    const globalCss = declaring("--color-fg-base");
    expect(check(".a { background-image: var(--hero); }", globalCss)).toEqual([]);
    expect(
      check(".a { box-shadow: var(--shadow-md), 0 0 0 2px var(--color-fg-base); }", globalCss),
    ).toEqual([]);
    expect(check(".a { box-shadow: 0 0 0 2px var(--glow); }", globalCss)).toHaveLength(1);
  });
});

describe("checkCss: var() in font, transition and animation", () => {
  it("checks the size before and the line height after the slash of font", () => {
    const globalCss = declaring("--font-size-lg", "--line-height-tight");
    const ok =
      ".a { font: var(--weight) var(--font-size-lg)/var(--line-height-tight) var(--font-sans); }";
    expect(check(ok, globalCss)).toEqual([]);
    expect(check(".a { font: 700 var(--glow)/var(--font-size-lg) serif; }", globalCss)).toEqual([
      "tokens/font-size: --glow is not a font-size token; use a --font-size-* token",
      "tokens/line-height: --font-size-lg is not a line-height token; use a --line-height-* token",
    ]);
  });

  it("does not guess which component a var() of transition or animation is", () => {
    const globalCss = declaring("--duration-fast");
    expect(
      check(".a { transition: opacity var(--duration-fast) var(--ease-out); }", globalCss),
    ).toEqual([]);
    expect(check(".a { transition-duration: var(--ease-out); }", globalCss)).toHaveLength(1);
  });
});

describe("checkCss: numbers", () => {
  it("accepts zero in any unit and rejects other numbers", () => {
    const globalCss = declaring("--z-index-modal", "--line-height-tight", "--duration-fast");
    expect(check(".a { z-index: 0; line-height: 0; transition-duration: 0s; }", globalCss)).toEqual(
      [],
    );
    expect(
      check(".a { z-index: -1; line-height: 1.5; transition-delay: 75ms; }", globalCss),
    ).toEqual([
      "tokens/z-index: -1 is a raw value for z-index; use a --z-index-* token",
      "tokens/line-height: 1.5 is a raw value for line-height; use a --line-height-* token",
      "tokens/duration: 75ms is a raw value for duration; use a --duration-* token",
    ]);
  });

  it("accepts the keywords that are not a point on the scale", () => {
    const globalCss = declaring("--z-index-modal", "--line-height-tight", "--font-weight-bold");
    expect(
      check(".a { z-index: auto; line-height: normal; font-weight: normal; }", globalCss),
    ).toEqual([]);
    expect(check(".a { font-weight: bold; }", globalCss)).toHaveLength(1);
  });

  it("accepts plain numbers as factors of a token and rejects lengths next to it", () => {
    const globalCss = declaring("--spacing", "--z-index-modal");
    expect(check(".a { z-index: calc(var(--z-index-modal) + 1); }", globalCss)).toEqual([]);
    expect(check(".a { padding: calc(var(--spacing) * 4 + 3px); }", globalCss)).toEqual([
      `tokens/spacing: 3px is a raw value for spacing; ${SPACING_HINT}`,
    ]);
  });

  it("rejects arithmetic that involves no token", () => {
    const globalCss = declaring("--spacing", "--line-height-tight");
    expect(check(".a { line-height: calc(1.5); }", globalCss)).toHaveLength(1);
    expect(
      check(".a { padding: clamp(1rem, 2vw, 2rem) env(safe-area-inset-left); }", globalCss),
    ).toHaveLength(3);
  });

  it("reports raw offsets and keeps the keywords around them", () => {
    expect(check(".a { inset: auto -10cqw -25cqh auto; }")).toEqual([
      `tokens/spacing: -10cqw is a raw value for spacing; ${SPACING_HINT}`,
      `tokens/spacing: -25cqh is a raw value for spacing; ${SPACING_HINT}`,
    ]);
  });

  it("checks both radii around the slash", () => {
    expect(check(".a { border-radius: var(--radius-md) 0 / 8px; }")).toHaveLength(1);
  });
});

describe("checkCss: font families", () => {
  const globalCss = declaring("--font-family-sans");
  const HINT = "use a --font-family-* token";

  it("reports each family name and generic family of the list", () => {
    expect(
      check('.a { font-family: "Noto Sans JP", Times New Roman, sans-serif; }', globalCss),
    ).toEqual([
      `tokens/font-family: "Noto Sans JP" is a raw value for font-family; ${HINT}`,
      `tokens/font-family: Times New Roman is a raw value for font-family; ${HINT}`,
      `tokens/font-family: sans-serif is a raw value for font-family; ${HINT}`,
    ]);
  });

  it("accepts a token and the CSS-wide keywords, and nothing after the token", () => {
    expect(check(".a { font-family: var(--font-family-sans); }", globalCss)).toEqual([]);
    expect(check(".a { font-family: inherit; }", globalCss)).toEqual([]);
    expect(check(".a { font-family: var(--font-family-sans), system-ui; }", globalCss)).toEqual([
      `tokens/font-family: system-ui is a raw value for font-family; ${HINT}`,
    ]);
  });

  it("takes everything after the line height of font for the families", () => {
    expect(
      check(".a { font: 700 1rem/1.5 var(--font-family-sans), monospace; }", globalCss),
    ).toEqual([`tokens/font-family: monospace is a raw value for font-family; ${HINT}`]);
    expect(check(".a { font: 1rem/1.5 var(--glow); }", globalCss)).toEqual([
      `tokens/font-family: --glow is not a font-family token; ${HINT}`,
    ]);
  });

  it("takes only the names that end font for the first family when it has no slash", () => {
    expect(check(".a { font: italic large Times New Roman, serif; }", globalCss)).toEqual([
      `tokens/font-family: Times New Roman is a raw value for font-family; ${HINT}`,
      `tokens/font-family: serif is a raw value for font-family; ${HINT}`,
    ]);
    expect(check('.a { font: var(--size) "Noto Sans JP"; }', globalCss)).toHaveLength(1);
    // The var() may be the size, followed by a family that is a token.
    expect(check(".a { font: var(--size) var(--glow); }", globalCss)).toEqual([]);
  });

  it("reports a system font, which sets the family as well", () => {
    expect(check(".a { font: caption; }", globalCss)).toEqual([
      `tokens/font-family: caption is a raw value for font-family; ${HINT}`,
    ]);
    expect(check(".a { font: inherit; }", globalCss)).toEqual([]);
  });
});

describe("checkCss: letter spacing", () => {
  const globalCss = declaring("--letter-spacing-wide");
  const HINT = "use a --letter-spacing-* token";

  it("reports lengths and percentages, which are of the font size and not of the box", () => {
    expect(check(".a { letter-spacing: 0.025em; } .b { letter-spacing: 5%; }", globalCss)).toEqual([
      `tokens/letter-spacing: 0.025em is a raw value for letter-spacing; ${HINT}`,
      `tokens/letter-spacing: 5% is a raw value for letter-spacing; ${HINT}`,
    ]);
  });

  it("accepts a token, normal and zero", () => {
    const css =
      ".a { letter-spacing: var(--letter-spacing-wide); } .b { letter-spacing: normal; } .c { letter-spacing: 0; }";
    expect(check(css, globalCss)).toEqual([]);
  });

  it("leaves word-spacing alone", () => {
    expect(check(".a { word-spacing: 0.25em; }", globalCss)).toEqual([]);
  });
});

describe("checkCss: easings", () => {
  const globalCss = declaring("--easing-out", "--duration-fast");
  const HINT = "use a --easing-* token";

  it("reports easing functions and the keywords that name a curve", () => {
    const css =
      ".a { transition-timing-function: cubic-bezier(0, 0, 0.2, 1), steps(4), linear(0, 0.5 25%, 1); animation-timing-function: ease-out; }";
    expect(check(css, globalCss)).toEqual([
      `tokens/easing: cubic-bezier(0, 0, 0.2, 1) is a raw value for easing; ${HINT}`,
      `tokens/easing: steps(4) is a raw value for easing; ${HINT}`,
      `tokens/easing: linear(0, 0.5 25%, 1) is a raw value for easing; ${HINT}`,
      `tokens/easing: ease-out is a raw value for easing; ${HINT}`,
    ]);
  });

  it("accepts a token and linear, which is no curve", () => {
    expect(
      check(".a { transition-timing-function: var(--easing-out), linear; }", globalCss),
    ).toEqual([]);
  });

  it("reports a token of another category", () => {
    expect(check(".a { animation-timing-function: var(--duration-fast); }", globalCss)).toEqual([
      `tokens/easing: --duration-fast is not an easing token; ${HINT}`,
    ]);
  });

  it("reports raw easings of transition and animation, also in the fallback of a var()", () => {
    const css =
      ".a { transition: opacity var(--duration-fast) ease-in, color var(--duration-fast) var(--glow, steps(2)); animation: spin var(--duration-fast) linear infinite; }";
    expect(check(css, globalCss)).toEqual([
      `tokens/easing: ease-in is a raw value for easing; ${HINT}`,
      `tokens/easing: steps(2) is a raw value for easing; ${HINT}`,
    ]);
  });

  it("does not guess which component a var() of transition or animation is", () => {
    const css =
      ".a { transition: opacity var(--duration-fast) var(--glow); animation: var(--duration-fast) var(--easing-out) spin; }";
    expect(check(css, globalCss)).toEqual([]);
  });
});

// A module that declared `--color-mine: red` could feed any raw value through
// the color category, so token names are not the module's to declare.
describe("checkCss: declaring a custom property under a token name", () => {
  const message = (name: string) =>
    `tokens/declaration: ${name} is a color token name and cannot be declared here; rename the custom property`;

  it("reports the declaration at its name", () => {
    expect(diagnose(".a {\n  --color-mine: red;\n}")).toMatchObject([
      {
        file: FILE,
        rule: "tokens/declaration",
        line: 2,
        column: 3,
        endLine: 2,
        endColumn: 15,
        message:
          "--color-mine is a color token name and cannot be declared here; rename the custom property",
      },
    ]);
  });

  it("reports it whatever the value, also for a declared token", () => {
    expect(check(".a { --color-bg-base: var(--color-fg-base); }")).toEqual([
      message("--color-bg-base"),
    ]);
    expect(check(":global(.dark) .a { --spacing: 0; }")).toEqual([
      "tokens/declaration: --spacing is a spacing token name and cannot be declared here; rename the custom property",
    ]);
  });

  // A module cannot register any custom property: @property is global.
  it("leaves a registration with @property to pure/at-rule", () => {
    const css =
      '@property --color-mine { syntax: "<color>"; inherits: false; initial-value: red; }';
    expect(checkCss(analyzeCss(css, FILE), designSystem)).toMatchObject([
      { rule: "pure/at-rule", line: 1, column: 1 },
    ]);
  });

  it("leaves names outside the restricted categories free", () => {
    expect(check(".a { --glow: red; --COLOR-mine: red; --z-index-top: 1; }")).toEqual([]);
  });

  it("can be silenced like any token rule", () => {
    const css =
      ".inverted {\n  /* better-css-modules-disable-next-line tokens/declaration -- this panel swaps the theme */\n  --color-fg-base: var(--color-bg-base);\n}";
    expect(check(css)).toEqual([]);
  });
});

// A token check cannot see through an @value name, so pure/value reports the
// @value instead.
describe("checkCss: @value names, which the token checks cannot see through", () => {
  const rules = (css: string, globalCss: GlobalCss) =>
    checkCss(analyzeCss(css, FILE), globalCss).map((d) => `${d.line} ${d.rule}`);

  it("reports the @value that stands for a raw color", () => {
    expect(rules("@value brand: #f00;\n.a { color: brand; }", designSystem)).toEqual([
      "1 pure/value",
    ]);
  });

  it("reports the @value that stands for a media query", () => {
    const globalCss = declaring("--breakpoint-md");
    expect(rules("@value sm: (min-width: 123px);\n@media sm { .a {} }", globalCss)).toEqual([
      "1 pure/value",
    ]);
  });
});

describe("checkCss: disable comments", () => {
  const disable = "/* better-css-modules-disable-next-line";

  it("silences the named rule for the declaration on the next line", () => {
    const css = `.a {\n  ${disable} tokens/color -- the brand gradient has no token */\n  color: #fff;\n  background-color: #000;\n}`;
    expect(diagnose(css)).toMatchObject([{ rule: "tokens/color", line: 4 }]);
  });

  it("silences a declaration that spans several lines", () => {
    const css = `.a {\n  ${disable} tokens/color -- decorative */\n  background-image: radial-gradient(\n    red,\n    blue\n  );\n}`;
    expect(check(css)).toEqual([]);
  });

  it("silences only the rules it names", () => {
    const globalCss = declaring("--font-size-md", "--font-weight-bold");
    const font = "font: 700 17px serif;";
    const one = `.a {\n  ${disable} tokens/font-size -- see the design review */\n  ${font}\n}`;
    expect(check(one, globalCss)).toEqual([
      "tokens/font-weight: 700 is a raw value for font-weight; use a --font-weight-* token",
    ]);
    const both = `.a {\n  ${disable} tokens/font-size, tokens/font-weight -- optical alignment */\n  ${font}\n}`;
    expect(check(both, globalCss)).toEqual([]);
  });

  it("silences tokens/internal", () => {
    const css = `.a {\n  ${disable} tokens/internal -- the legacy header */\n  width: var(--gray-900);\n}`;
    expect(check(css)).toEqual([]);
  });

  it("reports a comment without a reason and does not honour it", () => {
    const css = `.a {\n  ${disable} tokens/color */\n  color: #fff;\n}`;
    expect(diagnose(css)).toMatchObject([
      {
        rule: "invalid-disable",
        line: 2,
        column: 3,
        message: 'a disable comment needs a reason: add " -- <why>" after the rule names',
      },
      { rule: "tokens/color", line: 3 },
    ]);
    expect(check(`.a {\n  ${disable} tokens/color -- */\n  color: #fff;\n}`)).toHaveLength(2);
  });

  it("reports a comment that names no rule or an unknown rule", () => {
    expect(check(`.a {\n  ${disable} -- because */\n  color: #fff;\n}`)).toEqual([
      "invalid-disable: a disable comment must name the rules it disables, such as tokens/color",
      `tokens/color: #fff is a raw value for color; ${COLOR_HINT}`,
    ]);
    expect(check(`.a {\n  ${disable} tokens/colour -- because */\n  color: #fff;\n}`)).toEqual([
      'invalid-disable: unknown rule "tokens/colour"',
      `tokens/color: #fff is a raw value for color; ${COLOR_HINT}`,
    ]);
  });

  it.each([
    ["syntax", "the bundlers cannot read the stylesheet either"],
    ["invalid-composes", "the bundlers reject composes there"],
    ["layer/composes", "the plugins stop the build at composes in a layer"],
    ["invalid-disable", "fix or remove the disable comment instead"],
  ])("refuses to disable %s and says why", (rule, reason) => {
    expect(check(`${disable} ${rule} -- legacy */\n.a {}`)).toEqual([
      `invalid-disable: ${rule} cannot be disabled: ${reason}`,
    ]);
  });

  it("reports a bad comment even without global CSS", () => {
    expect(
      check(`.a {\n  ${disable} tokens/color */\n  color: #fff;\n}`, globalCssFrom([])),
    ).toHaveLength(1);
  });

  it("reports a comment that silences nothing: stale, apart from its line or naming another rule", () => {
    const css = [
      ".a {",
      `  ${disable} tokens/color -- the old brand color */`,
      "  color: var(--color-fg-base);",
      `  ${disable} tokens/color -- the logo color */`,
      "",
      "  background-color: #fff;",
      `  ${disable} tokens/radius -- the optical inset */`,
      "  padding: 13px;",
      "}",
    ].join("\n");
    const nothing = "tokens/color is disabled, but nothing on the next line reports it";
    expect(diagnose(css).map((d) => `${d.line}:${d.column} ${d.rule}: ${d.message}`)).toEqual([
      `2:3 invalid-disable: ${nothing}`,
      `4:3 invalid-disable: ${nothing}`,
      `6:21 tokens/color: #fff is a raw value for color; ${COLOR_HINT}`,
      "7:3 invalid-disable: tokens/radius is disabled, but nothing on the next line reports it",
      `8:12 tokens/spacing: 13px is a raw value for spacing; ${SPACING_HINT}`,
    ]);
  });

  it("reports each named rule that silences nothing", () => {
    const globalCss = declaring("--font-size-md", "--color-fg-base");
    const css = `.a {\n  ${disable} tokens/font-size, tokens/color -- optical alignment */\n  font: 700 17px serif;\n}`;
    expect(check(css, globalCss)).toEqual([
      "invalid-disable: tokens/color is disabled, but nothing on the next line reports it",
    ]);
  });

  it("reports a comment for a category the global CSS no longer restricts", () => {
    expect(
      check(`.a {\n  ${disable} tokens/color -- legacy */\n  color: #fff;\n}`, globalCssFrom([])),
    ).toEqual([
      "invalid-disable: tokens/color is disabled, but nothing on the next line reports it",
    ]);
  });

  it("reports a comment that looks like a directive but is neither form", () => {
    const css = [
      "/* better-css-modules-disable-line tokens/color -- legacy */",
      ".a { color: #fff; }",
      "/* better-css-modules-enable */",
      "/* the better-css-modules-disable comments are listed in the README */",
    ].join("\n");
    expect(check(css)).toEqual([
      'invalid-disable: unknown directive "better-css-modules-disable-line"; write better-css-modules-disable-next-line or better-css-modules-disable',
      `tokens/color: #fff is a raw value for color; ${COLOR_HINT}`,
      'invalid-disable: unknown directive "better-css-modules-enable"; write better-css-modules-disable-next-line or better-css-modules-disable',
    ]);
  });
});

describe("checkCss: file-wide disable comments", () => {
  const disable = "/* better-css-modules-disable";

  it("silences the named rules everywhere in the file", () => {
    const css = [
      "/* The card of the legacy checkout. */",
      `${disable} tokens/color, pure/id -- the legacy checkout is replaced next quarter */`,
      ".a { color: #fff; }",
      "#b { background-color: #000; }",
      ".c { padding: 13px; }",
    ].join("\n");
    expect(diagnose(css).map((d) => `${d.line} ${d.rule}`)).toEqual(["5 tokens/spacing"]);
  });

  it("reports one after the first rule, at-rule or declaration and does not honour it", () => {
    const after = `.a { color: #fff; }\n${disable} tokens/color -- legacy */\n.b { color: #000; }`;
    const inside = `.a {\n  ${disable} tokens/color -- legacy */\n  color: #fff;\n}`;
    const message =
      "invalid-disable: a file-wide disable comment must come before the first rule, at-rule or declaration";
    expect(check(after)).toEqual([
      `tokens/color: #fff is a raw value for color; ${COLOR_HINT}`,
      message,
      `tokens/color: #000 is a raw value for color; ${COLOR_HINT}`,
    ]);
    expect(check(inside)).toEqual([
      message,
      `tokens/color: #fff is a raw value for color; ${COLOR_HINT}`,
    ]);
  });

  it("reports a rule that nothing in the file reports", () => {
    expect(check(`${disable} tokens/color -- legacy */\n.a { padding: 13px; }`)).toEqual([
      "invalid-disable: tokens/color is disabled, but nothing reports it for this file",
      `tokens/spacing: 13px is a raw value for spacing; ${SPACING_HINT}`,
    ]);
  });

  it("needs a reason and the rules like the next-line form", () => {
    expect(check(`${disable} tokens/color */\n.a { color: #fff; }`)).toEqual([
      'invalid-disable: a disable comment needs a reason: add " -- <why>" after the rule names',
      `tokens/color: #fff is a raw value for color; ${COLOR_HINT}`,
    ]);
    expect(check(`${disable} syntax -- legacy */\n.a {}`)).toEqual([
      "invalid-disable: syntax cannot be disabled: the bundlers cannot read the stylesheet either",
    ]);
  });
});

describe("checkCss: the layer the plugins put the module in", () => {
  const layer = { name: "components", order: ["base", "components"] };
  const check = (css: string) =>
    checkCss(analyzeCss(css, FILE), globalCssFrom([]), layer)
      .filter((d) => !d.rule.startsWith("pure/"))
      .map((d) => `${d.line}:${d.column} ${d.rule}`);

  it("reports @layer, which would nest in the layer the module is put in", () => {
    expect(check("@layer a, b;\n@media print {\n  @layer c { .a { color: red; } }\n}")).toEqual([
      "1:1 layer/nested",
      "3:3 layer/nested",
    ]);
  });

  it("reports composes", () => {
    expect(check(".a { color: red; }\n.b { composes: a; }")).toEqual(["2:6 layer/composes"]);
  });

  it("silences layer/nested but not layer/composes", () => {
    const css = [
      "/* better-css-modules-disable-next-line layer/nested -- a sublayer of components */",
      "@layer x { .a { color: red; } }",
      ".b {",
      "  /* better-css-modules-disable-next-line layer/composes -- legacy */",
      "  composes: a;",
      "}",
    ].join("\n");
    expect(check(css)).toEqual(["4:3 invalid-disable", "5:3 layer/composes"]);
  });

  it("reports nothing about layers without one", () => {
    const css = "@layer a;\n.a { color: red; }\n.b { composes: a; }";
    const rules = checkCss(analyzeCss(css, FILE), globalCssFrom([])).map((d) => d.rule);
    expect(rules.filter((rule) => rule.startsWith("layer/"))).toEqual([]);
  });
});

describe("checkCss: ranges", () => {
  /** The text each single-line diagnostic covers, from its column to just before its end column. */
  const covered = (css: string, layer?: { name: string; order: string[] }) => {
    const lines = css.split("\n");
    return checkCss(analyzeCss(css, FILE), designSystem, layer).map((d) => {
      expect(d.endLine).toBe(d.line);
      return `${d.rule} ${lines[d.line - 1].slice(d.column - 1, (d.endColumn ?? 0) - 1)}`;
    });
  };

  it("ends every range just after its last character", () => {
    const css = [
      "/* better-css-modules-disable-next-line pure/id -- nothing below */",
      "",
      "#main { color: #fff !important; --color-x: 0; }",
      ".a .b { composes: c; }",
      "@font-face { font-family: x; }",
      "@keyframes :global(spin) {}",
      ".c { color: var(--color-fg-bsae); }",
      "div {}",
      ".d p {}",
    ].join("\n");
    expect(covered(css)).toEqual([
      "invalid-disable /* better-css-modules-disable-next-line pure/id -- nothing below */",
      "pure/id #main",
      "tokens/color #fff",
      "pure/important !important",
      "tokens/declaration --color-x",
      "invalid-composes composes: c;",
      "pure/at-rule @font-face",
      "pure/global :global(spin)",
      "tokens/unknown var(--color-fg-bsae)",
      "pure/selector div",
      "pure/subject p",
    ]);
    expect(covered("@layer x {}\n.a {\n  composes: b;\n}", { name: "x", order: ["x"] })).toEqual([
      "layer/nested @layer",
      "layer/composes composes",
    ]);
  });
});

describe("checkCss: composes", () => {
  const css = ".a {}\n.a .b { composes: a; }\n.c:hover {\n  composes: a;\n}\n.d { composes: a; }";
  const found = (css: string, layer?: { name: string; order: string[] }) =>
    checkCss(analyzeCss(css, FILE), globalCssFrom([]), layer)
      .filter((d) => !d.rule.startsWith("pure/"))
      .map((d) => `${d.line}:${d.column}-${d.endLine}:${d.endColumn} ${d.rule}`);

  it("reports composes in a rule that is not a single local class", () => {
    expect(found(css)).toEqual(["2:9-2:21 invalid-composes", "4:3-4:15 invalid-composes"]);
    expect(
      checkCss(analyzeCss(css, FILE), globalCssFrom([])).map(({ message }) => message),
    ).toEqual(
      Array(2).fill(
        "composes is only allowed in a top-level rule whose selector is a single local class",
      ),
    );
  });

  it("reports composes in a nested rule, which both bundlers reject", () => {
    const nested = [
      ".a {}",
      ".b {",
      "  .c { composes: a; }",
      "  &:hover { composes: a; }",
      "  @media (width > 40rem) { composes: a; }",
      "}",
    ].join("\n");
    expect(found(nested)).toEqual([
      "3:8-3:20 invalid-composes",
      "4:13-4:25 invalid-composes",
      "5:28-5:40 invalid-composes",
    ]);
  });

  it.each([
    "@media (width > 40rem)",
    "@layer x",
    "@scope (.x)",
    "@supports (display: grid)",
    "@container (width > 1px)",
  ])("reports composes in a rule inside %s, which lightningcss rejects", (atRule) => {
    expect(found(`.a {}\n${atRule} {\n  .b { composes: a; }\n}`)).toEqual([
      "3:8-3:20 invalid-composes",
    ]);
  });

  it("reports only layer/composes when the module goes in a layer", () => {
    expect(found(css, { name: "components", order: ["components"] })).toEqual([
      "2:9-2:17 layer/composes",
      "4:3-4:11 layer/composes",
      "6:6-6:14 layer/composes",
    ]);
  });
});

describe("check", () => {
  const created: string[] = [];
  afterAll(async () => {
    await Promise.all(created.map((dir) => fs.rm(dir, { recursive: true, force: true })));
  });

  /** A project at its real path, since diagnostics come back at real paths. */
  async function project(files: Record<string, string>): Promise<string> {
    const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "bcm-check-")));
    created.push(dir);
    for (const [name, content] of Object.entries(files)) {
      await fs.mkdir(path.dirname(path.join(dir, name)), { recursive: true });
      await fs.writeFile(path.join(dir, name), content, "utf-8");
    }
    await useContentMapper(dir);
    return dir;
  }

  const checkIn = (dir: string, config: Config = {}) =>
    checkProject(resolveConfig({ globalCss: ["./src/global.css"], ...config }, dir));
  const run = async (dir: string, config: Config = {}) =>
    (await checkIn(dir, config)).diagnostics.map(
      (d) => `${path.relative(dir, d.file)}:${d.line}:${d.column} ${d.rule}`,
    );

  const card = {
    "src/global.css":
      "@layer components;\n:root {\n  --color-fg-base: #000;\n}\n.dark {\n  --color-fg-loud: red;\n}\n",
    "src/card.module.css": ".used {\n  color: #fff;\n}\n.ghost {}\n.a .b {\n  composes: used;\n}\n",
    "src/card.ts": 'import styles from "./card.module.css";\nexport const card = styles.used;\n',
  };

  it("reports every problem of the modules, their usage and the global CSS, sorted", async () => {
    const dir = await project({ ...card, "src/broken.module.css": ".a {\n" });
    expect(await run(dir)).toEqual([
      "src/broken.module.css:1:1 syntax",
      "src/card.module.css:2:10 tokens/color",
      "src/card.module.css:4:1 usage/unused-class",
      "src/card.module.css:5:1 usage/unused-class",
      "src/card.module.css:5:4 usage/unused-class",
      "src/card.module.css:6:3 invalid-composes",
      "src/global.css:6:3 tokens/declaration",
    ]);
  });

  it("keeps reporting the other files when a selector has no subject compound", async () => {
    const dir = await project({
      ...card,
      "src/bad.module.css": ".a {\n  :global {\n    .b {}\n  }\n}\n.c > {}\n",
    });
    expect(await run(dir)).toEqual([
      "src/bad.module.css:1:1 usage/unused-module",
      "src/bad.module.css:2:3 pure/global",
      "src/bad.module.css:6:4 syntax",
      "src/card.module.css:2:10 tokens/color",
      "src/card.module.css:4:1 usage/unused-class",
      "src/card.module.css:5:1 usage/unused-class",
      "src/card.module.css:5:4 usage/unused-class",
      "src/card.module.css:6:3 invalid-composes",
      "src/global.css:6:3 tokens/declaration",
    ]);
  });

  it("checks a module reached through a symlink as well as directly once", async () => {
    const dir = await project({
      "src/global.css": card["src/global.css"],
      "src/real/card.module.css": card["src/card.module.css"],
      "src/card.ts":
        'import styles from "./alias/card.module.css";\nexport const card = styles.used;\n',
    });
    await fs.symlink(path.join(dir, "src/real"), path.join(dir, "src/alias"));
    expect((await checkIn(dir)).modules).toBe(1);
    expect(await run(dir)).toEqual([
      "src/global.css:6:3 tokens/declaration",
      "src/real/card.module.css:2:10 tokens/color",
      "src/real/card.module.css:4:1 usage/unused-class",
      "src/real/card.module.css:5:1 usage/unused-class",
      "src/real/card.module.css:5:4 usage/unused-class",
      "src/real/card.module.css:6:3 invalid-composes",
    ]);
  });

  describe("disable comments for the usage rules", () => {
    const next = "/* better-css-modules-disable-next-line";
    const file = "/* better-css-modules-disable";
    const usedCard = {
      "src/global.css": "",
      "src/card.ts": 'import styles from "./card.module.css";\nexport const card = styles.used;\n',
    };

    it("silences usage/unused-class above the rule of the class's first occurrence", async () => {
      const dir = await project({
        ...usedCard,
        "src/card.module.css": [
          ".used {}",
          `${next} usage/unused-class -- the CMS adds these classes */`,
          ".cms,",
          ".cms-wide {}",
          ".used .ghost {}",
          `${next} usage/unused-class -- a later occurrence */`,
          ".ghost {}",
        ].join("\n"),
      });
      expect(await run(dir)).toEqual([
        "src/card.module.css:5:7 usage/unused-class",
        "src/card.module.css:6:1 invalid-disable",
      ]);
    });

    it("silences usage/unused-class and usage/unused-module file-wide", async () => {
      const dir = await project({
        ...usedCard,
        "src/card.module.css": `${file} usage/unused-class -- the CMS adds these classes */\n.used {}\n.cms {}\n`,
        "src/print.module.css": `${file} usage/unused-module -- loaded by the print preview */\n.page {}\n`,
      });
      expect(await run(dir)).toEqual([]);
    });

    it("leaves usage/unused-module to the file-wide form", async () => {
      const dir = await project({
        ...usedCard,
        "src/card.module.css": ".used {}\n",
        "src/print.module.css": `${next} usage/unused-module -- loaded by the print preview */\n.page {}\n`,
      });
      expect((await checkIn(dir)).diagnostics).toMatchObject([
        { line: 1, column: 1, rule: "usage/unused-module" },
        {
          line: 1,
          column: 1,
          rule: "invalid-disable",
          message:
            "usage/unused-module can only be disabled file-wide: write better-css-modules-disable at the top of the file",
        },
      ]);
    });

    it("silences usage/unanalyzable in the source from the module, counting every class used", async () => {
      const files = {
        ...usedCard,
        "src/card.ts":
          'import styles from "./card.module.css";\nexport const card = (tone: string) => styles[tone];\n',
      };
      const silenced = await project({
        ...files,
        "src/card.module.css": `${file} usage/unanalyzable -- the tone comes from the API */\n.loud {}\n.quiet {}\n`,
      });
      expect(await run(silenced)).toEqual([]);
      const nextLine = await project({
        ...files,
        "src/card.module.css": `${next} usage/unanalyzable -- the tone comes from the API */\n.loud {}\n`,
      });
      expect((await checkIn(nextLine)).diagnostics).toMatchObject([
        {
          file: path.join(nextLine, "src/card.module.css"),
          rule: "invalid-disable",
          message:
            "usage/unanalyzable can only be disabled file-wide: write better-css-modules-disable at the top of the file",
        },
        {
          file: path.join(nextLine, "src/card.ts"),
          line: 2,
          column: 39,
          rule: "usage/unanalyzable",
        },
      ]);
    });
  });

  describe("rules the config turns off", () => {
    it("reports nothing of them in the modules, their usage and the global CSS", async () => {
      const dir = await project(card);
      const rules = {
        "tokens/color": "off",
        "usage/unused-class": "off",
        "tokens/declaration": "off",
      } as const;
      expect(await run(dir, { rules })).toEqual(["src/card.module.css:6:3 invalid-composes"]);
    });

    it("reports a disable comment that names one as silencing nothing", async () => {
      const dir = await project({
        ...card,
        "src/global.css": "",
        "src/card.module.css": [
          "/* better-css-modules-disable usage/unused-class -- the CMS adds these classes */",
          ".used {",
          "  /* better-css-modules-disable-next-line tokens/color -- the brand mark is always white */",
          "  color: #fff;",
          "}",
          ".cms {}",
        ].join("\n"),
      });
      const rules = { "tokens/color": "off", "usage/unused-class": "off" } as const;
      expect(
        (await checkIn(dir, { rules })).diagnostics.map(
          ({ line, column, rule, message }) => `${line}:${column} ${rule}: ${message}`,
        ),
      ).toEqual([
        "1:1 invalid-disable: usage/unused-class is disabled, but nothing reports it for this file",
        "3:3 invalid-disable: tokens/color is disabled, but nothing on the next line reports it",
      ]);
    });

    it("counts every class used in a module whose usage cannot be traced with usage/unanalyzable off", async () => {
      const dir = await project({
        "src/global.css": "",
        "src/card.module.css": ".loud {}\n.quiet {}\n",
        "src/card.ts":
          'import styles from "./card.module.css";\nexport const card = (tone: string) => styles[tone];\n',
      });
      expect(await run(dir)).toEqual(["src/card.ts:2:39 usage/unanalyzable"]);
      expect(await run(dir, { rules: { "usage/unanalyzable": "off" } })).toEqual([]);
    });

    it("leaves baseline off until the config sets it to error", async () => {
      const dir = await project({
        ...card,
        "src/global.css": "",
        "src/card.module.css": ".used {\n  forced-color-adjust: none;\n}\n",
      });
      expect(await run(dir)).toEqual([]);
      expect(await run(dir, { rules: { baseline: "error" } })).toEqual([
        "src/card.module.css:2:3 baseline",
      ]);
    });
  });

  it("still counts a module an @value imports from as imported when pure/value is disabled", async () => {
    const dir = await project({
      ...card,
      "src/global.css": "",
      "src/card.module.css": [
        "/* better-css-modules-disable-next-line pure/value -- shared with the Vite-only widget */",
        "@value brand from './colors.module.css';",
        ".used {}",
      ].join("\n"),
      "src/colors.module.css":
        "/* better-css-modules-disable pure/value -- shared with the Vite-only widget */\n@value brand: red;\n",
    });
    expect(await run(dir)).toEqual([]);
  });

  it("counts the modules and names the token categories it restricts", async () => {
    const dir = await project({
      ...card,
      "src/global.css":
        ":root {\n  --spacing: 0.25rem;\n  --color-fg-base: #000;\n  --gray: #111;\n}\n",
      "src/other.module.css": ".a {}\n",
    });
    expect(await checkIn(dir)).toMatchObject({ modules: 2, tokens: ["color", "spacing"] });
    expect(await checkIn(dir, { globalCss: [] })).toMatchObject({ modules: 2, tokens: [] });
  });

  it("checks the modules against the layer the config names", async () => {
    const dir = await project({
      ...card,
      "src/global.css": "@layer components;\n",
      "src/card.module.css": "@layer x {\n  .used {}\n}\n",
    });
    expect(await run(dir, { layer: "components" })).toEqual([
      "src/card.module.css:1:1 layer/nested",
    ]);
  });

  it("refuses a layer the global CSS does not declare", async () => {
    const dir = await project(card);
    await expect(run(dir, { layer: "ui" })).rejects.toBeInstanceOf(ConfigError);
  });

  it("refuses global CSS it cannot read", async () => {
    const dir = await project({ ...card, "src/global.css": '@import "./missing.css";\n' });
    await expect(run(dir)).rejects.toBeInstanceOf(ConfigError);
  });

  it("refuses an include that matches no file", async () => {
    const dir = await project(card);
    const checking = run(dir, { include: ["app/**/*.module.css", "!app/legacy/**"] });
    await expect(checking).rejects.toThrow(
      new ConfigError(
        `include matches no files in the project root ${dir}: app/**/*.module.css, !app/legacy/**`,
      ),
    );
    await expect(checking).rejects.toBeInstanceOf(ConfigError);
  });
});
