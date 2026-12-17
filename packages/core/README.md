# @better-css-modules/core

The analysis behind better-css-modules: config loading, the TypeScript content mapper that types CSS Modules, and the checks. The CLI and every bundler plugin are built on it. Install it next to them for `defineConfig`, which the config file imports, and list it under `contentMappers` in `tsconfig.json`; see the [project README](https://github.com/k35o/better-css-modules#typescript).

## Install

```bash
pnpm add -D @better-css-modules/core
```

## The config file

```ts
// better-css-modules.config.ts
import { defineConfig } from "@better-css-modules/core";

export default defineConfig({
  globalCss: ["./src/globals.css"],
  layer: "components",
});
```

`defineConfig` returns the config as it is and types it. The settings are described in the [project README](https://github.com/k35o/better-css-modules#configuration).

## API

```ts
import { check, ConfigError, formatDiagnostic, loadConfig } from "@better-css-modules/core";

try {
  const config = await loadConfig();
  const { diagnostics, modules, tokens } = await check(config);
  for (const diagnostic of diagnostics) console.log(formatDiagnostic(diagnostic, process.cwd()));
  console.log(`${modules} modules, tokens: ${tokens.join(", ")}`);
} catch (error) {
  if (!(error instanceof ConfigError)) throw error;
  console.error(error.message);
  process.exitCode = 2;
}
```

- `loadConfig({ cwd?, config? })` loads the config file `config` names, relative to `cwd`, or the `better-css-modules.config.*` in `cwd` (by default the working directory), and returns it as a `ResolvedConfig`: the defaults filled in, checked, and with `root`, the directory every relative path starts from, and `file`, the config file or `null`.
- `check(config)` runs every check, reading the usage of the classes through the TypeScript program of `config.tsconfig`, and returns a `CheckResult`: the sorted `diagnostics`, how many `modules` it checked, and the token categories (`tokens`) the global CSS restricts.
- `exportTokens(config)` reads the global CSS and returns its tokens as a DTCG resolver document, the `DtcgResolver` the `tokens` command prints; see [Token export](https://github.com/k35o/better-css-modules#token-export).
- `formatDiagnostic(diagnostic, cwd)` gives the `file:line:col error rule: message` line of the CLI, and `formatGitHubAnnotation(diagnostic, cwd)` the GitHub Actions workflow command of `--format github`.
- `ConfigError` is a mistake in the config or in the files it names. `loadConfig` throws it, and so does `check` when `include` matches no file, the global CSS cannot be read or does not declare the `layer`, `baseline` is on and web-features is not installed, the tsconfig is missing, cannot be read or has no content mapper, or TypeScript 7.1 is not installed, and `exportTokens` when the global CSS cannot be read or a token has a name DTCG cannot hold.
- The types `Config`, `ResolvedConfig`, `CheckResult`, `Diagnostic`, `RuleId`, `DtcgResolver` and `DtcgToken` describe these.

`@better-css-modules/core/internal` holds what the CLI and the plugins share. It is for those packages only and outside semver.

The rules `check` reports are described in the [project README](https://github.com/k35o/better-css-modules#rules).

## License

MIT
