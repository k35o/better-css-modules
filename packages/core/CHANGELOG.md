# @better-css-modules/core

## 0.9.0

## 0.8.0

### Minor Changes

- The `namedExports` key is removed: every `.module.css` reads as an object of its classes, the default export Vite and Next.js give it. A `namedExports` left in a config stops every command and build as an unknown key. The content mapper no longer reads the config, so tsc no longer reports a config it cannot load on the `contentMappers` entry; `check` still does.

- The main entry of `@better-css-modules/core` exports `defineConfig` and the `Config` type only. `check`, `loadConfig`, `exportTokens`, `formatDiagnostic`, `formatGitHubAnnotation`, `ConfigError` and the types `CheckResult`, `ResolvedConfig`, `Diagnostic`, `DtcgResolver`, `DtcgToken` and `RuleId` move to `@better-css-modules/core/internal`, which the CLI and the plugins share and which may change in any release. Code that called them can run the CLI instead: `better-css-modules check` exits with 1 when it reports a problem and 2 when the config is wrong, `--format github` prints GitHub Actions annotations, and `better-css-modules tokens` prints the DTCG resolver document `exportTokens` returned, as JSON. Code that keeps importing them from `./internal` has to pin core to an exact version.

- The config takes `rules`, which turns a rule off with `"off"` or on with `"error"`, by the ID diagnostics carry and disable comments name; each `tokens/<category>` is a rule of its own. A rule that is off reports nothing, as if every file disabled it file-wide, and a disable comment naming it silences nothing and is reported as `invalid-disable`. An unknown rule, a value other than `"off"` and `"error"`, and `syntax`, `invalid-composes`, `invalid-disable` and `layer/composes`, which no disable comment can name either, stop every command and build as a config mistake, and are type errors in `defineConfig`.

  The `baseline` key is removed. Write `rules: { baseline: "error" }` in its place; the baseline rule stays off until `rules` turns it on, and a `baseline` key left in a config stops every command and build as an unknown key. `ResolvedConfig` lists the rules that are off in `off`, in place of `baseline`.

- The `typescript` peer of `@better-css-modules/core` narrows from `>=7.1.2` to `^7.1.2`. The content mapper and `typescript/sync`, which `check` reads the usage of the classes through, came in TypeScript 7.1, and a major release of TypeScript may change them. TypeScript 8 joins the range in a minor release once better-css-modules is tested with it.

- `@better-css-modules/webpack`, `@better-css-modules/rspack`, `@better-css-modules/rollup` and `@better-css-modules/esbuild` are no longer released: modules are put in the `layer` by the Vite plugin, which tsdown takes as well, and by `withBetterCssModules` for Next.js (Turbopack). With another bundler the types and `check` work as before, and no module is put in a layer. The Vite plugin no longer goes through unplugin and returns one Vite `Plugin`.

## 0.7.0

### Minor Changes

- TypeScript 7.1 gets the type of every `.module.css` from core, which is now a content mapper: list `{ "package": "@better-css-modules/core" }` under `contentMappers` in `tsconfig.json` and type-check with `tsc --runExternalCode`. The `.d.ts` files are no longer generated: the `generate` command and its `--watch`, the `outDir` key, `generate()` in core and the generation in the bundler plugins and `withBetterCssModules` are removed, and `rootDirs` and the `__generated__` directory are no longer needed. An `outDir` left in a config stops every command as an unknown key. The plugins and `withBetterCssModules` now only put modules in the `layer` the config names. next build does not pass `--runExternalCode` to tsc, so turn its type-check off with `typescript.ignoreBuildErrors` and run tsc yourself.

- `check` reads the usage of the classes through the TypeScript checker, from the program of the tsconfig the new `tsconfig` key names (`tsconfig.json` next to the config by default) and the projects it references. It follows re-exports through any number of modules, `export { styles }` and `export default styles` of an import, namespace imports of a barrel and dynamic imports bound to a name, and an index such as `styles[variant]` counts the classes the type of `variant` allows; each of these used to be `usage/unanalyzable`. Only the files of the program are read, so a source the tsconfig does not include is no longer seen. `typescript` 7.1 or later is a peer dependency of core, and `check` stops with exit code 2 when the tsconfig is missing, cannot be read or does not list the content mapper.

## 0.6.0

### Minor Changes

- The `baseline` option of the config makes `check` report, as `baseline`, every feature of the stylesheets that is not yet Baseline newly available, by the data of web-features, which the project installs: core takes it as an optional peer dependency, and `check` exits with 2 when the option is on without it. Every property, keyword of a value, function, unit, pseudo-class and pseudo-element, nesting `&` and at-rule, with what its prelude reads, is judged by its own status in web-features rather than by the feature it belongs to. `cursor` passes, and `baseline` can only be disabled on the next line. With the option off, as by default, `check` reports what it did before.

### Patch Changes

- The packages depend on the current releases of what they run with: core on oxc-parser 0.162.0, postcss 8.5.34, source-map-js 1.3.0, jiti 2.7.0 and @csstools/css-syntax-patches-for-csstree 1.1.17, the CLI on cac 7.1.1, and the bundler plugins on unplugin 3.7.0. What `check`, `generate` and the plugins report is the same as before.

- `check` no longer stops with exit code 2 at a `tsconfig.json` whose `extends` cannot be loaded, such as a shared config package that is not installed. core moves to oxc-resolver 11.25.0, which skips that `extends` as TypeScript does and resolves imports through the rest of the tsconfig, its own `paths` included; only imports through `paths` that the missing config alone declares stay unresolved. A `tsconfig.json` that is not JSON still stops `check` with the reason.

- `generate --watch` watches the stylesheets with chokidar 6. On macOS and Windows it watches each directory recursively through `fs.watch`, so a large project no longer runs into `EBADF` on macOS, and a burst of changes is checked against the files on disk before a `.d.ts` is written. The files it watches and the `.d.ts` files it writes are the same as before.

## 0.5.0

### Minor Changes

- The `tokens` command and `exportTokens` read `light-dark()` as a mode written inside a value, where they kept such a value as untyped CSS text. A place whose values hold it, `:root` or a mode, gives every `light-dark()` as its first color, and a modifier right after the place, named after it with ` color-scheme: dark` (`:root color-scheme: dark`, `@media (prefers-contrast: more) :root color-scheme: dark`), gives those values with their second color. Each color is typed like any value: `light-dark(var(--gray-900), var(--gray-50))` makes an alias on each side, and an alias of such a token, or a shadow with it as its color, takes the type of the first color. `color-scheme` declarations are not read. A value with a `light-dark()` that does not have two colors keeps its text as before, and global CSS without `light-dark()` exports as before.

## 0.4.1

### Patch Changes

- The dependencies of core no longer carry known vulnerabilities into a project. postcss goes to 8.5.31 and source-map-js to 1.2.2, past the advisories on the stylesheets and source maps they read (GHSA-qx2v-qp2m-jg93, GHSA-6g55-p6wh-862q, GHSA-r28c-9q8g-f849, GHSA-fxqj-rqcc-2cmp, and a denial of service in indexed source maps). fast-glob is replaced by tinyglobby, because the braces it reaches through micromatch has a denial of service with no fixed version (GHSA-vfj7-8cjw-p6xm). The files `check`, `generate` and the plugins take in are the same as before: an `exclude` pattern still reaches into dot directories that an `include` pattern names.

## 0.4.0

### Minor Changes

- The new `tokens` command, and `exportTokens` in core, write the tokens of the global CSS as a DTCG resolver document (Resolver Module 2025.10). The tokens at `:root`, internal names included, make one set, named without their `--`; a value that is one `var()` of a token is an alias of it. Each mode is a modifier, `off` unless the input turns it `on`, named by its conditions as written (`@media (prefers-contrast: more) .dark`) and placed in cascade order. A value takes the DTCG type of its category, and one with an internal name the type its value is written in; a value DTCG has no form for, such as `0.025em` or `calc()`, keeps its CSS text and has no type. A token whose name DTCG cannot hold stops the command with exit code 2.

## 0.3.0

### Minor Changes

- `tokens/unknown` now checks what a style query of `@container` reads. A module that follows a mode the global CSS sets, such as `@container style(--writing: vertical)` under `.writing-v { --writing: vertical; }`, had a misspelt name or value pass silently. A token name the global CSS does not declare is reported as in a `var()`; a name without a category that neither the global CSS nor the stylesheet declares is reported when it is within two edits of one that is (any other may be set in a `style` attribute); and in `style(--name: value)`, a keyword the global CSS never gives the name is reported when the global CSS gives it only keywords. A style query may read an internal name. In a gradient, a lone `var()` first that is not a color token is no longer taken for a color stop when two more arguments follow: it may be the direction, as in `linear-gradient(var(--direction), …)`.

- Add the token categories `font-family`, `letter-spacing` and `easing`. A `--font-family-*`, `--letter-spacing-*` or `--easing-*` token the global CSS declares is no longer internal, so a module can use it, and its category is restricted: `font-family` and the families of `font` take only tokens, so a family name or a generic family such as `sans-serif` is a raw value; `letter-spacing` takes its tokens, `normal` and zero, and reports lengths and percentages; `transition-timing-function`, `animation-timing-function` and the easings of `transition` and `animation` take their tokens and `linear`, and report `cubic-bezier()`, `linear()`, `steps()` and the keywords that name a curve (`ease`, `ease-out`, `step-end`…). A `var()` after the line height of `font` is held to the family tokens. A project that declares no such token is checked as before. The README maps Tailwind's `--font-*`, `--text-*`, `--leading-*`, `--tracking-*` and `--ease-*` to their categories.

- `pure/global` no longer reports a `:global` inside an `@scope` nested in a rule and rooted at a local class, such as `.code { @scope (&) to (:global(.footnotes)) { :global(.line) {} } }`: what the `@scope` matches lies inside its root, so naming the classes of markup the component does not write, such as the lines of a syntax highlighter or the footnotes of a Markdown renderer, reaches no further. A `:global` that could reach outside the root is still reported: before `&` or `:scope` or in their compound, after `& +` or `& ~`, in the argument of another pseudo-class, in the root selector of the prelude, and in an `@scope` whose root bundlers do not count. `pure/scope` now also reports the root of an `@scope` nested in a rule that repeats the rule, such as `.prose { @scope (.prose) { p {} } }`: a root there is relative to the rule, so it is a `.prose` inside `.prose`; write `@scope (&)`.

## 0.2.1

### Patch Changes

- `check` no longer stops with a TypeError, exit code 2 and no output at a selector whose last compound is only a bare `:global` or `:local` or that ends with a combinator, such as `.a { :global { .b {} } }` or `.a > {}`; an empty selector and a selector that ends with a combinator are now reported as `syntax`, which the bundlers refuse too. A `tsconfig.json` the imports cannot be resolved through, such as one whose `extends` does not resolve, stops `check` with exit code 2 and the reason instead of reporting every module as `usage/unused-module`. `invalid-composes` also reports `composes` in a nested rule and in a rule inside `@media`, `@layer`, `@scope` or another at-rule, which lightningcss rejects. A selector without a local class that holds a `:global` is reported as `pure/global` alone, no longer as `pure/selector` at the same place too. The project's own global CSS may use its internal names in restricted properties, as the README said. A module reached through a symlink as well as directly is checked once, and a negated `include` pattern no longer makes `generate --watch` watch the whole project root.

- An `@scope` without a root selector, such as `.prose { @scope { p {} } }` or `.prose { @scope to (.aside) { p {} } }`, is no longer taken for rooted at the rule it is nested in: browsers root it at the parent of the stylesheet's `<style>` or `<link>`, so it styles nothing inside `.prose`. Its selectors are now held to a local class, as in an `@scope` rooted elsewhere, and the message asks for `@scope (&)`, as the hints of `pure/subject` and `pure/global` now do. The new rule `pure/scope` reports `:scope` in an `@scope` nested in a rule, which lightningcss (Turbopack) rewrites to `& :scope` so that it matches nothing; write `&` in its place.

- The layer wrapper puts the modules in the layer also when the config is reached through a symlink, with `--config` or a plugin's `config` option: the project root is compared by its real path, as the bundlers hand over real paths.

## 0.2.0

### Minor Changes

- Breaking: every package is ESM only and requires Node.js 24 or later. A CommonJS config can still `require()` them; a bundler plugin is then the `default` of what `require()` returns (`require("@better-css-modules/webpack").default`).

- Breaking: the config lives only in `better-css-modules.config.*`. The bundler plugins and `withBetterCssModules` no longer take config values; their one option is `config`, the path of the config file relative to the working directory, and the CLI takes the same path as `--config <path>`. The directory of the config file is the project root: `include`, `exclude`, `outDir` and `globalCss` are relative to it. The config is checked, and an unknown key (including `watch`, which is removed), a value of the wrong type, an empty, absolute or `..` pattern, or an `outDir` outside the project root is an error, which the CLI reports in one line. An `exclude` pattern now also leaves out everything beneath it and a `!pattern` in `include` excludes, the same way in generate, check, the watcher and the plugins; only the `outDir` at the project root is left out, not every directory of that name. `silent` now hides only the progress lines: diagnostics, the count of problems and errors are always printed.

- Generate the types from postcss and css-tree instead of regular expressions. The keys are what lightningcss (Turbopack) and postcss-modules (Vite) export: classes, ids, keyframes names and view-transition classes, with `:global`, nesting, `composes`, `@value` and escaped names read the way CSS Modules reads them. Each `.d.ts` mirrors the path of its stylesheet from the project root, and a stylesheet outside the root is refused instead of written outside `outDir`. `node_modules` is never included. `generate` removes the `.d.ts` files it wrote for stylesheets that are gone or no longer included, and leaves any other file in `outDir` alone.

- Write a declaration map next to each generated `.d.ts`. It ties each key to the selector where the key first appears, so go-to-definition on `styles.container`, or on `container` imported by name, opens the `.module.css` at `.container` instead of the generated file.

- Add the `namedExports` option for webpack's css-loader 7 and Rspack's built-in CSS, which export each class by name and have no default export, so that a default import type-checked but was `undefined` at runtime. With `namedExports: true` the `.d.ts` declares each class as a named export and exports `__esModule`, so TypeScript accepts `import * as styles` and `import { container }` and rejects a default import. A class named `default` or `__esModule` is left out, since the two bundlers treat it differently.

- Rebuild `check` on the oxc parser and add up the usage of every CSS module across the whole project. It reports `usage/unused-class`, `usage/unused-module` and `usage/unanalyzable` (for `styles[expr]`, rest destructuring, a dynamic `import()`, the module object passed on, `export *` and re-exports of re-exports), `syntax`, and `invalid-composes` for `composes` outside a rule of a single class, each with `file:line:col`, or as GitHub Actions annotations with `--format github`. It understands default, namespace and named imports, `export { default as x } from` re-exports, tsconfig `paths`, `composes` and template-literal keys, and skips dot directories and the build output at the project root. The CLI exits with 0 when nothing is found, 1 when something is, and 2 when it cannot run: an unknown command or option, a mistake in the config, an `include` that matches no file, or global CSS it cannot read. A run without problems says how many modules it checked and which token categories it restricts. `generate` no longer lists every file it wrote or ends with a `done` line: it prints how many it wrote, the `.d.ts` files it removed and its diagnostics, which go to stderr, and exits with 1 when a stylesheet does not parse, and `--version` prints the package's version.

- Hold every CSS module to the pure rules in `check`: `pure/selector` (a selector without a local class, as in lightningcss's pure mode), `pure/subject` (the element a selector styles is not a local class; inside an `@scope` rooted at a local class any element may be), `pure/global`, `pure/id`, `pure/important`, `pure/at-rule` (`@font-face`, `@property`, `@import` and the other at-rules that act on the whole document) and `pure/value` (`@value`, which lightningcss ignores). The stylesheets `globalCss` lists style the page and are not held to these rules.

- Hold CSS modules to the design tokens of the global CSS. The new `globalCss` option lists the global stylesheets in cascade order, as paths relative to the config or package specifiers resolved with the `style` condition, and `@import` is followed. A token is a custom property declared in a `:root` (or `:root, :host`) rule, also inside `@layer`, or registered with `@property`; its prefix names its category (`color`, `spacing`, `radius`, `shadow`, `font-size`, `font-weight`, `line-height`, `z-index`, `duration`, `breakpoint`), and a category is restricted once the global CSS declares a token of it. In its properties, raw values and custom properties that are not its tokens are reported as `tokens/<category>`, a token name the global CSS does not declare as `tokens/unknown` with the closest declared name, a module's use of a name without a category prefix, which is internal to the global CSS, as `tokens/internal`, and a token or internal name a module declares, or a new name in a mode of the global CSS, as `tokens/declaration`. `tokens/breakpoint` holds the widths in `@media` conditions to the `--breakpoint-*` values. The project's own global CSS is checked too. Global CSS may hold other tools' syntax: an at-rule CSS does not have, such as Tailwind's `@theme`, `@utility` or `@source`, is skipped with its contents, so tokens are read only from plain CSS.

- Add disable comments. `/* better-css-modules-disable-next-line <rules> -- <reason> */` silences the named rules for the rule, at-rule or declaration on the next line, and `/* better-css-modules-disable <rules> -- <reason> */` before the first rule silences them in the whole file. Every rule can be disabled except `syntax`, `invalid-composes`, `layer/composes` and `invalid-disable`; `usage/unused-module` and `usage/unanalyzable` take only the file-wide form, written in the stylesheet, and a module whose `usage/unanalyzable` is disabled counts every class as used. A comment without a reason or a rule, naming an unknown rule or one that cannot be disabled, placed where it cannot apply, or silencing nothing is reported as `invalid-disable`, and so is any other comment starting with `better-css-modules-`.

- Add the `layer` option. The bundler plugins and the Turbopack integration put every included CSS module in that layer before the bundler's CSS Modules transform runs, behind an `@layer` statement of every layer the global CSS declares, so the order holds whichever stylesheet the browser reads first. The layer must be one the global CSS declares; otherwise the plugins stop and `check` exits with 2. `check` reports a module's own `@layer` as `layer/nested` and `composes`, which does not work inside a layer, as `layer/composes`, and the plugins stop at `composes`. With webpack, Rspack and esbuild, a module's source map points into the wrapped text.

- Breaking: the main entry of `@better-css-modules/core` is now `defineConfig`, `loadConfig`, `ConfigError`, `generate`, `check`, `formatDiagnostic` and `formatGitHubAnnotation`, with the types `Config`, `ResolvedConfig`, `GenerateResult`, `CheckResult`, `Diagnostic` and `RuleId`. `defineConfig` returns the config as written, without the defaults filled in. `loadConfig` takes `{ cwd, config }` and returns the resolved config with its `root` and `file`; `generate(config)` returns the written and removed `.d.ts` files and the syntax diagnostics; `check(config)` returns the sorted diagnostics, the number of modules and the restricted token categories. `extractClassNames`, `parseFile`, `generateDts`, `writeDts`, `generateAll`, `scanUnusedClasses`, `startWatcher` and the type `UnusedClassWarning` are no longer exported, and the `./loader` entry is gone. `@better-css-modules/core/internal` holds what the CLI and the plugins share, outside semver.

## 0.1.3

### Patch Changes

- Switch release automation from changesets/action to [pnpm-release-action](https://github.com/k35o/pnpm-release-action) (pnpm built-in release management). No runtime changes.

## 0.1.2

### Patch Changes

- [#2](https://github.com/k35o/better-css-modules/pull/2) [`1187e4f`](https://github.com/k35o/better-css-modules/commit/1187e4f5c3d47a4f5bf89c1cbfaed509ae5f868f) Thanks [@k35o](https://github.com/k35o)! - Fix chokidar v5 glob pattern incompatibility in watcher and add `silent` config option

  - Fix: watcher now correctly detects file changes by watching base directories with picomatch filtering (chokidar v4+ dropped glob support)
  - Fix: handle CSS module file deletion by removing corresponding `.d.ts` files
  - Feat: add `silent` option to suppress console output

## 0.1.1

### Patch Changes

- Initial release
