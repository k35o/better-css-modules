import { describe, it, expect, beforeAll, afterAll } from "vite-plus/test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import postcss from "postcss";
import { build as vite, createServer, type Rolldown } from "vite";
import { build as tsdown } from "vite/pack";
import betterCssModules, { type Options } from "../src/index.js";

// Each bundler builds an entry that imports one CSS Modules file, with its CSS
// Modules transform naming classes `<local>_scoped`.

let dir: string;
let previousCwd: string;

beforeAll(async () => {
  // The working directory comes back resolved (/private/var on macOS); so must the paths.
  dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "bcm-vite-")));
  const config = { globalCss: ["./src/global.css"], silent: true };
  const configs = {
    "better-css-modules.config.mjs": { ...config, layer: "components" },
    "no-layer.config.mjs": config,
    "undeclared-layer.config.mjs": { ...config, layer: "ui" },
  };
  for (const [name, content] of Object.entries(configs)) {
    await fs.writeFile(path.join(dir, name), `export default ${JSON.stringify(content)};\n`);
  }
  const files = {
    "global.css": "@layer base, components, utilities;\n",
    "button.module.css": ".root { color: red; }\n.root:hover { color: blue; }\n",
    "plain.css": ".plain { color: green; }\n",
    "button.js":
      'import "./plain.css";\nimport styles from "./button.module.css";\nexport default styles.root;\n',
    "composed.module.css": ".a { color: red; }\n.b { composes: a; }\n",
    "composed.js": 'import styles from "./composed.module.css";\nexport default styles.b;\n',
  };
  await fs.mkdir(path.join(dir, "src"));
  for (const [name, content] of Object.entries(files)) {
    await fs.writeFile(path.join(dir, "src", name), content);
  }
  // The plugin reads the config file in the working directory.
  previousCwd = process.cwd();
  process.chdir(dir);
});

afterAll(async () => {
  process.chdir(previousCwd);
  await fs.rm(dir, { recursive: true, force: true });
});

/** Layers in the order the stylesheet first mentions them, and the selectors of the rules in each. */
function layout(css: string): { order: string[]; rules: Record<string, string[]> } {
  const order = new Set<string>();
  const rules: Record<string, string[]> = {};
  postcss.parse(css).each((node) => {
    if (node.type === "rule") (rules["(none)"] ??= []).push(node.selector);
    if (node.type !== "atrule" || node.name !== "layer") return;
    for (const name of node.params.split(",")) order.add(name.trim());
    node.each((child) => {
      if (child.type === "rule") (rules[node.params] ??= []).push(child.selector);
    });
  });
  return { order: [...order], rules };
}

type Build = (entry: string, pluginOptions?: Options) => Promise<string>;

const viteCss: Build = async (entry, pluginOptions) => {
  const result = await vite({
    root: dir,
    configFile: false,
    logLevel: "silent",
    plugins: [betterCssModules(pluginOptions)],
    css: { modules: { generateScopedName: "[local]_scoped" } },
    build: {
      write: false,
      minify: false,
      lib: { entry: `src/${entry}.js`, formats: ["es"], cssFileName: "style" },
    },
  });
  const [{ output }] = (Array.isArray(result) ? result : [result]) as Rolldown.RolldownOutput[];
  const sheet = output.find((file) => file.fileName.endsWith(".css"));
  return sheet?.type === "asset" ? String(sheet.source) : "";
};

const builds: [name: string, build: Build, scoped: string][] = [
  ["Vite", viteCss, "root_scoped"],
  [
    "tsdown",
    async (entry) => {
      await tsdown({
        cwd: dir,
        config: false,
        entry: [`src/${entry}.js`],
        outDir: `dist/tsdown-${entry}`,
        logLevel: "silent",
        dts: false,
        plugins: [betterCssModules()],
        css: { modules: { generateScopedName: "[local]_scoped" } },
      });
      return fs.readFile(path.join(dir, `dist/tsdown-${entry}/style.css`), "utf-8");
    },
    "root_scoped",
  ],
];

describe("wrapping CSS Modules in a layer", () => {
  it.each(builds)("%s puts the scoped rules in the layer", async (_name, build, scoped) => {
    expect(layout(await build("button"))).toEqual({
      order: ["base", "components", "utilities"],
      rules: { "(none)": [".plain"], components: [`.${scoped}`, `.${scoped}:hover`] },
    });
  });

  // Wrapped after the CSS Modules transform, composes would already be gone.
  it.each(builds)("%s wraps before its CSS Modules transform", async (_name, build) => {
    await expect(build("composed")).rejects.toThrow(
      "composes does not work inside a cascade layer",
    );
  });

  it("leaves modules as written when the config names no layer", async () => {
    expect(layout(await viteCss("button", { config: "no-layer.config.mjs" }))).toEqual({
      order: [],
      rules: { "(none)": [".plain", ".root_scoped", ".root_scoped:hover"] },
    });
  });

  it("stops at a layer the global CSS does not declare", async () => {
    await expect(viteCss("button", { config: "undeclared-layer.config.mjs" })).rejects.toThrow(
      'layer "ui" is not declared by the global CSS',
    );
  });

  it("stops when the working directory has no config file", async () => {
    const elsewhere = path.join(dir, "src");
    process.chdir(elsewhere);
    try {
      await expect(viteCss("button")).rejects.toThrow(
        `no better-css-modules.config.* in the working directory ${elsewhere}`,
      );
    } finally {
      process.chdir(dir);
    }
  });
});

describe("CSS Modules asked for with a query", () => {
  /** What Vite's dev server answers for the module. */
  async function serve(query: string): Promise<string> {
    const server = await createServer({
      root: dir,
      configFile: false,
      logLevel: "silent",
      plugins: [betterCssModules()],
      css: { modules: { generateScopedName: "[local]_scoped" } },
      server: { middlewareMode: true, ws: false },
    });
    try {
      const result = await server.transformRequest(`/src/button.module.css${query}`);
      return result?.code ?? "";
    } finally {
      await server.close();
    }
  }

  /** The string a module exports by default. */
  const exported = (code: string): string =>
    JSON.parse(/^export default (".*")/.exec(code)?.[1] ?? "null");

  const wrapped = {
    order: ["base", "components", "utilities"],
    rules: { components: [".root_scoped", ".root_scoped:hover"] },
  };

  it("wraps the stylesheet a <link> loads from the dev server", async () => {
    expect(layout(await serve("?direct"))).toEqual(wrapped);
  });

  it("wraps the stylesheet ?inline exports as a string", async () => {
    expect(layout(exported(await serve("?inline")))).toEqual(wrapped);
  });

  it("leaves the source ?raw exports as written", async () => {
    expect(exported(await serve("?raw"))).toBe(
      ".root { color: red; }\n.root:hover { color: blue; }\n",
    );
  });
});
