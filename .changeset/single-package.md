---
"better-css-modules": minor
"@better-css-modules/vite": minor
"@better-css-modules/turbopack": minor
---

`@better-css-modules/core` and `@better-css-modules/cli` are one package, `better-css-modules`, and are no longer released. The commands, the config and the types are the same. To move, replace the two with `better-css-modules` in `package.json`, import `defineConfig` from `"better-css-modules"` in the config file, and name `{ "package": "better-css-modules" }` in the `contentMappers` of `tsconfig.json`: `check` exits with 2 while the tsconfig names the old one. The Vite plugin and the Turbopack integration keep their names and depend on `better-css-modules`, at the exact version they are released with.
