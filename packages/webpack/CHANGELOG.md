# @better-css-modules/webpack

## 0.7.0

### Minor Changes

- TypeScript 7.1 gets the type of every `.module.css` from core, which is now a content mapper: list `{ "package": "@better-css-modules/core" }` under `contentMappers` in `tsconfig.json` and type-check with `tsc --runExternalCode`. The `.d.ts` files are no longer generated: the `generate` command and its `--watch`, the `outDir` key, `generate()` in core and the generation in the bundler plugins and `withBetterCssModules` are removed, and `rootDirs` and the `__generated__` directory are no longer needed. An `outDir` left in a config stops every command as an unknown key. The plugins and `withBetterCssModules` now only put modules in the `layer` the config names. next build does not pass `--runExternalCode` to tsc, so turn its type-check off with `typescript.ignoreBuildErrors` and run tsc yourself.

### Patch Changes

- Updated dependencies:
  - @better-css-modules/core@0.7.0

## 0.6.0

### Patch Changes

- The packages depend on the current releases of what they run with: core on oxc-parser 0.162.0, postcss 8.5.34, source-map-js 1.3.0, jiti 2.7.0 and @csstools/css-syntax-patches-for-csstree 1.1.17, the CLI on cac 7.1.1, and the bundler plugins on unplugin 3.7.0. What `check`, `generate` and the plugins report is the same as before.

- Updated dependencies:
  - @better-css-modules/core@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies:
  - @better-css-modules/core@0.5.0

## 0.4.1

### Patch Changes

- Updated dependencies:
  - @better-css-modules/core@0.4.1

## 0.4.0

### Patch Changes

- Updated dependencies:
  - @better-css-modules/core@0.4.0

## 0.3.0

### Patch Changes

- Updated dependencies:
  - @better-css-modules/core@0.3.0

## 0.2.1

### Patch Changes

- The layer wrapper puts the modules in the layer also when the config is reached through a symlink, with `--config` or a plugin's `config` option: the project root is compared by its real path, as the bundlers hand over real paths.

- Updated dependencies:
  - @better-css-modules/core@0.2.1

## 0.2.0

### Minor Changes

- Breaking: every package is ESM only and requires Node.js 24 or later. A CommonJS config can still `require()` them; a bundler plugin is then the `default` of what `require()` returns (`require("@better-css-modules/webpack").default`).

- Breaking: the config lives only in `better-css-modules.config.*`. The bundler plugins and `withBetterCssModules` no longer take config values; their one option is `config`, the path of the config file relative to the working directory, and the CLI takes the same path as `--config <path>`. The directory of the config file is the project root: `include`, `exclude`, `outDir` and `globalCss` are relative to it. The config is checked, and an unknown key (including `watch`, which is removed), a value of the wrong type, an empty, absolute or `..` pattern, or an `outDir` outside the project root is an error, which the CLI reports in one line. An `exclude` pattern now also leaves out everything beneath it and a `!pattern` in `include` excludes, the same way in generate, check, the watcher and the plugins; only the `outDir` at the project root is left out, not every directory of that name. `silent` now hides only the progress lines: diagnostics, the count of problems and errors are always printed.

- Generate the types from postcss and css-tree instead of regular expressions. The keys are what lightningcss (Turbopack) and postcss-modules (Vite) export: classes, ids, keyframes names and view-transition classes, with `:global`, nesting, `composes`, `@value` and escaped names read the way CSS Modules reads them. Each `.d.ts` mirrors the path of its stylesheet from the project root, and a stylesheet outside the root is refused instead of written outside `outDir`. `node_modules` is never included. `generate` removes the `.d.ts` files it wrote for stylesheets that are gone or no longer included, and leaves any other file in `outDir` alone.

- Write a declaration map next to each generated `.d.ts`. It ties each key to the selector where the key first appears, so go-to-definition on `styles.container`, or on `container` imported by name, opens the `.module.css` at `.container` instead of the generated file.

- Add the `namedExports` option for webpack's css-loader 7 and Rspack's built-in CSS, which export each class by name and have no default export, so that a default import type-checked but was `undefined` at runtime. With `namedExports: true` the `.d.ts` declares each class as a named export and exports `__esModule`, so TypeScript accepts `import * as styles` and `import { container }` and rejects a default import. A class named `default` or `__esModule` is left out, since the two bundlers treat it differently.

- Add the `layer` option. The bundler plugins and the Turbopack integration put every included CSS module in that layer before the bundler's CSS Modules transform runs, behind an `@layer` statement of every layer the global CSS declares, so the order holds whichever stylesheet the browser reads first. The layer must be one the global CSS declares; otherwise the plugins stop and `check` exits with 2. `check` reports a module's own `@layer` as `layer/nested` and `composes`, which does not work inside a layer, as `layer/composes`, and the plugins stop at `composes`. With webpack, Rspack and esbuild, a module's source map points into the wrapped text.

- Make the bundler plugins installable again: they bundle the shared plugin factory instead of depending on the unpublished `@better-css-modules/unplugin`. Each returns its bundler's own plugin type and declares its bundler as a peer dependency: `vite` ^8, `webpack` ^5, `@rspack/core` ^1 or ^2, `rollup` ^4 and `esbuild` ^0.28. The Vite plugin generates the types once per process and config, however many environments Vite builds or projects Vitest runs, tries again at the next build start after a failure, and keeps the `.d.ts` of each changed file in sync; the other plugins generate everything at each build start.

### Patch Changes

- Updated dependencies:
  - @better-css-modules/core@0.2.0

## 0.1.3

### Patch Changes

- Updated dependencies:
  - @better-css-modules/unplugin@0.1.3

## 0.1.2

### Patch Changes

- Updated dependencies []:
  - @better-css-modules/unplugin@0.1.2

## 0.1.1

### Patch Changes

- Initial release

- Updated dependencies []:
  - @better-css-modules/unplugin@0.1.1
