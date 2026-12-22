---
"@better-css-modules/core": minor
"@better-css-modules/cli": minor
"@better-css-modules/vite": minor
"@better-css-modules/turbopack": minor
---

`@better-css-modules/webpack`, `@better-css-modules/rspack`, `@better-css-modules/rollup` and `@better-css-modules/esbuild` are no longer released: modules are put in the `layer` by the Vite plugin, which tsdown takes as well, and by `withBetterCssModules` for Next.js (Turbopack). With another bundler the types and `check` work as before, and no module is put in a layer. The Vite plugin no longer goes through unplugin and returns one Vite `Plugin`.
