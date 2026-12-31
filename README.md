# better-css-modules

Types and design rules for CSS Modules. better-css-modules gives TypeScript the exact type of every `.module.css`, and its `check` command holds the stylesheets to a few rules: every class is used, every module styles only its own classes, and every value comes from your design tokens. One config file drives TypeScript, the CLI and the bundler plugins.

- The type of every `.module.css` straight from the stylesheet, through a TypeScript content mapper: no generated files, and go-to-definition opens the selector
- Unused classes and modules, found through the TypeScript checker across the whole program, reported with `file:line:col` or as GitHub Actions annotations
- Pure modules: no `:global`, ids, `!important` or document-wide at-rules
- Design tokens read from your global CSS: raw values, misspelt tokens, tokens of the wrong kind and media queries off the breakpoints are reported
- The tokens and their modes written out as a DTCG resolver document
- Cascade layers: name one, and the bundler plugins put every module in it
- Baseline: turn it on, and every feature not yet Baseline newly available is reported, by the data of web-features
- Vite and Next.js (Turbopack)

## Quick Start

```bash
pnpm add -D better-css-modules typescript
```

better-css-modules needs TypeScript 7.1 or a later 7.x: it gives TypeScript the type of each stylesheet as a [content mapper](#types), and `check` reads how the sources use the classes through TypeScript's API.

Put the config in `better-css-modules.config.ts`, next to `package.json`:

```ts
import { defineConfig } from "better-css-modules";

export default defineConfig({
  globalCss: ["./src/app/globals.css"],
});
```

Every key is optional; see [Configuration](#configuration). The CSS Modules files are looked for in `src/**/*.module.css`; with the app directory at the root, set `include: ["app/**/*.module.css"]`.

### TypeScript

In `tsconfig.json`, list better-css-modules as the content mapper of `.module.css`:

```json
{
  "compilerOptions": {},
  "contentMappers": [{ "package": "better-css-modules" }]
}
```

`import styles from "./page.module.css"` then has the classes of the stylesheet as its keys, and `styles.nope` is an error. A content mapper runs code from a package, so TypeScript asks for `--runExternalCode` to use one:

```bash
tsc --noEmit --runExternalCode
```

Without the flag, tsc stops with `TS18068: Content mappers require the '--runExternalCode' command line flag to be enabled`. TypeScript 7's language server in VS Code runs the content mapper in a trusted workspace. Without the `contentMappers` entry, the import falls back to the `*.module.css` declaration Next.js or Vite ships, under which every key is a string, and `check` stops: it reads usage through the same program.

`check` reads the program of `tsconfig.json` next to the config, and the projects it references. Name another one with the `tsconfig` key.

Other tools that open the tsconfig ask for the same permission in their own way:

- **Type-aware lint in Vite+** (`vp check`, `vp lint`) runs oxc's tsrs, which reports a tsconfig with `contentMappers` as invalid unless `TSRS_LINT_RUN_EXTERNAL_CODE` is `1`. Set it before the command, in the scripts of `package.json`:

  ```json
  "check": "TSRS_LINT_RUN_EXTERNAL_CODE=1 vp check",
  "lint": "TSRS_LINT_RUN_EXTERNAL_CODE=1 vp lint"
  ```

  When `staged` runs one of them before a commit, set it in `.vite-hooks/pre-commit`, because a command under `staged` cannot start with a variable:

  ```sh
  TSRS_LINT_RUN_EXTERNAL_CODE=1 vp staged
  ```

- **Declarations from tsdown** (`vp pack`, or tsdown itself) stop at `` Content mappers require `tsgo.runExternalCode: true` `` when TypeScript Go emits them. Pass it with the `dts` options, under `pack` in `vite.config.ts`:

  ```ts
  dts: { tsgo: { runExternalCode: true } },
  ```

The entry needs no `extensions` because better-css-modules declares `.module.css` as its own. tsdown reads the extensions from the tsconfig alone, and so does tsrs before 7.1.0-rc (Vite+ 1.9 and earlier). With either, list them in the entry:

```json
"contentMappers": [{ "package": "better-css-modules", "extensions": [".module.css"] }]
```

### Next.js (Turbopack)

`next build` type-checks with tsc and does not pass `--runExternalCode`, so with a content mapper in `tsconfig.json` it stops at `TS18068`. Turn its type-check off and run tsc yourself, for example as `"typecheck": "next typegen && tsc --noEmit --runExternalCode"`:

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: { ignoreBuildErrors: true },
};

export default nextConfig;
```

To put every module in a [layer](#cascade-layers), install `@better-css-modules/turbopack`, an [experimental](#versioning) integration, and wrap the config in `withBetterCssModules`:

```ts
import { withBetterCssModules } from "@better-css-modules/turbopack";

export default withBetterCssModules(nextConfig);
```

`withBetterCssModules` returns an async config function, so it goes around every other wrapper: a wrapper that takes only a config object cannot take a function. Wrap what the others return:

```ts
import createMDX from "@next/mdx";

const withMDX = createMDX();

export default withBetterCssModules(withMDX(nextConfig));
```

Keep it outermost. Put inside another wrapper, the function it returns is spread into a plain config object and lost: no module is put in the layer, and nothing says so.

It reads the config when Next.js loads its own in the development server or production build phase, as `next dev` and `next build` do. A config it cannot load stops Next.js.

### Vite

To put every module in a [layer](#cascade-layers), add the Vite plugin:

```bash
pnpm add -D @better-css-modules/vite
```

```ts
// vite.config.ts
import { defineConfig } from "vite";
import betterCssModules from "@better-css-modules/vite";

export default defineConfig({
  plugins: [betterCssModules()],
});
```

The plugin puts every module in the layer the config names, and leaves the modules alone without one. Its one option is the config file to use, relative to the working directory: `betterCssModules({ config: "apps/web/better-css-modules.config.ts" })`. Without it the plugin reads the `better-css-modules.config.*` in the working directory, and stops the build when there is none. The directory of the config file is the project root, and `include` stays inside it, so put the config in a directory that holds the stylesheets. Everything else goes in the config file, which the CLI reads too.

### Run the checks

```bash
better-css-modules check                   # report problems
better-css-modules check --format github   # as GitHub Actions annotations
better-css-modules tokens                  # print the tokens as DTCG
```

`check` looks at every file the config includes and every source file of the TypeScript program, not only the ones a bundler happens to load:

```
src/Card.tsx:6:22 error usage/unanalyzable: a class is accessed dynamically here, so usage of src/badge.module.css cannot be determined
src/card.module.css:2:10 error tokens/color: #fff is a raw value for color; use a --color-* token
src/card.module.css:4:1 error usage/unused-class: .ghost is never used
src/card.module.css:5:10 error tokens/unknown: --color-fg-bsae is not defined in the global CSS; did you mean --color-fg-base?
src/orphan.module.css:1:1 error usage/unused-module: src/orphan.module.css is never imported
[better-css-modules] 5 problem(s)
```

Every command takes `--config <path>` to use another config file, relative to the working directory. They exit with:

| Code | `check`                                                                                                                                                                                                                                                                                                    | `tokens`                                                                                                                     |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 0    | No problems                                                                                                                                                                                                                                                                                                | The document is printed                                                                                                      |
| 1    | Problems were found                                                                                                                                                                                                                                                                                        |                                                                                                                              |
| 2    | It could not run: an unknown command or option, an unknown `--format`, a config mistake, `include` matches no file, the global CSS cannot be read or does not declare the `layer`, `baseline` is on and web-features is not installed, or the tsconfig is missing, cannot be read or has no content mapper | It could not run: an unknown command or option, a config mistake, the global CSS cannot be read, or a token has no DTCG name |

`check` prints its results and `tokens` its document to stdout. When the arguments or the config stop a command, it prints one line saying why to stderr, as an annotation with `--format github`.

## Workflow

- **Type-check with the content mapper.** `"typecheck": "tsc --noEmit --runExternalCode"`. With Next.js, `next typegen` writes its route types first: `"typecheck": "next typegen && tsc --noEmit --runExternalCode"`.
- **Check in CI.** Run `better-css-modules check --format github`, which annotates the pull request from any directory of the repository.
- **Check once before a commit.** The CLI takes no file arguments, because a change to one file can leave a class in another unused. Run one check of the whole project when a stylesheet or a source changes. With lint-staged, or `staged` in Vite+, a function drops the list of files:

  ```ts
  "*.{css,ts,tsx,js,jsx}": () => "better-css-modules check",
  ```

- **Run where the config lives.** The CLI, the plugins and `withBetterCssModules` read the `better-css-modules.config.*` in the working directory unless told another file. The directory of the config file is the project root: `include`, `exclude`, `tsconfig` and the paths in `globalCss` start there.
- **One config per app in a monorepo.** Give each app its own config and run `check` in each. A config holds one set of tokens and one layer, so a single config listing the global CSS of every app would let one app use another's tokens. The bundlers run in the app's directory and look for the config there.

## Configuration

The config is the default export of `better-css-modules.config.ts` (or `.mts`, `.cts`, `.js`, `.mjs`, `.cjs`). Without a config file, the CLI runs with the defaults and the Vite plugin stops the build.

```ts
import { defineConfig } from "better-css-modules";

export default defineConfig({
  include: ["src/**/*.module.css"],
  exclude: [],
  silent: false,
  globalCss: [],
  layer: undefined,
  tsconfig: "tsconfig.json",
  rules: {},
});
```

| Option      | Type       | Default                   | Description                                                                                                                                                                          |
| ----------- | ---------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `include`   | `string[]` | `["src/**/*.module.css"]` | Globs of the CSS Modules files                                                                                                                                                       |
| `exclude`   | `string[]` | `[]`                      | Globs of files and directories to leave out                                                                                                                                          |
| `silent`    | `boolean`  | `false`                   | Leave out the line `check` prints when it finds no problem. Diagnostics, the count of problems and errors are always printed                                                         |
| `globalCss` | `string[]` | `[]`                      | Global stylesheets that declare the design tokens and the layers, in cascade order: `./` or `../` paths relative to the config, or package specifiers; see [Global CSS](#global-css) |
| `layer`     | `string`   | unset                     | Cascade layer the plugins put every module in; see [Cascade layers](#cascade-layers)                                                                                                 |
| `tsconfig`  | `string`   | `"tsconfig.json"`         | The tsconfig whose program `check` reads for the usage of the classes, relative to the config; the projects it references are read too                                               |
| `rules`     | `object`   | `{}`                      | Turn rules off, or `baseline` on, by rule ID; see [Turning rules off](#turning-rules-off)                                                                                            |

`include` and `exclude`:

- A pattern is relative to the project root, the directory of the config file. A pattern that is empty, absolute or holds `..` is a mistake in the config.
- An `exclude` pattern also leaves out everything beneath it: `src/legacy` excludes `src/legacy/**`.
- A pattern in `include` that starts with `!` is an exclusion.
- `node_modules` is always left out.
- Parentheses, brackets and braces are glob syntax. A Next.js route group is escaped, `"app/\\(marketing\\)/**/*.module.css"`, or reached through `app/**/*.module.css`.

A config that cannot be loaded, has no default export, holds an unknown key, gives a key a value of the wrong type, or names in `rules` a rule it cannot set stops every command with exit code 2. A key set to `undefined` counts as unset.

## Rules

Every problem is an error. The rules of a check are named after it (`usage/`, `pure/`, `tokens/`, `layer/`, and `baseline`, a check of one rule); a stylesheet that is itself broken gets a plain name.

| Rule                                                     | Reported at                                                                              | Disable                                                                           |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [`usage/unused-class`](#unused-class-detection)          | The first selector with the class                                                        | Next line or file-wide                                                            |
| [`usage/unused-module`](#unused-class-detection)         | Line 1 of the stylesheet                                                                 | File-wide                                                                         |
| [`usage/unanalyzable`](#unused-class-detection)          | The source file, where usage is lost                                                     | File-wide, in the stylesheet                                                      |
| [`pure/selector`](#pure-css-modules)                     | The selector                                                                             | Next line or file-wide                                                            |
| [`pure/subject`](#pure-css-modules)                      | The subject of the selector                                                              | Next line or file-wide                                                            |
| [`pure/global`](#pure-css-modules)                       | The `:global`                                                                            | Next line or file-wide                                                            |
| [`pure/id`](#pure-css-modules)                           | The id                                                                                   | Next line or file-wide                                                            |
| [`pure/important`](#pure-css-modules)                    | `!important`                                                                             | Next line or file-wide                                                            |
| [`pure/at-rule`](#pure-css-modules)                      | The at-rule                                                                              | Next line or file-wide                                                            |
| [`pure/value`](#pure-css-modules)                        | The `@value`                                                                             | Next line or file-wide                                                            |
| [`pure/scope`](#markup-without-classes-scope)            | The selector                                                                             | Next line or file-wide                                                            |
| [`tokens/<category>`](#what-passes-and-what-is-reported) | The value                                                                                | Next line or file-wide                                                            |
| [`tokens/unknown`](#what-passes-and-what-is-reported)    | The `var()`, or the name or value a style query reads                                    | Next line or file-wide                                                            |
| [`tokens/internal`](#tokens-and-modes)                   | The `var()`                                                                              | Next line or file-wide                                                            |
| [`tokens/declaration`](#tokens-and-modes)                | The custom property                                                                      | Next line or file-wide                                                            |
| [`tokens/breakpoint`](#breakpoints)                      | The width in `@media`, or the token                                                      | Next line or file-wide                                                            |
| [`layer/nested`](#cascade-layers)                        | The module's own `@layer`                                                                | Next line or file-wide                                                            |
| [`layer/composes`](#cascade-layers)                      | The `composes`                                                                           | Never: the plugins stop the build at `composes` in a layer                        |
| [`baseline`](#baseline)                                  | The property, value, function, unit, selector or at-rule                                 | Next line, so that each use keeps its own reason                                  |
| `syntax`                                                 | Where postcss or css-tree stopped, or a selector that is empty or ends with a combinator | Never: the bundlers cannot read the stylesheet either                             |
| `invalid-composes`                                       | The `composes`                                                                           | Never: lightningcss rejects `composes` outside a top-level rule of a single class |
| `invalid-disable`                                        | The comment                                                                              | Never: fix or remove the disable comment                                          |

`invalid-composes` reports `composes` outside a top-level rule whose selector is a single local class: in a rule of any other selector, which both bundlers reject, and in a nested rule or a rule inside `@media`, `@layer`, `@scope` or another at-rule, which lightningcss rejects (postcss-modules builds `composes` inside an at-rule). With a `layer`, `layer/composes` reports every `composes` instead.

### Turning rules off

Every rule is on but `baseline`. `rules` in the config turns a rule off with `"off"`, or on with `"error"`:

```ts
import { defineConfig } from "better-css-modules";

export default defineConfig({
  rules: {
    "usage/unanalyzable": "off",
    "tokens/font-family": "off",
    baseline: "error",
  },
});
```

- A rule that is off reports nothing, as if every file disabled it file-wide. With `usage/unanalyzable` off, a module whose usage cannot be traced counts every class as used.
- A rule is named by its ID, as in a disable comment; each `tokens/<category>` is a rule of its own. A prefix such as `tokens/*`, an unknown rule, a value other than `"off"` and `"error"`, and the rules no comment can disable (`layer/composes`, `syntax`, `invalid-composes` and `invalid-disable`) are mistakes in the config.

### Disable comments

```css
/* better-css-modules-disable pure/global -- the date picker renders its own markup */
.calendar :global(.rdp-day) {
  border-radius: var(--radius-md);
}

.calendar :global(.rdp-today) {
  color: var(--color-brand);
}
```

```css
.logo {
  /* better-css-modules-disable-next-line tokens/color -- the brand mark is always white */
  color: #fff;
}
```

- `better-css-modules-disable-next-line` silences the rules it names for the rule, at-rule or declaration that starts on the next line. Above a rule, it does not reach the declarations inside.
- `better-css-modules-disable` silences them in the whole file. It goes before the first rule, at-rule or declaration; only comments may come before it.
- Name the rules separated by commas or spaces, then give the reason after `--`. Both are required.
- `usage/unused-module` and `usage/unanalyzable` take only the file-wide form, written in the stylesheet. A module whose `usage/unanalyzable` is disabled counts every class as used.
- `baseline` takes only the next-line form.
- The comments work the same in the project's own global CSS.

A comment that cannot be followed silences nothing and is reported as `invalid-disable`. So is a comment that silences nothing: one left behind after a fix, one with a blank line before its target, one naming a rule that does not report there or that `rules` turns off. They are checked once everything else is. In `src/bad.module.css`:

```css
.bad {
  /* better-css-modules-disable-next-line tokens/color */
  color: #fff;
  /* better-css-modules-disable-next-line pure/selecter -- typo */
  padding: 0;
  /* better-css-modules-disable-next-line layer/composes -- no */
  margin: 0;
  /* better-css-modules-disable-next-line tokens/color -- nothing to silence */
  margin: 0;
  /* better-css-modules-disable-next-line usage/unused-module -- wrong form */
  margin: 0;
}
/* better-css-modules-disable pure/id -- too late */
/* better-css-modules-ignore pure/id -- unknown */
```

```
src/bad.module.css:2:3 error invalid-disable: a disable comment needs a reason: add " -- <why>" after the rule names
src/bad.module.css:3:10 error tokens/color: #fff is a raw value for color; use a --color-* token
src/bad.module.css:4:3 error invalid-disable: unknown rule "pure/selecter"
src/bad.module.css:6:3 error invalid-disable: layer/composes cannot be disabled: the plugins stop the build at composes in a layer
src/bad.module.css:8:3 error invalid-disable: tokens/color is disabled, but nothing on the next line reports it
src/bad.module.css:10:3 error invalid-disable: usage/unused-module can only be disabled file-wide: write better-css-modules-disable at the top of the file
src/bad.module.css:13:1 error invalid-disable: a file-wide disable comment must come before the first rule, at-rule or declaration
src/bad.module.css:14:1 error invalid-disable: unknown directive "better-css-modules-ignore"; write better-css-modules-disable-next-line or better-css-modules-disable
[better-css-modules] 8 problem(s)
```

## Types

Core is a TypeScript content mapper: when a `.module.css` enters the program, TypeScript asks it what the stylesheet reads as. For `src/components/button.module.css` with the classes `.container` and `.primary-btn`, TypeScript sees:

```ts
declare const styles: {
  readonly container: string;
  readonly "primary-btn": string;
};
export default styles;
```

Each key maps back to the selector where the stylesheet first declares it, so go-to-definition on `styles.container` opens the stylesheet at `.container`.

Renaming a key in TypeScript renames it everywhere its stylesheet writes it: in every selector, in `@keyframes` and `animation`, and in `composes`. Two places keep the old name: a `composes … from` in another stylesheet, and a name the stylesheet escapes (`.sm\:hidden`).

Every `.module.css` TypeScript reads gets its type, whatever `include` says: the content mapper reads no config. A stylesheet that does not parse reads as a module without keys; `check` and the bundlers say why. The content mapper never reports a diagnostic of its own: after one, tsc would report no type error anywhere in the program.

### What the type contains

The keys are what lightningcss (Turbopack) and postcss-modules (Vite) export for the file:

- Local class selectors, including those inside `:is()`, `:not()`, `:has()`, nested rules and `@scope` preludes. Escaped names are decoded (`.sm\:hidden` becomes `"sm:hidden"`).
- Local id selectors.
- `@keyframes` names and every animation name referenced by `animation` / `animation-name`; bundlers scope those too.
- View-transition classes named in `::view-transition-*(.name)`.

Not part of the type:

- Anything inside `:global(...)`, after a bare `:global`, or in a `:global { ... }` block.
- `composes` adds nothing: only the composing class is a key.
- `@value` names. lightningcss ignores `@value`; use custom properties instead.
- Container names and grid areas, which neither bundler exports, and `view-transition-name` values, which only lightningcss does.

Where the two bundlers disagree (`:global { ... }` blocks, `@value`, a quoted `animation-name`, `view-transition-name`), the type follows CSS Modules semantics, and `packages/better-css-modules/tests/bundler-parity.test.ts` pins the difference down.

## Unused class detection

`check` reads the TypeScript program of the `tsconfig` the config names (`tsconfig.json` next to it by default) and of the projects it references, and adds up how the sources use each CSS module through the checker:

- `usage/unused-class`: no source uses the class, whatever name it imports the module under.
- `usage/unused-module`: no source imports the module.
- `usage/unanalyzable`: a source uses the module in a way that hides which classes it uses: an index whose type is not a union of string literals (`styles[name]` with `name: string`), `...rest`, the module object passed on as a value, an `export *` of it, or a dynamic `import()` that is not bound to a name. Then `usage/unused-class` is not reported for that module, but the other rules are.

The checker follows imports, re-exports through any number of modules and aliases as tsc does: default, namespace and named imports, destructuring, `export { styles }` and `export default styles` of an import, namespace imports of a barrel, tsconfig `paths` and package `imports` all count. An index counts the classes its type allows: `styles[variant]` with `variant: "primary" | "secondary"` uses those two. ``styles[`size-${x}`]`` with `x: string` narrows the candidates to the names with that prefix and suffix instead of giving up. `composes` counts as well: a composed class is used whenever the composing class is, in this file or the file named by `from`.

What it does not see, so that a module used only from there is reported as unused:

- Files outside the program: those the tsconfig does not include, and JavaScript files without `allowJs`.
- Files in `node_modules`, and `.d.ts`, `.d.mts` and `.d.cts` files.

Only classes are checked. Ids, keyframes and view-transition classes are in the type but never reported as unused.

## Pure CSS Modules

A `.module.css` holds the styles of one component: they reach only its own classes, and the code that uses the component can override them. `check` holds every CSS module `include` names to that. The stylesheets `globalCss` lists style the page, so they are not held to these rules. The rules always apply; a [disable comment](#disable-comments) can silence one where a module has a reason.

```css
.list > * {
  margin-block-start: var(--spacing);
}
:global(.dark) .list {
  color: var(--color-fg-base) !important;
}
@font-face {
  font-family: "Inter";
}
```

```
src/list.module.css:1:9 error pure/subject: * is not a local class; give the element a class of its own, or style markup the component does not write inside @scope (&)
src/list.module.css:4:1 error pure/global: :global(.dark) reaches outside this module; a mode overrides tokens in the global CSS, and markup the component does not write is styled inside @scope (&)
src/list.module.css:5:31 error pure/important: !important defeats overrides from outside the component and the order of @layer
src/list.module.css:7:1 error pure/at-rule: @font-face is global and takes effect only while this module is loaded; move it to the global CSS
[better-css-modules] 4 problem(s)
```

| Rule             | Reported at   | What it reports                                                                                                                                                                                                                                                           |
| ---------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pure/selector`  | the selector  | A selector without a local class: `a`, `:root`, `[data-state]`. This is the pure mode of lightningcss, which refuses to build such a selector. Turbopack's own check is looser and builds some of them (`:root`, `html`)                                                  |
| `pure/subject`   | the subject   | A selector whose subject, the element it styles, is not a local class: `.list a`, `.list > *`, `.list :not(.item)`. Give the element a class of its own, and space children with `gap` on the parent                                                                      |
| `pure/global`    | the `:global` | `:global` in any form, and `@keyframes :global(name)`, except inside an `@scope (&)` (see [`@scope`](#markup-without-classes-scope)). Modes switch by overriding tokens, not by reaching outside the module                                                               |
| `pure/id`        | the id        | An id selector: its specificity defeats overrides from outside the component                                                                                                                                                                                              |
| `pure/important` | `!important`  | `!important`, which defeats overrides from outside the component and reverses the order of `@layer`                                                                                                                                                                       |
| `pure/at-rule`   | the at-rule   | `@font-face`, `@property`, `@import`, `@counter-style`, `@page`, `@font-palette-values`, `@font-feature-values`, `@namespace`, `@view-transition`, `@color-profile`. They act on the whole document, but only while the module is loaded; they belong in the global CSS   |
| `pure/value`     | the `@value`  | `@value`, which is not CSS: lightningcss (Turbopack) ignores it, and its names bypass the token checks. Use a custom property                                                                                                                                             |
| `pure/scope`     | the selector  | An `@scope` that does not match what it says: `:scope` in an `@scope` nested in a rule, which lightningcss (Turbopack) rewrites to `& :scope` so that it matches nothing, and a root that repeats the rule it is nested in. See [`@scope`](#markup-without-classes-scope) |

- A nested rule is pure through the rule it is nested in, and `&` is a local subject: `.card { &:hover {} }` and `.card { .dark & {} }` pass; `.card { p {} }` is `pure/subject`.
- A subject is local when it holds a local class (`button.primary:hover`), or is `:is()`, `:where()` or `:nth-child(… of …)` whose every selector has a local subject.
- A local id makes a selector pure, as it does for bundlers, and `pure/id` reports it. A selector or subject made global is reported only as `pure/global`, and a subject written as an id only as `pure/id`: `:global(.x) {}` is one problem, not two.
- `pure/selector` agrees with lightningcss in pure mode, with the selectors a `:global` makes impure reported as `pure/global`; `packages/better-css-modules/tests/bundler-parity.test.ts` pins this down.
- `@layer`, `@position-try` and the other at-rules are allowed.

### Markup without classes: `@scope`

Inside an `@scope` rooted at a local class, any element may be the subject. This is for a component that styles HTML it does not write, such as rendered Markdown. Nest the `@scope` in the rule of the root class and name that rule as its root with `&`:

```css
.prose {
  @scope (&) {
    h2 {
      font-size: var(--font-size-xl);
    }
    * + * {
      margin-block-start: calc(var(--spacing) * 4);
    }
    & > :first-child {
      margin-block-start: 0;
    }
  }
}
```

- The root is what the prelude names: `&` for the rule the `@scope` is nested in, or a local class of the markup inside it (`.prose { @scope (.body) to (.aside) { … } }`).
- A root nested in a rule is relative to it, so `.prose { @scope (.prose) { … } }` is rooted at a `.prose` inside `.prose` and styles nothing in a `.prose` of its own; `pure/scope` reports it.
- An `@scope` without a root selector, `.prose { @scope { … } }` or `.prose { @scope to (.aside) { … } }`, is rooted at the parent of the stylesheet's `<style>` or `<link>`, also when it is nested in a rule, so browsers style nothing inside `.prose` with it. Its selectors are held to a local class like any other.
- Bundlers do not count the root of a top-level `@scope (.prose) { p {} }`, so its `p` is reported as `pure/selector`.
- Write `&` for the root, not `:scope`. In an `@scope` nested in a rule, lightningcss rewrites `:scope > p` to `& :scope > p`, which matches nothing; `pure/scope` reports it.

Markup the component does not write may carry classes of its own, such as the lines of a syntax highlighter or the footnotes of a Markdown renderer. Inside an `@scope` nested in a rule and rooted at a local class, name them with `:global`:

```css
.code {
  @scope (&) to (:global(.footnotes)) {
    :global(.line) {
      display: block;
    }
    & > pre :global(.highlighted) {
      background-color: var(--color-bg-mute);
    }
  }
}
```

What the `@scope` matches lies inside its root, so these reach no further than the markup of the component. `pure/global` still reports a `:global` that could:

- before `&` or `:scope`, or in their compound, which is the root or an ancestor of it: `:global(.dark) & p`, `&:global(.dark) p`
- after `& +` or `& ~`, a sibling of the root
- in the argument of another pseudo-class, such as `p:is(:global(.dark) *)`, which may match the ancestors of the root
- in the root selector of the prelude, and in an `@scope` whose root bundlers do not count: a top-level one, or one without a root selector

lightningcss builds `@scope (&)`: Turbopack, tsdown, and Vite with `css.transformer: "lightningcss"`. postcss-modules-local-by-default 4.2, which postcss-modules (Vite's default) uses, fails on `&` in the prelude. In Vite, install `lightningcss` and switch to it; PostCSS then no longer runs:

```ts
import { defineConfig } from "vite";

export default defineConfig({
  css: { transformer: "lightningcss" },
});
```

To stay on postcss-modules, root the `@scope` at a local class of the markup inside the rule (`@scope (.body)`). postcss-modules-local-by-default splits the prelude at every `to`, inside class names too, so a class such as `.button` or `.toc` comes out broken there. `packages/better-css-modules/tests/bundler-parity.test.ts` pins what the bundlers emit for each form.

## Token enforcement

Design tokens live in plain CSS. List the global stylesheets that declare them, your design system's first and then your own, and `check` holds every CSS module to them.

```ts
import { defineConfig } from "better-css-modules";

export default defineConfig({
  globalCss: ["@k8ordo/ui/design-system.css", "./src/globals.css"],
});
```

`@k8ordo/ui/design-system.css`:

```css
:root {
  --gray-900: oklch(0.25 0.002 235);
  --gray-50: oklch(0.975 0.001 235);
  --color-fg-base: var(--gray-900);
  --spacing: 0.25rem;
  --radius-md: 0.5rem;
}

.dark {
  --color-fg-base: var(--gray-50);
}
```

`src/card.module.css`:

```css
.card {
  color: var(--color-fg-bsae);
  padding: 13px;
  width: var(--gray-900);
  border-radius: var(--radius-md); /* fine */
}
```

```
src/card.module.css:2:10 error tokens/unknown: --color-fg-bsae is not defined in the global CSS; did you mean --color-fg-base?
src/card.module.css:3:12 error tokens/spacing: 13px is a raw value for spacing; use var(--spacing), alone or multiplied in calc()
src/card.module.css:4:10 error tokens/internal: --gray-900 is internal to the global CSS; use a token with a category prefix
[better-css-modules] 3 problem(s)
```

When all is well, `check` says which categories it restricted:

```
[better-css-modules] no problems found (1 modules; tokens: color, spacing, radius)
```

### Global CSS

`globalCss` lists stylesheets in cascade order. An entry starting with `./` or `../` is a path relative to the config; anything else is a package specifier, resolved through the package's `exports` with the `style` condition. `@import` is followed where it stands, and each stylesheet is read once. Its URL is relative to the stylesheet; a bare one that names no file there is a package (`@import "tailwindcss"`).

Global CSS may hold another tool's syntax. An at-rule css-tree does not know, such as Tailwind's `@theme`, `@utility`, `@source`, `@tailwind`, `@plugin` or `@custom-variant`, is skipped with everything inside it: it declares no tokens and is not checked. In an `@import`, a function CSS does not have (`source(…)`) is skipped, and a media type CSS does not have (`important`) is no condition.

`check` stops with exit code 2, before reporting anything, at:

- an entry or `@import` that cannot be resolved, an `@import` of a URL, and stylesheets that import each other
- a stylesheet that does not parse
- a stylesheet that `include` also matches: a file is either a CSS module or global CSS

Packages resolve from the directory of the config, so each app of a monorepo gets its own config (see [Workflow](#workflow)).

### Tokens and modes

A token is a custom property the global CSS declares in a `:root` rule (also `:root, :host`), also inside `@layer` or in a stylesheet imported with `layer()`, or registers with `@property`. Its prefix is its category: `--color` and `--color-*` are color tokens, `--spacing` and `--spacing-*` spacing tokens, and so on for every category in the table below. A category is restricted once the global CSS declares a token of it; the others are not checked.

A name without a category prefix (`--gray-900`) is internal. The global CSS builds tokens from it; a module that uses it is reported as `tokens/internal`, and one that declares it as `tokens/declaration`.

Every other place that sets a custom property is a mode, which may only override a name declared at `:root`: `.dark`, `[data-theme]`, `:root:where(:not(.dark))`, a `:root` inside `@media`, `@supports` or `@container`, a nested rule, a stylesheet imported with a media or supports condition. A mode that declares a new name is reported as `tokens/declaration`.

The global CSS inside the project and outside `node_modules` is checked too: its declarations are held to the tokens like a module's, except that it declares tokens, sets them in modes and uses internal names freely. A package's stylesheets are only read.

### What passes and what is reported

In a property of a restricted category, these pass:

- `var()` of a token of the category, alone or inside `calc()`, `min()`, `clamp()` and the other math functions. Plain numbers are factors there (`calc(var(--spacing) * 4)`); a length next to the token is still a raw value (`calc(var(--spacing) + 3px)`).
- Colors built from color tokens: `light-dark()`, `color-mix()`, `contrast-color()` and relative colors (`oklch(from var(--color-fg-base) l c h / 0.5)`).
- The keywords of the category (see the table), the CSS-wide keywords (`inherit`, `initial`, `unset`, `revert`, `revert-layer`) and zero in any unit.
- `env()`.
- A value css-tree cannot parse, such as `if()`: it cannot be judged.

These are reported as `tokens/<category>`:

- Raw values: hex colors, named and system colors, color functions written with channel values (`rgb()`, `oklch()`, `color()`…, also when a `var()` sits among the channels), lengths in any unit (`px`, `rem`, `em`, `cqi`, `vw`…), numbers, times, easing functions (`cubic-bezier()`, `steps()`, `linear()`), font family names, and keywords that stand for a value (`bold`, `large`, `ease-out`, `sans-serif`).
- A `var()` of a custom property that is not a token of the category: a token of another category, or a custom property declared in the file.
- A raw value in the fallback of a `var()` (`var(--color-fg-base, red)`).

`tokens/unknown` reports a `var()` of a name with the prefix of a restricted category that the global CSS does not declare (`--color-fg-bsae`), in any property and in the value of a custom property: most likely a typo. The message names the closest declared token of the category when one is within two edits. A name of a category the global CSS declares no token for is not checked. It also reports what a [style query](#style-queries) reads that the CSS does not set.

`tokens/declaration` reports a custom property a module declares under a token name of a restricted category (`--color-mine: red`), whatever its value. Otherwise a module could declare its own `--color-*` and feed any raw value through the category. (A module registers no custom property with `@property` at all: that is `pure/at-rule`.)

Any other custom property is free to declare with any value (`--glow: oklch(0.72 0.17 185)`); using it in a restricted property is what gets reported.

Whether a value is valid for its property is not checked.

### Categories

| Category         | Properties whose whole value is checked                                                                                                                                                                                                                                                                                                      | Shorthands, and the part that is checked                                                                                                                                                                                                                                                     | Keywords                      | Percentages |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ----------- |
| `color`          | `color`, `background-color`, `border-color`†, `outline-color`, `text-decoration-color`, `text-emphasis-color`, `column-rule-color`, `caret-color`, `accent-color`, `scrollbar-color`, `fill`, `stroke`, `stop-color`, `flood-color`, `lighting-color`, `-webkit-text-fill-color`, `-webkit-text-stroke-color`, `-webkit-tap-highlight-color` | The color of `background`, `border`†, `outline`, `text-decoration`, `text-emphasis`, `column-rule`, `-webkit-text-stroke`. The color of each shadow of `box-shadow`, `text-shadow`. The colors of gradients in all of these and in `background-image`, `border-image`, `border-image-source` | `currentColor`, `transparent` | n/a         |
| `spacing`        | `margin`†, `padding`†, `scroll-margin`†, `scroll-padding`†, `inset`, `top`, `right`, `bottom`, `left`, `inset-block`, `inset-block-start`, `inset-block-end`, `inset-inline`, `inset-inline-start`, `inset-inline-end`, `gap`, `row-gap`, `column-gap`                                                                                       |                                                                                                                                                                                                                                                                                              | `auto`, `normal`              | pass        |
| `radius`         | `border-radius`, `border-top-left-radius`, `border-top-right-radius`, `border-bottom-right-radius`, `border-bottom-left-radius`, `border-start-start-radius`, `border-start-end-radius`, `border-end-start-radius`, `border-end-end-radius`                                                                                                  |                                                                                                                                                                                                                                                                                              |                               | pass        |
| `shadow`         | `box-shadow`, `text-shadow`: each shadow must be a `var()`                                                                                                                                                                                                                                                                                   |                                                                                                                                                                                                                                                                                              | `none`                        | n/a         |
| `font-family`    | `font-family`: each family must be a `var()`                                                                                                                                                                                                                                                                                                 | The families in `font`                                                                                                                                                                                                                                                                       |                               | n/a         |
| `font-size`      | `font-size`                                                                                                                                                                                                                                                                                                                                  | The size in `font`                                                                                                                                                                                                                                                                           |                               | raw         |
| `font-weight`    | `font-weight`                                                                                                                                                                                                                                                                                                                                | The weight in `font`                                                                                                                                                                                                                                                                         | `normal`                      | raw         |
| `line-height`    | `line-height`                                                                                                                                                                                                                                                                                                                                | The line height in `font`                                                                                                                                                                                                                                                                    | `normal`                      | raw         |
| `letter-spacing` | `letter-spacing`                                                                                                                                                                                                                                                                                                                             |                                                                                                                                                                                                                                                                                              | `normal`                      | raw         |
| `z-index`        | `z-index`                                                                                                                                                                                                                                                                                                                                    |                                                                                                                                                                                                                                                                                              | `auto`                        | raw         |
| `duration`       | `transition-duration`, `transition-delay`, `animation-duration`, `animation-delay`                                                                                                                                                                                                                                                           | The times in `transition`, `animation`                                                                                                                                                                                                                                                       | `auto`                        | raw         |
| `easing`         | `transition-timing-function`, `animation-timing-function`                                                                                                                                                                                                                                                                                    | The easings in `transition`, `animation`                                                                                                                                                                                                                                                     | `linear`                      | n/a         |
| `breakpoint`     | No property: the widths in `@media` conditions, see [Breakpoints](#breakpoints)                                                                                                                                                                                                                                                              |                                                                                                                                                                                                                                                                                              |                               | n/a         |

† The property and its per-side forms, physical and logical: `-top`, `-right`, `-bottom`, `-left`, `-block`, `-block-start`, `-block-end`, `-inline`, `-inline-start`, `-inline-end` (`border-top`, `margin-inline-start`, `border-block-color`…).

- Percentages pass for `spacing` and `radius` because they are relative to the box, which no token expresses (`top: 50%`, `border-radius: 50%`). In `letter-spacing` a percentage is of the font size, a raw value like `em`.
- A generic family (`sans-serif`, `monospace`, `system-ui`) chooses a typeface as a family name does, and both are raw values for `font-family`: the token holds the whole list, fallbacks included.
- `linear` passes for `easing` because it is no curve. `ease`, `ease-in`, `ease-out`, `ease-in-out`, `step-start` and `step-end` name a curve and are raw values, like `cubic-bezier()`, `linear()` and `steps()`.
- `width`, `height`, their `min-` and `max-` forms, `flex-basis`, grid tracks and border widths belong to no category: they are dimensions of a layout, not steps on a spacing scale.
- When `shadow` is restricted it owns `box-shadow` and `text-shadow`, and `color` no longer looks inside them.
- Vendor-prefixed properties are checked as the property they prefix (`-webkit-box-shadow`).
- Descriptors of `@font-face`, `@page`, `@property`, `@counter-style`, `@font-palette-values`, `@font-feature-values`, `@view-transition` and `@color-profile` are not checked.

### `var()` in shorthands

A `var()` in a shorthand could stand for any of its components. The tool reads it this way:

- In `background`, `border`, `outline`, the other color shorthands and each shadow, a `var()` of a color token is the color. Any other `var()` is taken for the color when nothing else in the same comma-separated layer is a color. `border: 1px solid var(--glow)` is reported; `border: var(--line) solid var(--color-border-base)` is not. Write the longhand when a `var()` is something else (`background-image: var(--hero)`).
- A shadow that is a single `var()` is a whole shadow, not a color.
- In a gradient, a `var()` in a color stop is a color. The first argument is left alone when it holds the direction or position (`to right`, `from var(--angle)`, `at 50% 50%`), and so is a lone `var()` there that is not a color token when two more arguments follow: it may be the direction (`linear-gradient(var(--direction), var(--color-fg-base), transparent)`). Before a single color stop it can only be a color, since a gradient needs two.
- In `font`, the component before the slash is the size, the one after it the line height and the rest the families (`font: 700 var(--font-size-lg) / var(--line-height-tight) var(--font-family-sans)`). Without a slash a `var()` before the first comma could be the size as well as a family, so there only family names are checked (`Arial` in `font: var(--font-size-lg) Arial`); the families after the comma are checked like the longhand. No other `var()` in `font` is tied to a category.
- In `transition` and `animation` a `var()` may be a time, an easing or a name, so none is tied to `duration` or `easing`; raw times and easings are still reported. Use `transition-duration` and `transition-timing-function` to have the tokens checked.

### Breakpoints

A media query cannot use `var()`, so the widths in `@media` conditions are held to the values of the breakpoint tokens instead.

`src/globals.css`:

```css
:root {
  --breakpoint-sm: 40rem;
  --breakpoint-md: 48rem;
  --breakpoint-lg: 64rem;
}
```

`src/nav.module.css`:

```css
@media (width >= 48rem) {
  /* fine */
}

@media (40rem <= width < 64rem) {
  /* fine */
}

@media (max-width: 47.99rem) {
}

@media (min-width: 768px) {
}
```

```
src/nav.module.css:9:20 error tokens/breakpoint: 47.99rem is not a breakpoint; the breakpoints are 40rem (--breakpoint-sm), 48rem (--breakpoint-md), 64rem (--breakpoint-lg)
src/nav.module.css:12:20 error tokens/breakpoint: 768px is not a breakpoint; the breakpoints are 40rem (--breakpoint-sm), 48rem (--breakpoint-md), 64rem (--breakpoint-lg)
[better-css-modules] 2 problem(s)
```

- `width`, `min-width` and `max-width` are checked, in the range syntax (both ends of `40rem <= width < 64rem`) and in the `min-` and `max-` form. The direction is free: `width < 48rem` passes as well as `width >= 48rem`. Write `width < 48rem` for the range below a breakpoint rather than `max-width: 47.99rem`.
- A width passes when its number and unit are those of a breakpoint (`48rem`, `48.0rem`), and zero passes. Units are not converted: in a media query `rem` and `em` follow the font size the browser is set to and `px` does not, so `768px` is not `48rem`. `48em` is reported too, to keep one spelling.
- A breakpoint token must be one length, written out or through another token (`--breakpoint-md: var(--tablet)` with `--tablet: 48rem`). The project's global CSS reports any other value, and such a token is no breakpoint.
- `@media` in the project's global CSS is checked like a module's.
- Not checked: `height` and the other media features, `@container` (the size of a container is the component's, not the page's), `@custom-media`, and the conditions of `@import`.

### Style queries

Some modes change more than tokens can, such as turning an icon in vertical writing. The global CSS sets a custom property for the mode, and a module reads it with a style query of `@container`, which tests the custom properties of the parent. A style query may read an internal name.

`src/globals.css`:

```css
:root {
  --writing: horizontal;
}

.writing-v {
  writing-mode: vertical-rl;
  --writing: vertical;
}
```

`src/icon.module.css`:

```css
.icon {
  @container style(--writing: vertical) {
    rotate: 90deg;
  }
  @container style(--writng: vertical) {
  }
  @container style(--writing: verticl) {
  }
}
```

```
src/icon.module.css:5:20 error tokens/unknown: --writng is declared neither in the global CSS nor in this stylesheet; did you mean --writing?
src/icon.module.css:7:31 error tokens/unknown: verticl is not a value the global CSS gives --writing; it gives horizontal, vertical
[better-css-modules] 2 problem(s)
```

- A name with the prefix of a restricted category is held to the tokens as in a `var()`.
- A name without a category is reported only when neither the global CSS nor the stylesheet declares it and it is within two edits of one of theirs. The markup can set any custom property in a `style` attribute, so a name unlike any declared one is left alone.
- In `style(--name: value)`, a keyword is compared with the values the global CSS gives the name, at `:root` and in its modes, when all of them are keywords.
- css-tree reads the names, not the values, of a name alone (`style(--writing)`), of conditions joined with `and` / `or` inside one `style()`, and of ranges.
- `@container` in the project's global CSS is checked like a module's.

### Tailwind CSS v4

List your Tailwind entry, the stylesheet with `@import "tailwindcss"`, in `globalCss`. The tool follows the import into Tailwind's own stylesheet for its layers and skips `@theme`, `@utility` and the rest of Tailwind's syntax.

Tokens are read only from plain CSS: `:root` rules and `@property`. A variable in `@theme` is not a token, and Tailwind's compiled CSS holds only the theme variables a build used. A design system built with `@theme static` emits every theme variable in its compiled CSS, in a `:root, :host` rule, so import its compiled stylesheet.

The categories are named after CSS, and some of Tailwind's namespaces are not:

| Tailwind namespace | Category         |
| ------------------ | ---------------- |
| `--font-*`         | `font-family`    |
| `--text-*`         | `font-size`      |
| `--leading-*`      | `line-height`    |
| `--tracking-*`     | `letter-spacing` |
| `--ease-*`         | `easing`         |

`--color-*`, `--spacing`, `--radius-*`, `--shadow-*`, `--font-weight-*` and `--breakpoint-*` already carry the prefix of their category. A theme variable of the other namespaces is internal: rename it, or declare the token under the category's name in a `:root` rule (`--easing-out: var(--ease-out)`). Tailwind's `--ease-out` is `cubic-bezier(0, 0, 0.2, 1)`, another curve than the CSS keyword `ease-out` (`cubic-bezier(0, 0, 0.58, 1)`), so a module that writes the keyword in place of the utility is reported.

`better-css-modules.config.ts`:

```ts
import { defineConfig } from "better-css-modules";

export default defineConfig({
  globalCss: ["./src/app/globals.css"],
  layer: "components",
});
```

`src/app/globals.css`:

```css
@layer properties, theme, base, components, utilities;
@import "tailwindcss";
@import "@acme/ui/styles.css";

@theme {
  --color-brand: oklch(0.6 0.2 260);
}
```

Here the tokens come from the compiled `@acme/ui/styles.css`. `--color-brand` exists only in `@theme`, so `src/app/page.module.css`

```css
.page {
  color: var(--color-fg-base);
  padding: calc(var(--spacing) * 4);
  background: var(--color-brand);
}
```

is told so:

```
src/app/page.module.css:4:15 error tokens/unknown: --color-brand is not defined in the global CSS
[better-css-modules] 1 problem(s)
```

Declare the layers in one statement before the import, `properties` first: Tailwind's compiled CSS declares that layer ahead of the others, but its source, which the tool reads, does not. With the modules in `components`, Tailwind's utilities win over them.

## Token export

`tokens` prints the tokens of the [global CSS](#global-css) as a [DTCG](https://www.designtokens.org/tr/2025.10/) resolver document (Resolver Module 2025.10), for a design-token tool or a script that turns them into code.

```bash
better-css-modules tokens > tokens.resolver.json
```

`src/globals.css`:

```css
:root {
  --gray-900: oklch(0.25 0.002 235);
  --gray-50: oklch(0.975 0.001 235);
  --color-fg-base: var(--gray-900);
  --spacing: 0.25rem;
}

.dark {
  --color-fg-base: var(--gray-50);
}
```

`tokens.resolver.json`:

```json
{
  "version": "2025.10",
  "resolutionOrder": [
    {
      "type": "set",
      "name": ":root",
      "sources": [
        {
          "gray-900": {
            "$type": "color",
            "$value": { "colorSpace": "oklch", "components": [0.25, 0.002, 235] }
          },
          "gray-50": {
            "$type": "color",
            "$value": { "colorSpace": "oklch", "components": [0.975, 0.001, 235] }
          },
          "color-fg-base": { "$type": "color", "$value": "{gray-900}" },
          "spacing": { "$type": "dimension", "$value": { "value": 0.25, "unit": "rem" } }
        }
      ]
    },
    {
      "type": "modifier",
      "name": ".dark",
      "contexts": {
        "off": [],
        "on": [{ "color-fg-base": { "$type": "color", "$value": "{gray-50}" } }]
      },
      "default": "off"
    }
  ]
}
```

### Modes

- The tokens declared at `:root` make the set `:root`, internal names included, in source order. A token is named without its `--`, and a value that is one `var()` of a token is an alias of it (`{gray-900}`).
- Each place that overrides tokens, a [mode](#tokens-and-modes), is a modifier that is `off` unless the input turns it `on`. It is named by its conditions as written: the rules and at-rules around it, outermost first, without `@layer`, after the conditions of the first `@import` that reaches a stylesheet read only under conditions (`@media (prefers-color-scheme: dark) :root`). Places with the same conditions make one modifier.
- `light-dark()` is a mode written inside a value. Where a place's values hold it, the set or modifier of the place reads every `light-dark()` as its first color, and a modifier named after the place followed by ` color-scheme: dark` holds those values read as their second color: `:root color-scheme: dark`, `@media (prefers-contrast: more) :root color-scheme: dark`. Each color is then read like any other value. A place without `light-dark()` has no such modifier, and `color-scheme` itself is not read: whatever makes the page dark, the input turns these modifiers on.
- The modifiers follow the source order of their first place, each dark side right after its place. As elsewhere, specificity and `@layer` are not weighed.
- The input turns on every mode whose conditions hold at once, as the cascade applies them all. With `.dark` and `@media (prefers-contrast: more) .dark`, dark with more contrast is `{ ".dark": "on", "@media (prefers-contrast: more) .dark": "on" }`. With `light-dark()` at `:root` and in `@media (prefers-contrast: more) :root`, it is `{ ":root color-scheme: dark": "on", "@media (prefers-contrast: more) :root": "on", "@media (prefers-contrast: more) :root color-scheme: dark": "on" }`. A token the `@media` place sets without `light-dark()` comes after `:root color-scheme: dark`, so it keeps that value in both color schemes, as in the cascade.

The colors of the example above, written with `light-dark()`:

```css
:root {
  --gray-900: oklch(0.25 0.002 235);
  --gray-50: oklch(0.975 0.001 235);
  --color-fg-base: light-dark(var(--gray-900), var(--gray-50));
}
```

give `"color-fg-base": { "$type": "color", "$value": "{gray-900}" }` in the set `:root`, and right after it the modifier:

```json
{
  "type": "modifier",
  "name": ":root color-scheme: dark",
  "contexts": {
    "off": [],
    "on": [{ "color-fg-base": { "$type": "color", "$value": "{gray-50}" } }]
  },
  "default": "off"
}
```

### Values

| Category                                                         | `$type`       | Written as                                                                                                     |
| ---------------------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------- |
| `color`                                                          | `color`       | Hex, `rgb()`, `hsl()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`, `color()`, `transparent`               |
| `spacing`, `radius`, `font-size`, `letter-spacing`, `breakpoint` | `dimension`   | `px`, `rem`, and zero in any unit                                                                              |
| `line-height`                                                    | `number`      | A number; `px` and `rem` make a `dimension`                                                                    |
| `z-index`                                                        | `number`      | An integer                                                                                                     |
| `font-weight`                                                    | `fontWeight`  | 1 to 1000, `normal`, `bold`                                                                                    |
| `font-family`                                                    | `fontFamily`  | The families, quoted or not; one family is a string                                                            |
| `duration`                                                       | `duration`    | `ms`, `s`                                                                                                      |
| `easing`                                                         | `cubicBezier` | `cubic-bezier()`, and the curves of `ease`, `ease-in`, `ease-out`, `ease-in-out` and `linear`                  |
| `shadow`                                                         | `shadow`      | One shadow or a list: two to four lengths in `px` or `rem`, a color or a `var()` of a color token, and `inset` |
| None: an internal name                                           | By its value  | A color, a length in `px` or `rem`, a time, a number or `cubic-bezier()`                                       |

- A color keeps its color space, on the scales DTCG gives its channels: a percentage becomes that share of the channel's reference range in CSS Color 4 (`oklch(50% 50% 0.5turn)` is `[0.5, 0.2, 180]`), a number in `rgb()` is divided by 255, and a hue is in degrees from 0 up to 360. A channel out of its range is not clamped.
- An alias takes the type of the token its chain of aliases ends at, following the values of the set `:root`: an alias of a token whose value holds `light-dark()`, and a shadow with that token as its color, are typed by its first color.
- A value DTCG has no form for keeps its CSS text and has no `$type`, which DTCG takes for an invalid token: other units (`0.025em`, `50%`), `calc()` and the other math functions, `color-mix()`, relative colors, named colors and `currentColor`, `steps()`, a `var()` inside a larger value or of a name the global CSS does not declare, aliases that loop, and a value with a `light-dark()` that does not have two colors. A script reading the document can use the text as CSS.
- DTCG names hold no `.`, `{` or `}` and start with no `$`. A token named so (`--spacing-0\.5`) stops `tokens` with exit code 2.

## Cascade layers

Name a layer, and the bundler plugins put every CSS Modules file the config includes in it, before the bundler's own CSS Modules transform runs. Styles in a later layer, or in no layer, then win over the modules whatever their specificity or load order. Without `layer` the plugins leave the CSS as written.

```ts
import { defineConfig } from "better-css-modules";

export default defineConfig({
  globalCss: ["./src/globals.css"],
  layer: "components",
});
```

The layer must be one the [global CSS](#global-css) declares at the top level of the cascade: in an `@layer` statement such as `@layer base, components, utilities;`, with a block, or with `@import "…" layer(name)`, reading imports where they stand. The plugins stop with an error otherwise, and `check` exits with 2. A module

```css
.root {
  color: var(--color-fg-base);
}
```

reaches the CSS Modules transform as

<!-- prettier-ignore -->
```css
@layer base, components, utilities;
@layer components {
.root {
  color: var(--color-fg-base);
}
}
```

- Every module starts with a statement of all the layers of the global CSS in their order, so the order holds whichever stylesheet the browser reads first: a code-split chunk, or the per-component CSS of a library.
- Declare every layer in one statement at the top of the global CSS. Bundlers may move what an `@import` brings in ahead of the statements before it (Turbopack does), which would make the global CSS disagree with the modules about the order.
- `@import` stays in front, where it has to be, and imports into the layer (`@import "./reset.css" layer(components)`) unless it names a layer of its own.
- `@property` and `@keyframes` go in the layer too; browsers register them all the same.
- `composes` does not work inside a layer: lightningcss (Turbopack, tsdown, Vite with `css.transformer: "lightningcss"`) rejects it, and postcss-modules (Vite) leaves the rules composed from another file outside the layer. The plugins stop at it. Join the class names in JavaScript instead.

`check` reports what the wrapping would break, at the source:

| Rule             | Reported at              | Meaning                                                                      |
| ---------------- | ------------------------ | ---------------------------------------------------------------------------- |
| `layer/nested`   | an `@layer` in a module  | The module is already in the layer, so this one nests in it (`components.x`) |
| `layer/composes` | a `composes` declaration | `composes` does not work inside a layer                                      |

### Bundlers

The wrapping has to happen before the CSS Modules transform. Builds in the tests keep it so for Vite and tsdown (`vp pack`) (`packages/vite/tests/layer.test.ts`), and for Next.js 16 with Turbopack (`examples/nextjs/tests/build.test.ts`).

- `withBetterCssModules` adds its loader to `turbopack.rules["*.module.css"]` only when the config names a layer. The loader runs before any loaders already under that key, and the files stay CSS Modules under their own names; a list of several rules under that key is refused. Next.js does not document loaders for stylesheets, so the example's build test is what holds this.
- Vite's dev server and `next dev` read the config when they start; restart them after changing it. A change to the global CSS is picked up as it happens.
- Storybook with `@storybook/nextjs-vite` builds with Vite, so the Turbopack loader does not run there. Add the Vite plugin to Storybook's Vite config:

  ```ts
  // .storybook/main.ts
  import type { StorybookConfig } from "@storybook/nextjs-vite";
  import betterCssModules from "@better-css-modules/vite";

  const config: StorybookConfig = {
    framework: "@storybook/nextjs-vite",
    stories: ["../src/**/*.stories.tsx"],
    viteFinal: (viteConfig) => ({
      ...viteConfig,
      plugins: [...(viteConfig.plugins ?? []), betterCssModules()],
    }),
  };

  export default config;
  ```

## Baseline

Turn the `baseline` rule on, and `check` reports every feature of the stylesheets that is not yet [Baseline](https://web.dev/baseline) newly available: one that a core browser (Chrome, Edge, Firefox or Safari, on the desktop or the phone) does not ship.

```ts
import { defineConfig } from "better-css-modules";

export default defineConfig({
  rules: { baseline: "error" },
});
```

The data comes from [web-features](https://github.com/web-platform-dx/web-features), which the project installs next to better-css-modules (`npm install -D web-features`). `check` exits with 2 when `baseline` is on and web-features is not installed. A browser's new release counts once web-features ships it, so update web-features to see it.

```
src/code.module.css:32:3 error baseline: the property forced-color-adjust has limited availability, not in Safari, Safari on iOS (web-features: forced-colors)
```

- Every property, keyword of a property's value, function, unit, pseudo-class and pseudo-element, nesting `&`, and at-rule is judged, and so is what an at-rule's prelude reads: media features and range syntax, `style()` and `scroll-state()` in `@container`, `layer()` in `@import`, and the descriptors of `@font-face` and the other global at-rules.
- Each is judged by its own status in web-features, not by the feature it belongs to. `text-autospace: normal` passes and `text-autospace: auto` is reported, though both belong to `text-autospace`.
- A property of limited availability is reported once, not again for its values, and so is an at-rule.
- `cursor` passes: a device without a pointer has no cursor to show, and nothing breaks there.
- In a custom property, a word names no property and is not judged; its functions and units are.
- What web-features does not map passes, such as a prefixed property.
- `@supports` does not hold a report back. Where the fallback is deliberate, disable the line and say why.
- The project's own global CSS is checked as well; another tool's at-rules there, such as Tailwind's `@theme`, are left alone.

## Packages

| Package                                               | Description                                                                                                          |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [better-css-modules](./packages/better-css-modules)   | The `check` and `tokens` commands, `defineConfig` for the config file, and the content mapper that types CSS Modules |
| [@better-css-modules/turbopack](./packages/turbopack) | Next.js (Turbopack) integration, [experimental](#versioning)                                                         |
| [@better-css-modules/vite](./packages/vite)           | Vite plugin                                                                                                          |

All packages are ESM only and need Node.js 24 or later. The plugins take their bundler as a peer dependency: `vite` 8 and `next` 16.

The main entry of better-css-modules exports `defineConfig` and the `Config` type only. `better-css-modules/internal` is what the Vite plugin and the Turbopack integration are built on: it is for those two only, outside semver, and may change in any release. They depend on better-css-modules at the exact version they are released with, so each gets the internal entry it was built against.

## Versioning

From 1.0.0, the packages follow [semver](https://semver.org). They are released together, at one version.

Only a major release changes:

- The rule IDs, and which rules are on when `rules` names none
- The keys of the config and the values they take, and which config file is read when none is named
- How a disable comment is written
- The commands and options of the CLI, and its [exit codes](#run-the-checks)
- The rule ID and the position of a diagnostic, and the annotations of `--format github`
- The shape of a module's [type](#types): a default export of an object whose values are `readonly string`
- The shape of the document `tokens` prints, also when a revision of the DTCG format changes it
- The options of the Vite plugin, and `defineConfig` and the `Config` type
- The oldest Node.js, and the oldest version of each peer dependency, that the packages support

A minor or a patch release may change:

- The wording of a message
- Which selectors are keys of a type, to follow what Vite and Turbopack build
- What `baseline` reports, which moves with web-features and the date
- `better-css-modules/internal`, which only the Vite plugin and the Turbopack integration use
- `@better-css-modules/turbopack`, which is experimental: it runs a loader on CSS Modules through `turbopack.rules` and leaves them CSS, which Next.js does not document

Rules grow in two ways:

- A new rule ships off in a minor release and is turned on in the next major. `rules` turns it on before then.
- A fix that makes a rule report what it used to miss ships in a minor release; `rules` turns the rule off until the code is fixed. A fix that makes a rule report less ships in a patch.

## Examples

- [examples/nextjs](./examples/nextjs): Next.js (Turbopack), with tokens, a layer and `check`
- [examples/vite-react](./examples/vite-react): Vite and React, with tokens, a layer and `check`

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE)
