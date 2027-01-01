# @better-css-modules/turbopack

## 0.10.1

### Patch Changes

- Updated dependencies:
  - better-css-modules@0.10.1

## 0.10.0

### Minor Changes

- `@better-css-modules/core` and `@better-css-modules/cli` are one package, `better-css-modules`, and are no longer released. The commands, the config and the types are the same. To move, replace the two with `better-css-modules` in `package.json`, import `defineConfig` from `"better-css-modules"` in the config file, and name `{ "package": "better-css-modules" }` in the `contentMappers` of `tsconfig.json`: `check` exits with 2 while the tsconfig names the old one. The Vite plugin and the Turbopack integration keep their names and depend on `better-css-modules`, at the exact version they are released with.

### Patch Changes

- Updated dependencies:
  - better-css-modules@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies:
  - @better-css-modules/core@0.9.0

## 0.8.0

### Minor Changes

- The `namedExports` key is removed: every `.module.css` reads as an object of its classes, the default export Vite and Next.js give it. A `namedExports` left in a config stops every command and build as an unknown key. The content mapper no longer reads the config, so tsc no longer reports a config it cannot load on the `contentMappers` entry; `check` still does.

- The main entry of `@better-css-modules/core` exports `defineConfig` and the `Config` type only. `check`, `loadConfig`, `exportTokens`, `formatDiagnostic`, `formatGitHubAnnotation`, `ConfigError` and the types `CheckResult`, `ResolvedConfig`, `Diagnostic`, `DtcgResolver`, `DtcgToken` and `RuleId` move to `@better-css-modules/core/internal`, which the CLI and the plugins share and which may change in any release. Code that called them can run the CLI instead: `better-css-modules check` exits with 1 when it reports a problem and 2 when the config is wrong, `--format github` prints GitHub Actions annotations, and `better-css-modules tokens` prints the DTCG resolver document `exportTokens` returned, as JSON. Code that keeps importing them from `./internal` has to pin core to an exact version.

- The config takes `rules`, which turns a rule off with `"off"` or on with `"error"`, by the ID diagnostics carry and disable comments name; each `tokens/<category>` is a rule of its own. A rule that is off reports nothing, as if every file disabled it file-wide, and a disable comment naming it silences nothing and is reported as `invalid-disable`. An unknown rule, a value other than `"off"` and `"error"`, and `syntax`, `invalid-composes`, `invalid-disable` and `layer/composes`, which no disable comment can name either, stop every command and build as a config mistake, and are type errors in `defineConfig`.

  The `baseline` key is removed. Write `rules: { baseline: "error" }` in its place; the baseline rule stays off until `rules` turns it on, and a `baseline` key left in a config stops every command and build as an unknown key. `ResolvedConfig` lists the rules that are off in `off`, in place of `baseline`.

- The `typescript` peer of `@better-css-modules/core` narrows from `>=7.1.2` to `^7.1.2`. The content mapper and `typescript/sync`, which `check` reads the usage of the classes through, came in TypeScript 7.1, and a major release of TypeScript may change them. TypeScript 8 joins the range in a minor release once better-css-modules is tested with it.

- `@better-css-modules/webpack`, `@better-css-modules/rspack`, `@better-css-modules/rollup` and `@better-css-modules/esbuild` are no longer released: modules are put in the `layer` by the Vite plugin, which tsdown takes as well, and by `withBetterCssModules` for Next.js (Turbopack). With another bundler the types and `check` work as before, and no module is put in a layer. The Vite plugin no longer goes through unplugin and returns one Vite `Plugin`.

### Patch Changes

- The integration is experimental and outside semver: it runs a loader on CSS Modules through `turbopack.rules` and leaves them CSS, which Next.js does not document, so it may change in any release. The other packages follow semver from 1.0.0, as the Versioning section of the project README describes.

- Updated dependencies:
  - @better-css-modules/core@0.8.0

## 0.7.0

### Minor Changes

- TypeScript 7.1 gets the type of every `.module.css` from core, which is now a content mapper: list `{ "package": "@better-css-modules/core" }` under `contentMappers` in `tsconfig.json` and type-check with `tsc --runExternalCode`. The `.d.ts` files are no longer generated: the `generate` command and its `--watch`, the `outDir` key, `generate()` in core and the generation in the bundler plugins and `withBetterCssModules` are removed, and `rootDirs` and the `__generated__` directory are no longer needed. An `outDir` left in a config stops every command as an unknown key. The plugins and `withBetterCssModules` now only put modules in the `layer` the config names. next build does not pass `--runExternalCode` to tsc, so turn its type-check off with `typescript.ignoreBuildErrors` and run tsc yourself.

### Patch Changes

- Updated dependencies:
  - @better-css-modules/core@0.7.0

## 0.6.0

### Patch Changes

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

- Add the `layer` option. The bundler plugins and the Turbopack integration put every included CSS module in that layer before the bundler's CSS Modules transform runs, behind an `@layer` statement of every layer the global CSS declares, so the order holds whichever stylesheet the browser reads first. The layer must be one the global CSS declares; otherwise the plugins stop and `check` exits with 2. `check` reports a module's own `@layer` as `layer/nested` and `composes`, which does not work inside a layer, as `layer/composes`, and the plugins stop at `composes`. With webpack, Rspack and esbuild, a module's source map points into the wrapped text.

- Breaking: `withBetterCssModules(nextConfig?, { config? })` returns an async config function, so it goes outside every other wrapper. It generates the types only when Next.js loads its config in the development server or production build phase, as `next dev`, `next build` and `next typegen` do, once even though `next build` loads the config in each worker, watches the stylesheets only in the development server phase without keeping the process alive, and stops Next.js when the config cannot be loaded. It no longer adds the `as` rule that renamed every class and wrote `.d.ts` files outside `outDir`; it adds a loader to `turbopack.rules["*.module.css"]` only when the config names a `layer`, and that loader keeps a source map back to the module. `next` ^16 is a peer dependency.

### Patch Changes

- Updated dependencies:
  - @better-css-modules/core@0.2.0

## 0.1.3

### Patch Changes

- Updated dependencies:
  - @better-css-modules/core@0.1.3

## 0.1.2

### Patch Changes

- [#2](https://github.com/k35o/better-css-modules/pull/2) [`1187e4f`](https://github.com/k35o/better-css-modules/commit/1187e4f5c3d47a4f5bf89c1cbfaed509ae5f868f) Thanks [@k35o](https://github.com/k35o)! - Fix chokidar v5 glob pattern incompatibility in watcher and add `silent` config option

  - Fix: watcher now correctly detects file changes by watching base directories with picomatch filtering (chokidar v4+ dropped glob support)
  - Fix: handle CSS module file deletion by removing corresponding `.d.ts` files
  - Feat: add `silent` option to suppress console output

- Updated dependencies [[`1187e4f`](https://github.com/k35o/better-css-modules/commit/1187e4f5c3d47a4f5bf89c1cbfaed509ae5f868f)]:
  - @better-css-modules/core@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies []:
  - @better-css-modules/core@0.1.1
