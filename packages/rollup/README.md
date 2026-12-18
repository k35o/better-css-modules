# @better-css-modules/rollup

Rollup plugin for better-css-modules. It puts every CSS Modules file in the cascade layer the config names, and leaves the files as written without one. The types come from the content mapper of `@better-css-modules/core`.

## Install

```bash
pnpm add -D @better-css-modules/rollup @better-css-modules/core @better-css-modules/cli
```

The config file imports `defineConfig` from `@better-css-modules/core`, and the CLI runs `check`. The plugin needs Rollup 4.

## Usage

```ts
// rollup.config.ts
import betterCssModules from "@better-css-modules/rollup";

export default {
  plugins: [betterCssModules()],
};
```

## Configuration

The plugin takes one option, the config file to use, relative to the working directory: `betterCssModules({ config: "apps/web/better-css-modules.config.ts" })`. By default it reads the `better-css-modules.config.*` in the working directory, the same file the CLI reads. The directory of the config file is the project root, and `include` stays inside it, so put the config in a directory that holds the stylesheets. See the project README for the [Quick Start](https://github.com/k35o/better-css-modules#quick-start), which sets up `tsconfig.json`, the [configuration](https://github.com/k35o/better-css-modules#configuration) and [cascade layers](https://github.com/k35o/better-css-modules#cascade-layers).

## License

MIT
