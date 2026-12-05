import { describe, it, expect, afterAll } from "vite-plus/test";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const TSC = path.join(
  path.dirname(createRequire(import.meta.url).resolve("typescript/package.json")),
  "bin/tsc",
);
const CORE = path.resolve(import.meta.dirname, "..");
const created: string[] = [];

const tsconfig = JSON.stringify({
  compilerOptions: {
    strict: true,
    noEmit: true,
    target: "esnext",
    module: "esnext",
    moduleResolution: "bundler",
  },
  contentMappers: [{ package: "@better-css-modules/core", extensions: [".module.css"] }],
  include: ["src"],
});

async function project(files: Record<string, string>): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "bcm-mapper-"));
  created.push(dir);
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, content, "utf-8");
  }
  await fs.mkdir(path.join(dir, "node_modules/@better-css-modules"), { recursive: true });
  await fs.symlink(CORE, path.join(dir, "node_modules/@better-css-modules/core"), "dir");
  return dir;
}

afterAll(async () => {
  await Promise.all(created.map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

function typeErrors(dir: string, tsconfigDir = "."): string[] {
  const { stdout } = spawnSync(
    process.execPath,
    [TSC, "-p", tsconfigDir, "--pretty", "false", "--runExternalCode"],
    { cwd: dir, encoding: "utf-8" },
  );
  return stdout.match(/^\S+\(\d+,\d+\): error [^\s:]+/gm) ?? [];
}

describe("the content mapper", () => {
  it("types a stylesheet as an object of its classes", async () => {
    const dir = await project({
      "tsconfig.json": tsconfig,
      "src/a.module.css": ".container {} .primary-btn {}",
      "src/a.ts": [
        'import styles from "./a.module.css";',
        'export const used: string[] = [styles.container, styles["primary-btn"]];',
        "export const missing = styles.nope;",
        "",
      ].join("\n"),
    });
    expect(typeErrors(dir)).toEqual(["src/a.ts(3,31): error TS2339"]);
  });

  it("declares named exports when the nearest config above the tsconfig asks for them", async () => {
    const dir = await project({
      "better-css-modules.config.ts": "export default { namedExports: true };",
      "web/tsconfig.json": tsconfig,
      "web/src/a.module.css": ".container {} .primary-btn {}",
      "web/src/a.ts": [
        'import * as styles from "./a.module.css";',
        'import { container, "primary-btn" as primaryBtn } from "./a.module.css";',
        'import wrong from "./a.module.css";',
        'export const used: string[] = [styles.container, styles["primary-btn"], container, primaryBtn, wrong];',
        "",
      ].join("\n"),
    });
    expect(typeErrors(dir, "web")).toEqual(["web/src/a.ts(3,8): error TS1192"]);
  });

  it("leaves a stylesheet that does not parse without classes, hiding no other error", async () => {
    const dir = await project({
      "tsconfig.json": tsconfig,
      "src/a.module.css": ".a { color: red",
      "src/a.ts": 'import styles from "./a.module.css";\nexport const a = styles.a;\n',
      "src/b.ts": 'export const n: number = "n";\n',
    });
    expect(typeErrors(dir)).toEqual([
      "src/a.ts(2,25): error TS2339",
      "src/b.ts(1,14): error TS2322",
    ]);
  });

  it("reports a config it cannot load on the contentMappers entry", async () => {
    const dir = await project({
      "better-css-modules.config.ts": "export default { nope: true };",
      "tsconfig.json": tsconfig,
      "src/a.module.css": ".a {}",
      "src/a.ts": 'import styles from "./a.module.css";\nexport const a = styles.a;\n',
    });
    const { stdout } = spawnSync(
      process.execPath,
      [TSC, "-p", ".", "--pretty", "false", "--runExternalCode"],
      { cwd: dir, encoding: "utf-8" },
    );
    expect(stdout).toMatch(/^tsconfig\.json\(\d+,\d+\): error .+unknown key "nope"/m);
  });
});
