import { describe, it, expect } from "vite-plus/test";
import { analyzeCss } from "../src/css.js";
import { virtualModule } from "../src/virtual.js";

const defaultExport = { namedExports: false };
const namedExports = { namedExports: true };

function moduleOf(css: string, options: { namedExports: boolean }) {
  return virtualModule(analyzeCss(css, "/project/src/a.module.css"), css, options);
}

function spansOf(css: string, options: { namedExports: boolean }): string[] {
  const { text, mappings } = moduleOf(css, options);
  const kinds = ["verbatim", "atom", "alias"];
  return mappings.map(
    ([virtualStart, virtualLength, originalStart, originalLength, kind]) =>
      `${text.slice(virtualStart, virtualStart + virtualLength)} -> ${css.slice(originalStart, originalStart + originalLength)}@${originalStart} (${kinds[kind]})`,
  );
}

const stylesheet = [
  "@keyframes spin {}",
  ".b {}",
  ".a { animation: spin 1s; }",
  ".b:hover {}",
  "#main {}",
].join("\n");

describe("virtualModule", () => {
  it("declares one readonly string key per class, quoting what is not an identifier", () => {
    expect(
      moduleOf(
        '.container {} .primary-btn {} .say\\"hi {} .sm\\:hidden {} .日本語 {}',
        defaultExport,
      ).text,
    ).toBe(
      [
        "declare const styles: {",
        "  readonly container: string;",
        '  readonly "primary-btn": string;',
        '  readonly "say\\"hi": string;',
        '  readonly "sm:hidden": string;',
        '  readonly "日本語": string;',
        "};",
        "export default styles;",
        "",
      ].join("\n"),
    );
  });

  it("declares an empty object type when there are no classes", () => {
    expect(moduleOf(":global(.x) {}", defaultExport)).toEqual({
      text: ["declare const styles: {", "};", "export default styles;", ""].join("\n"),
      mappings: [],
    });
  });

  it("maps each key to where the stylesheet first declares it", () => {
    expect(spansOf(stylesheet, defaultExport)).toEqual([
      "a -> a@26 (verbatim)",
      "b -> b@20 (verbatim)",
      "main -> main@65 (verbatim)",
      "spin -> spin@11 (verbatim)",
    ]);
  });

  it("maps a keyframes name to its @keyframes even when an animation refers to it first", () => {
    const css = [".a { animation: spin 1s; }", "@keyframes spin {}", ".b { animation: fade 1s; }"];
    expect(spansOf(css.join("\n"), defaultExport)).toEqual([
      "a -> a@1 (verbatim)",
      "b -> b@47 (verbatim)",
      "fade -> fade@62 (verbatim)",
      "spin -> spin@38 (verbatim)",
    ]);
  });

  it("maps a key verbatim only when the stylesheet spells it the same", () => {
    expect(spansOf('.primary-btn {} .sm\\:hidden {} .say\\"hi {}', defaultExport)).toEqual([
      "primary-btn -> primary-btn@1 (verbatim)",
      'say\\"hi -> say\\"hi@32 (verbatim)',
      '"sm:hidden" -> sm\\:hidden@17 (alias)',
    ]);
  });
});

describe("virtualModule with named exports", () => {
  it("exports each class under its own name and marks the module as an ES module", () => {
    expect(moduleOf('.container {} .primary-btn {} .say\\"hi {}', namedExports).text).toBe(
      [
        "declare const _0: string;",
        "export { _0 as container };",
        "declare const _1: string;",
        'export { _1 as "primary-btn" };',
        "declare const _2: string;",
        'export { _2 as "say\\"hi" };',
        "export declare const __esModule: true;",
        "",
      ].join("\n"),
    );
  });

  it("leaves out classes named default and __esModule", () => {
    expect(moduleOf(".default {} .a {} .__esModule {}", namedExports)).toEqual({
      text: [
        "declare const _0: string;",
        "export { _0 as a };",
        "export declare const __esModule: true;",
        "",
      ].join("\n"),
      mappings: [[41, 1, 13, 1, 0]],
    });
  });

  it("maps the exported name of each key to where the stylesheet first declares it", () => {
    expect(spansOf(stylesheet, namedExports)).toEqual([
      "a -> a@26 (verbatim)",
      "b -> b@20 (verbatim)",
      "main -> main@65 (verbatim)",
      "spin -> spin@11 (verbatim)",
    ]);
  });
});
