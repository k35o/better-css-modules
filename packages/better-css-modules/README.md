# better-css-modules

Types and design rules for CSS Modules: a TypeScript content mapper that gives every `.module.css` its exact type, a check for unused classes, impure modules and values that bypass the design tokens, and the tokens written out as DTCG.

## Install

```bash
pnpm add -D better-css-modules typescript
```

It needs TypeScript 7.1 or a later 7.x. List it under `contentMappers` in `tsconfig.json`, which types the CSS Modules and which `check` reads the usage of the classes through; see [TypeScript](https://github.com/k35o/better-css-modules#typescript) in the project README.

To put the modules in a cascade layer, add [@better-css-modules/vite](https://github.com/k35o/better-css-modules/tree/main/packages/vite) or [@better-css-modules/turbopack](https://github.com/k35o/better-css-modules/tree/main/packages/turbopack).

## The config file

```ts
// better-css-modules.config.ts
import { defineConfig } from "better-css-modules";

export default defineConfig({
  globalCss: ["./src/globals.css"],
  layer: "components",
});
```

`defineConfig` returns the config as it is and types it. The settings, the rules and how to disable them are described in the project README:

- [Configuration](https://github.com/k35o/better-css-modules#configuration)
- [Rules](https://github.com/k35o/better-css-modules#rules) and [disable comments](https://github.com/k35o/better-css-modules#disable-comments)
- [Workflow](https://github.com/k35o/better-css-modules#workflow): type-checking, CI and pre-commit
- [Token export](https://github.com/k35o/better-css-modules#token-export): the DTCG document `tokens` prints

## Commands

```bash
better-css-modules check                   # report problems
better-css-modules check --format github   # as GitHub Actions annotations
better-css-modules tokens                  # print the tokens as DTCG
```

Every command reads the `better-css-modules.config.*` in the working directory; `--config <path>` names another file, relative to the working directory. The directory of the config file is the project root.

`check` prints one line per problem, then how many there are:

```
src/Card.tsx:6:22 error usage/unanalyzable: a class is accessed dynamically here, so usage of src/badge.module.css cannot be determined
src/card.module.css:2:10 error tokens/color: #fff is a raw value for color; use a --color-* token
src/card.module.css:4:1 error usage/unused-class: .ghost is never used
src/card.module.css:5:10 error tokens/unknown: --color-fg-bsae is not defined in the global CSS; did you mean --color-fg-base?
src/orphan.module.css:1:1 error usage/unused-module: src/orphan.module.css is never imported
[better-css-modules] 5 problem(s)
```

and, when there are none:

```
[better-css-modules] no problems found (1 modules; tokens: color, spacing, radius)
```

## Exit codes

| Code | `check`                                                                                                                                                                                                                                                | `tokens`                                                                                                                     |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| 0    | No problems                                                                                                                                                                                                                                            | The document is printed                                                                                                      |
| 1    | Problems were found                                                                                                                                                                                                                                    |                                                                                                                              |
| 2    | It could not run: an unknown command or option, an unknown `--format`, a config mistake, `include` matches no file, the global CSS cannot be read or does not declare the `layer`, or the tsconfig is missing, cannot be read or has no content mapper | It could not run: an unknown command or option, a config mistake, the global CSS cannot be read, or a token has no DTCG name |

## Exports

The main entry exports `defineConfig` and the `Config` type only. `better-css-modules/internal` is for the Vite plugin and the Turbopack integration only, outside semver, and may change in any release.

## License

MIT
