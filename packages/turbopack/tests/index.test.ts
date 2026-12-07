import {
  describe,
  it,
  expect,
  vi,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
} from "vite-plus/test";
import type { NextConfig } from "next";
import type { PHASE_TYPE } from "next/constants.js";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

let dir: string;

beforeAll(async () => {
  dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "bcm-next-")));
  await fs.mkdir(path.join(dir, "src"));
  await fs.writeFile(path.join(dir, "src/a.module.css"), ".a {}\n");
  await fs.writeFile(path.join(dir, "src/global.css"), "@layer base, components;\n");
  await writeConfig("plain", {});
  await writeConfig("layered", { globalCss: ["./src/global.css"], layer: "components" });
  await fs.writeFile(path.join(dir, "broken.config.mjs"), "export default { watch: true };\n");
});

afterAll(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});

async function writeConfig(name: string, config: object) {
  await fs.writeFile(
    path.join(dir, `${name}.config.mjs`),
    `export default ${JSON.stringify(config)};\n`,
  );
}

const argv1 = process.argv[1];

beforeEach(() => {
  // Each test is a fresh process tree with a fresh module.
  vi.resetModules();
});

afterEach(() => {
  process.argv[1] = argv1;
});

/** The plugin as a process sees it when it first loads next.config. */
async function load() {
  const { withBetterCssModules } = await import("../src/index.js");
  /** Evaluate the config for `phase` as Next.js does, with the config file `name`. */
  const evaluate = (phase: PHASE_TYPE, name = "plain", nextConfig?: NextConfig) =>
    withBetterCssModules(nextConfig, { config: path.join(dir, `${name}.config.mjs`) })(phase);
  return { evaluate };
}

describe("withBetterCssModules: when Next.js loads the config", () => {
  it.each([
    "phase-production-server",
    "phase-export",
    "phase-analyze",
    "phase-test",
    "phase-info",
  ] as const)("leaves the config as it is for %s", async (phase) => {
    const { evaluate } = await load();
    const nextConfig = { reactStrictMode: true };
    // The broken config shows that it is not even read.
    expect(await evaluate(phase, "broken", nextConfig)).toBe(nextConfig);
  });

  it("rejects a config that fails to load, which stops Next.js", async () => {
    const { evaluate } = await load();
    await expect(evaluate("phase-production-build", "broken")).rejects.toThrow(
      'unknown key "watch"',
    );
  });

  it("leaves the config as it is in the process telemetry detaches after next dev", async () => {
    process.argv[1] = "/app/node_modules/next/dist/telemetry/detached-flush.js";
    const { evaluate } = await load();
    const nextConfig = { reactStrictMode: true };
    // The broken config shows that it is not even read.
    expect(await evaluate("phase-development-server", "broken", nextConfig)).toBe(nextConfig);
  });
});

describe("withBetterCssModules: the layer loader", () => {
  const rulesOf = async (nextConfig: NextConfig) =>
    (await (await load()).evaluate("phase-production-build", "layered", nextConfig)).turbopack
      ?.rules;

  const ours = () => ({
    loader: expect.stringMatching(/loader\.mjs$/),
    options: {
      root: dir,
      include: ["src/**/*.module.css"],
      exclude: [],
      globalCss: ["./src/global.css"],
      layer: "components",
    },
  });

  it("adds nothing when the config names no layer", async () => {
    const nextConfig = { reactStrictMode: true };
    expect(await (await load()).evaluate("phase-production-build", "plain", nextConfig)).toBe(
      nextConfig,
    );
  });

  it("adds a rule for CSS Modules files that keeps them CSS Modules", async () => {
    expect(await rulesOf({ reactStrictMode: true })).toEqual({
      "*.module.css": { loaders: [ours()] },
    });
  });

  it("adds the same rule for next dev", async () => {
    const { evaluate } = await load();
    expect((await evaluate("phase-development-server", "layered")).turbopack?.rules).toEqual({
      "*.module.css": { loaders: [ours()] },
    });
  });

  it("hands the loader the config it reads as JSON, which Turbopack compares the options by", async () => {
    const rules = await rulesOf({});
    expect(JSON.parse(JSON.stringify(rules))).toStrictEqual(rules);
  });

  it("keeps the rules already there", async () => {
    expect(await rulesOf({ turbopack: { rules: { "*.svg": ["svg-loader"] } } })).toEqual({
      "*.svg": ["svg-loader"],
      "*.module.css": { loaders: [ours()] },
    });
  });

  it("runs before the loaders a rule for CSS Modules files already has", async () => {
    expect(
      await rulesOf({
        turbopack: { rules: { "*.module.css": { loaders: ["a-loader"], as: "*.js" } } },
      }),
    ).toEqual({ "*.module.css": { loaders: ["a-loader", ours()], as: "*.js" } });
    expect(await rulesOf({ turbopack: { rules: { "*.module.css": ["a-loader"] } } })).toEqual({
      "*.module.css": ["a-loader", ours()],
    });
  });

  it("refuses several rules for CSS Modules files, which it cannot tell apart", async () => {
    await expect(
      rulesOf({
        turbopack: {
          rules: { "*.module.css": [{ loaders: ["a"], condition: "browser" }, { loaders: ["b"] }] },
        },
      }),
    ).rejects.toThrow('turbopack.rules["*.module.css"] lists several rules');
  });
});
