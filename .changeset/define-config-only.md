---
"@better-css-modules/core": minor
"@better-css-modules/cli": minor
"@better-css-modules/vite": minor
"@better-css-modules/turbopack": minor
---

The main entry of `@better-css-modules/core` exports `defineConfig` and the `Config` type only. `check`, `loadConfig`, `exportTokens`, `formatDiagnostic`, `formatGitHubAnnotation`, `ConfigError` and the types `CheckResult`, `ResolvedConfig`, `Diagnostic`, `DtcgResolver`, `DtcgToken` and `RuleId` move to `@better-css-modules/core/internal`, which the CLI and the plugins share and which may change in any release. Code that called them can run the CLI instead: `better-css-modules check` exits with 1 when it reports a problem and 2 when the config is wrong, `--format github` prints GitHub Actions annotations, and `better-css-modules tokens` prints the DTCG resolver document `exportTokens` returned, as JSON. Code that keeps importing them from `./internal` has to pin core to an exact version.
