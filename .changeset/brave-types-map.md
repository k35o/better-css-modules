---
"@better-css-modules/core": minor
"@better-css-modules/cli": minor
"@better-css-modules/vite": minor
"@better-css-modules/webpack": minor
"@better-css-modules/rollup": minor
"@better-css-modules/rspack": minor
"@better-css-modules/esbuild": minor
"@better-css-modules/turbopack": minor
---

TypeScript 7.1 gets the type of every `.module.css` from core, which is now a content mapper: list `{ "package": "@better-css-modules/core", "extensions": [".module.css"] }` under `contentMappers` in `tsconfig.json` and type-check with `tsc --runExternalCode`. The `.d.ts` files are no longer generated: the `generate` command and its `--watch`, the `outDir` key, `generate()` in core and the generation in the bundler plugins and `withBetterCssModules` are removed, and `rootDirs` and the `__generated__` directory are no longer needed. An `outDir` left in a config stops every command as an unknown key. The plugins and `withBetterCssModules` now only put modules in the `layer` the config names. next build does not pass `--runExternalCode` to tsc, so turn its type-check off with `typescript.ignoreBuildErrors` and run tsc yourself.
