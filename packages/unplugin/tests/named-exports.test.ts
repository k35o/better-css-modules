import { describe, it, expect, beforeAll, afterAll } from "vite-plus/test";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { rspack, type RspackOptions } from "@rspack/core";
import webpack, { type Configuration } from "webpack";
import { API } from "typescript/sync";

const require = createRequire(import.meta.url);

// With `namedExports`, the type of a module declares each key as a named
// export. These builds run the bundle and compare the names a namespace import
// holds at runtime with the ones the type declares, under the bundlers' defaults.

let dir: string;

beforeAll(async () => {
  dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "bcm-named-")));
  const files = {
    // A name that is no identifier, one that is a keyword of the module
    // system, and a keyframes name.
    "src/a.module.css":
      ".container { color: red; }\n.primary-btn { color: blue; }\n.default { color: green; }\n" +
      "@keyframes spin { to { rotate: 1turn; } }\n.x { animation: spin 1s; }\n",
    "src/entry.js": 'import * as s from "./a.module.css";\nexport default Object.keys(s);\n',
    "better-css-modules.config.mjs": "export default { namedExports: true };\n",
    "tsconfig.json": JSON.stringify({
      compilerOptions: { module: "preserve", noEmit: true },
      include: ["src"],
      contentMappers: [{ package: "@better-css-modules/core", extensions: [".module.css"] }],
    }),
  };
  for (const [name, content] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(dir, name)), { recursive: true });
    await fs.writeFile(path.join(dir, name), content);
  }
  await fs.mkdir(path.join(dir, "node_modules/@better-css-modules"), { recursive: true });
  const core = path.resolve(import.meta.dirname, "../../core");
  await fs.symlink(core, path.join(dir, "node_modules/@better-css-modules/core"), "dir");
});

afterAll(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});

function declaredNames(): string[] {
  const api = new API({ cwd: dir, runExternalCode: true });
  try {
    const tsconfig = path.join(dir, "tsconfig.json");
    const { checker } = api
      .createSnapshot({ openProjects: [tsconfig] })
      .getConfiguredProject(tsconfig)!;
    const module = checker.getSymbolOfSourceFile(path.join(dir, "src/a.module.css"))!;
    return checker
      .getExportsOfModule(module)
      .map(({ name }) => name)
      .filter((name) => name !== "__esModule")
      .sort();
  } finally {
    api.close();
  }
}

type Stats = { hasErrors(): boolean; toString(preset: "errors-only"): string };

/** Run the compiler, then the bundle it wrote, returning the keys of the namespace import. */
async function runtimeNames(
  compiler: { run(callback: (error: Error | null, stats?: Stats) => void): void },
  outDir: string,
): Promise<string[]> {
  await new Promise<void>((resolve, reject) => {
    compiler.run((error, stats) => {
      if (error) reject(error);
      else if (stats?.hasErrors()) reject(new Error(stats.toString("errors-only")));
      else resolve();
    });
  });
  const keys = (require(path.join(outDir, "main.js")) as { default: string[] }).default;
  // css-loader exports the stylesheet as `default` and renames a class `default` to `_default`.
  return keys.filter((key) => !["default", "_default", "__esModule"].includes(key)).sort();
}

/** Bundled for Node as CommonJS, so that the test can require it. */
function nodeBuild(outDir: string) {
  return {
    mode: "development" as const,
    devtool: false as const,
    target: "node" as const,
    context: dir,
    entry: "./src/entry.js",
    output: { path: path.join(dir, outDir), library: { type: "commonjs2" } },
  };
}

describe("namedExports at runtime", () => {
  it("declares what webpack's css-loader exports by default", async () => {
    const config: Configuration = {
      ...nodeBuild("dist/webpack"),
      module: {
        rules: [
          {
            test: /\.css$/,
            use: [{ loader: require.resolve("css-loader"), options: { modules: { auto: true } } }],
          },
        ],
      },
    };
    const names = await runtimeNames(webpack(config), path.join(dir, "dist/webpack"));
    expect(names).toEqual(["container", "primary-btn", "spin", "x"]);
    expect(declaredNames()).toEqual(names);
  });

  it("declares what Rspack's built-in CSS exports", async () => {
    const config: RspackOptions = {
      ...nodeBuild("dist/rspack"),
      module: { rules: [{ test: /\.module\.css$/, type: "css/module" }] },
    };
    const names = await runtimeNames(rspack(config), path.join(dir, "dist/rspack"));
    expect(names).toEqual(["container", "primary-btn", "spin", "x"]);
    expect(declaredNames()).toEqual(names);
  });
});
