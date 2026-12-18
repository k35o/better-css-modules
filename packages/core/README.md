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

`defineConfig` returns the config as it is and types it. The settings are described in the [project README](https://github.com/k35o/better-css-modules#configuration), and the rules `check` reports in [Rules](https://github.com/k35o/better-css-modules#rules).

## Exports

The main entry exports `defineConfig` and the `Config` type only. `@better-css-modules/core/internal` is what the CLI and the plugins share: it is for those packages only, outside semver, and may change in any release. The CLI and the plugins depend on core at the exact version they are released with, so each gets the internal entry it was built against.

## License

MIT
