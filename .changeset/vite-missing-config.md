---
"@better-css-modules/vite": minor
---

The plugin stops the build when the working directory has no `better-css-modules.config.*` and the `config` option names no file. It used to go on with the defaults, which name no layer, and left every module out of the layer without a word. Run Vite where the config is, or name the file: `betterCssModules({ config: "apps/web/better-css-modules.config.ts" })`.
