import { describe, it, expect, afterAll } from "vite-plus/test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ConfigError, defineConfig, loadConfig, resolveConfig } from "../src/config.js";

const created: string[] = [];

async function project(files: Record<string, string>): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "bcm-config-"));
  created.push(dir);
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, content, "utf-8");
  }
  return dir;
}

afterAll(async () => {
  await Promise.all(created.map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

const CONFIG = "better-css-modules.config.mjs";

/** A project with only a config file, written as the module source given. */
const withConfig = (source: string) => project({ [CONFIG]: source });

/** The message of the ConfigError `load` rejects with. */
async function failure(load: Promise<unknown>): Promise<string> {
  const error = await load.then(
    () => null,
    (error: unknown) => error,
  );
  expect(error).toBeInstanceOf(ConfigError);
  return (error as ConfigError).message;
}

/** How a message names the config file: relative to where the command runs. */
const shown = (dir: string, name = CONFIG) => path.relative(process.cwd(), path.join(dir, name));

const DEFAULTS = {
  include: ["src/**/*.module.css"],
  exclude: [],
  silent: false,
  globalCss: [],
  off: ["baseline"],
};

describe("defineConfig", () => {
  it("returns the config as written", () => {
    const config = { layer: "types" };
    expect(defineConfig(config)).toBe(config);
  });
});

describe("loadConfig", () => {
  it("fills in the defaults, rooted at the cwd, when there is no config file", async () => {
    const dir = await project({});
    expect(await loadConfig({ cwd: dir })).toEqual({
      root: dir,
      file: null,
      ...DEFAULTS,
      tsconfig: path.join(dir, "tsconfig.json"),
    });
  });

  it("fills in what the config file leaves out, rooted at the file's directory", async () => {
    const dir = await withConfig(
      'export default { layer: "components", rules: { baseline: "error" } };\n',
    );
    expect(await loadConfig({ cwd: dir })).toEqual({
      root: dir,
      file: path.join(dir, CONFIG),
      ...DEFAULTS,
      tsconfig: path.join(dir, "tsconfig.json"),
      layer: "components",
      off: [],
    });
  });

  it("takes a key whose value is undefined as left out", async () => {
    const dir = await withConfig(
      "export default { include: undefined, silent: undefined, layer: undefined };\n",
    );
    expect(await loadConfig({ cwd: dir })).toEqual({
      root: dir,
      file: path.join(dir, CONFIG),
      ...DEFAULTS,
      tsconfig: path.join(dir, "tsconfig.json"),
    });
  });

  it("reads TypeScript and CommonJS config files", async () => {
    const ts = await project({
      "better-css-modules.config.ts":
        'const config: { layer: string } = { layer: "types" };\nexport default config;\n',
    });
    expect(await loadConfig({ cwd: ts })).toMatchObject({ layer: "types" });
    const cjs = await project({
      "better-css-modules.config.cjs": 'module.exports = { layer: "types" };\n',
    });
    expect(await loadConfig({ cwd: cjs })).toMatchObject({ layer: "types" });
    const cts = await project({
      "better-css-modules.config.cts": 'export = { layer: "types" };\n',
    });
    expect(await loadConfig({ cwd: cts })).toMatchObject({ layer: "types" });
  });

  const extensions = [".ts", ".mts", ".cts", ".js", ".mjs", ".cjs"];
  it.each(extensions.map((extension, i) => ({ extension, rest: extensions.slice(i) })))(
    "picks better-css-modules.config$extension over the extensions after it",
    async ({ extension, rest }) => {
      const dir = await project(
        Object.fromEntries(
          rest.map((ext) => [
            `better-css-modules.config${ext}`,
            ext === ".cjs"
              ? `module.exports = { layer: "${ext}" };\n`
              : `export default { layer: "${ext}" };\n`,
          ]),
        ),
      );
      const config = await loadConfig({ cwd: dir });
      expect(config.file).toBe(path.join(dir, `better-css-modules.config${extension}`));
    },
  );

  it("loads the file `config` names and roots the config at its directory", async () => {
    const dir = await project({
      [CONFIG]: 'export default { layer: "here" };\n',
      [`app/${CONFIG}`]: 'export default { layer: "there" };\n',
    });
    expect(await loadConfig({ cwd: dir, config: `app/${CONFIG}` })).toMatchObject({
      root: path.join(dir, "app"),
      file: path.join(dir, "app", CONFIG),
      layer: "there",
    });
  });

  it("returns a new object every time", async () => {
    const dir = await project({});
    const first = await loadConfig({ cwd: dir });
    first.include.push("lib/**/*.module.css");
    const second = await loadConfig({ cwd: dir });
    expect(second).not.toBe(first);
    expect(second.include).toEqual(["src/**/*.module.css"]);
  });

  it.each([
    ["better-css-modules.config.mjs", "export default"],
    ["better-css-modules.config.cjs", "module.exports ="],
    ["better-css-modules.config.ts", "export default"],
  ])("sees an edited %s on the next load", async (name, exportAs) => {
    const dir = await project({ [name]: `${exportAs} { layer: "before" };\n` });
    expect(await loadConfig({ cwd: dir })).toMatchObject({ layer: "before" });
    await fs.writeFile(path.join(dir, name), `${exportAs} { layer: "after" };\n`);
    expect(await loadConfig({ cwd: dir })).toMatchObject({ layer: "after" });
  });

  describe("rejects with a ConfigError", () => {
    it("when the file `config` names does not exist", async () => {
      const dir = await project({});
      expect(await failure(loadConfig({ cwd: dir, config: "missing.config.mjs" }))).toBe(
        `config file ${shown(dir, "missing.config.mjs")} does not exist`,
      );
    });

    it("when the config file cannot be loaded, on one line", async () => {
      const dir = await withConfig("export default { include: [ ;\n");
      const message = await failure(loadConfig({ cwd: dir }));
      expect(message.startsWith(`cannot load ${shown(dir)}: `)).toBe(true);
      expect(message).not.toContain("\n");
    });

    it("when the config file throws", async () => {
      const dir = await withConfig('throw new Error("broken\\nhere");\n');
      expect(await failure(loadConfig({ cwd: dir }))).toBe(
        `cannot load ${shown(dir)}: broken here`,
      );
    });

    it("when the config file has no default export", async () => {
      const dir = await withConfig('export const layer = "types";\n');
      expect(await failure(loadConfig({ cwd: dir }))).toBe(`${shown(dir)} has no default export`);
    });

    it.each(["42", "null", "undefined", '["src/**/*.module.css"]', '"src"'])(
      "when the default export is %s",
      async (value) => {
        const dir = await withConfig(`export default ${value};\n`);
        expect(await failure(loadConfig({ cwd: dir }))).toBe(
          `${shown(dir)}: the config must be an object`,
        );
      },
    );

    it.each(["watch", "globalCSS", "root", "baseline"])("for the unknown key %s", async (key) => {
      const dir = await withConfig(`export default { ${key}: true };\n`);
      expect(await failure(loadConfig({ cwd: dir }))).toBe(`${shown(dir)}: unknown key "${key}"`);
    });

    it.each([
      ["include", '"src/**/*.module.css"', "an array of strings"],
      ["exclude", "[1]", "an array of strings"],
      ["globalCss", '"./src/global.css"', "an array of strings"],
      ["layer", "1", "a string"],
      ["tsconfig", "true", "a string"],
      ["silent", '"yes"', "a boolean"],
      ["rules", '"off"', "an object"],
      ["rules", "null", "an object"],
      ["rules", '["pure/id"]', "an object"],
    ])("when %s is %s", async (key, value, expected) => {
      const dir = await withConfig(`export default { ${key}: ${value} };\n`);
      expect(await failure(loadConfig({ cwd: dir }))).toBe(
        `${shown(dir)}: "${key}" must be ${expected}`,
      );
    });
  });
});

describe("resolveConfig", () => {
  it.each([
    ["include", [""]],
    ["include", ["!"]],
    ["exclude", ["src/legacy", ""]],
    ["globalCss", [""]],
  ])("rejects an empty string in %s", (key, value) => {
    const resolve = () => resolveConfig({ [key]: value }, "/project");
    expect(resolve).toThrow(ConfigError);
    expect(resolve).toThrow(`"${key}" must not contain an empty string`);
  });

  it.each([
    ["include", "/project/src/**/*.module.css"],
    ["include", "!/project/src/legacy/**"],
    ["include", "../shared/*.module.css"],
    ["include", "src/../src/**/*.module.css"],
    ["exclude", "/"],
    ["exclude", "/project/src/legacy"],
    ["exclude", "src/legacy/.."],
  ])("rejects in %s the pattern %s, which is not relative to the root", (key, pattern) => {
    const resolve = () => resolveConfig({ [key]: [pattern] }, "/project");
    expect(resolve).toThrow(ConfigError);
    expect(resolve).toThrow(
      `"${key}" pattern "${pattern}" must be relative to the project root /project, without ".."`,
    );
  });

  it.each([
    [undefined, "/project/tsconfig.json"],
    ["tsconfig.app.json", "/project/tsconfig.app.json"],
    ["../tsconfig.json", "/tsconfig.json"],
  ])("resolves the tsconfig %s against the root", (tsconfig, expected) => {
    expect(resolveConfig({ tsconfig }, "/project").tsconfig).toBe(expected);
  });

  describe("rules", () => {
    it("turns off the rules set to off, with baseline, which is off by default", () => {
      const rules = { "pure/id": "off", "tokens/color": "off", "usage/unanalyzable": "error" };
      expect(resolveConfig({ rules }, "/project").off).toEqual([
        "baseline",
        "pure/id",
        "tokens/color",
      ]);
    });

    it("turns baseline on when it is set to error", () => {
      const rules = { baseline: "error", "pure/id": "off" };
      expect(resolveConfig({ rules }, "/project").off).toEqual(["pure/id"]);
    });

    it("takes a rule set to undefined as left out", () => {
      const rules = { baseline: undefined, "pure/id": undefined };
      expect(resolveConfig({ rules }, "/project").off).toEqual(["baseline"]);
    });

    it.each([
      ["syntax", "the bundlers cannot read the stylesheet either"],
      ["invalid-composes", "the bundlers reject composes there"],
      ["invalid-disable", "fix or remove the disable comment instead"],
      ["layer/composes", "the plugins stop the build at composes in a layer"],
    ])("rejects %s, which no disable comment can name either", (rule, reason) => {
      for (const state of ["off", "error"]) {
        const resolve = () => resolveConfig({ rules: { [rule]: state } }, "/project");
        expect(resolve).toThrow(ConfigError);
        expect(resolve).toThrow(`"rules": ${rule} is always on: ${reason}`);
      }
    });

    it.each(["pure/selecter", "tokens/colour", "tokens/*", "tokens", "pure/*", "usage"])(
      "rejects the unknown rule %s",
      (rule) => {
        const resolve = () => resolveConfig({ rules: { [rule]: "off" } }, "/project");
        expect(resolve).toThrow(ConfigError);
        expect(resolve).toThrow(`"rules": unknown rule "${rule}"`);
      },
    );

    it.each(["warn", "on", "Off", true, 0, null])("rejects the state %j", (state) => {
      const resolve = () => resolveConfig({ rules: { "pure/id": state } }, "/project");
      expect(resolve).toThrow(ConfigError);
      expect(resolve).toThrow('"rules" must set pure/id to "off" or "error"');
    });
  });
});
