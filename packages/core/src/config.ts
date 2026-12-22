import { createJiti } from "jiti";
import path from "node:path";
import fs from "node:fs";
import {
  type ConfigurableRuleId,
  isConfigurable,
  OFF_BY_DEFAULT,
  whyNotConfigurable,
} from "./rules.js";

/** The config as written in `better-css-modules.config.*`; every key is optional. */
export interface Config {
  /** Glob patterns for target files */
  include?: string[];
  /** Exclusion patterns */
  exclude?: string[];
  /** Leave out the progress lines; diagnostics and errors are always printed */
  silent?: boolean;
  /**
   * Global stylesheets that declare the design tokens, in cascade order:
   * `./` or `../` paths relative to the config, or package specifiers.
   */
  globalCss?: string[];
  /** Cascade layer the bundler plugins wrap every CSS Modules file in; unset leaves files as written */
  layer?: string;
  /**
   * The tsconfig whose program `check` reads for the usage of the classes,
   * relative to the config; its project references are read too.
   */
  tsconfig?: string;
  /**
   * Turn rules off or on by the ID diagnostics carry and disable comments name,
   * `tokens/<category>` for each category. Every rule is on but `baseline`,
   * which reports what is not Baseline newly available by the data of
   * web-features, installed alongside. A rule that is off reports nothing, as
   * if every file disabled it file-wide.
   */
  rules?: { [rule in ConfigurableRuleId]?: "off" | "error" };
}

/** The config with its defaults filled in, checked, and tied to the project root. */
export interface ResolvedConfig {
  /** The directory every relative path is resolved against: the config file's, or the cwd without one. */
  root: string;
  /** Absolute path of the config file, or null without one. */
  file: string | null;
  include: string[];
  exclude: string[];
  silent: boolean;
  globalCss: string[];
  layer?: string;
  /** Absolute path. */
  tsconfig: string;
  /** The rules that report nothing: those `rules` turns off, and those off by default it leaves off. */
  off: ConfigurableRuleId[];
}

/** A mistake in the config or the files it names, which stops a command or a build. */
export class ConfigError extends Error {
  override name = "ConfigError";
}

export function defineConfig(config: Config): Config {
  return config;
}

/** Path of the config file in `cwd`, or null when there is none. */
function configFile(cwd: string): string | null {
  const configFileName = "better-css-modules.config";
  const extensions = [".ts", ".mts", ".cts", ".js", ".mjs", ".cjs"];

  for (const ext of extensions) {
    const configPath = path.resolve(cwd, configFileName + ext);
    if (fs.existsSync(configPath)) return configPath;
  }
  return null;
}

/**
 * Load the config file `config` names, or the one in `cwd` when it names none,
 * and resolve it. Without a config file the defaults apply, rooted at `cwd`.
 */
export async function loadConfig({
  cwd = process.cwd(),
  config,
}: { cwd?: string; config?: string } = {}): Promise<ResolvedConfig> {
  const file = config === undefined ? configFile(cwd) : path.resolve(cwd, config);
  if (file === null) return resolveConfig({}, path.resolve(cwd));
  const name = displayPath(file);
  if (!fs.existsSync(file)) throw new ConfigError(`config file ${name} does not exist`);

  let mod: unknown;
  try {
    // jiti hands a .mjs or .cjs file to Node, whose module cache keeps the first
    // version, so every config is transpiled: a long-lived process (a bundler
    // in watch mode, whose plugin reads it again at each build start) then sees
    // an edited one. jiti's default interop would hide
    // whether there is a default export, and throws on `export default null`.
    const jiti = createJiti(file, { moduleCache: false, interopDefault: false });
    mod = await jiti.evalModule(fs.readFileSync(file, "utf-8"), {
      filename: file,
      async: true,
      forceTranspile: true,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new ConfigError(`cannot load ${name}: ${reason.replace(/\s*\n\s*/g, " ")}`, {
      cause: error,
    });
  }
  // What CommonJS assigns to module.exports is its default export.
  const exports = (mod as { __esModule?: boolean } | null)?.__esModule
    ? (mod as Record<string, unknown>)
    : { default: mod };
  if (!("default" in exports)) throw new ConfigError(`${name} has no default export`);
  return resolveConfig(exports.default, path.dirname(file), file);
}

/** Fill in the defaults of a config and check it; the one place both happen. */
export function resolveConfig(
  config: unknown,
  root: string,
  file: string | null = null,
): ResolvedConfig {
  const fail = (message: string): never => {
    throw new ConfigError(file === null ? message : `${displayPath(file)}: ${message}`);
  };
  if (typeof config !== "object" || config === null || Array.isArray(config)) {
    return fail("the config must be an object");
  }
  const input = config as Record<string, unknown>;
  const keys = [
    "include",
    "exclude",
    "silent",
    "globalCss",
    "layer",
    "tsconfig",
    "rules",
  ] satisfies (keyof Config)[];
  for (const key of Object.keys(input)) {
    if (!(keys as string[]).includes(key)) fail(`unknown key "${key}"`);
  }

  const strings = (key: keyof Config, fallback: string[]): string[] => {
    const value = input[key];
    if (value === undefined) return fallback;
    if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
      return fail(`"${key}" must be an array of strings`);
    }
    if (value.includes("")) fail(`"${key}" must not contain an empty string`);
    return [...value];
  };
  const patterns = (key: "include" | "exclude", fallback: string[]): string[] => {
    const value = strings(key, fallback);
    for (const pattern of value) {
      const glob = key === "include" && pattern.startsWith("!") ? pattern.slice(1) : pattern;
      if (glob === "") fail(`"${key}" must not contain an empty string`);
      // `globFiles` resolves these against the file system, while the matcher of
      // the plugins compares them with paths relative to the root, so the two
      // would take in different files.
      if (path.isAbsolute(glob) || glob.split("/").includes("..")) {
        fail(
          `"${key}" pattern "${pattern}" must be relative to the project root ${root}, without ".."`,
        );
      }
    }
    return value;
  };
  const string = (key: keyof Config): string | undefined => {
    const value = input[key];
    if (value === undefined || typeof value === "string") return value;
    return fail(`"${key}" must be a string`);
  };
  const boolean = (key: keyof Config): boolean => {
    const value = input[key];
    if (value === undefined) return false;
    if (typeof value === "boolean") return value;
    return fail(`"${key}" must be a boolean`);
  };

  const off = (): ConfigurableRuleId[] => {
    const value = input.rules;
    if (value === undefined) return [...OFF_BY_DEFAULT];
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return fail('"rules" must be an object');
    }
    const states = new Map<ConfigurableRuleId, "off" | "error">(
      OFF_BY_DEFAULT.map((rule) => [rule, "off"]),
    );
    for (const [rule, state] of Object.entries(value)) {
      if (!isConfigurable(rule)) return fail(`"rules": ${whyNotConfigurable(rule)}`);
      if (state === undefined) continue;
      if (state !== "off" && state !== "error") {
        return fail(`"rules" must set ${rule} to "off" or "error"`);
      }
      states.set(rule, state);
    }
    return [...states].filter(([, state]) => state === "off").map(([rule]) => rule);
  };

  const layer = string("layer");
  return {
    root,
    file,
    include: patterns("include", ["src/**/*.module.css"]),
    exclude: patterns("exclude", []),
    silent: boolean("silent"),
    globalCss: strings("globalCss", []),
    ...(layer === undefined ? {} : { layer }),
    tsconfig: path.resolve(root, string("tsconfig") ?? "tsconfig.json"),
    off: off(),
  };
}

/** Paths in messages are relative to where the command runs, like those of diagnostics. */
function displayPath(file: string): string {
  return path.relative(process.cwd(), file);
}
