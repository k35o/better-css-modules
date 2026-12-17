---
"@better-css-modules/core": patch
"@better-css-modules/cli": patch
"@better-css-modules/vite": patch
"@better-css-modules/webpack": patch
"@better-css-modules/rollup": patch
"@better-css-modules/rspack": patch
"@better-css-modules/esbuild": patch
---

The packages depend on the current releases of what they run with: core on oxc-parser 0.162.0, postcss 8.5.34, source-map-js 1.3.0, jiti 2.7.0 and @csstools/css-syntax-patches-for-csstree 1.1.17, the CLI on cac 7.1.1, and the bundler plugins on unplugin 3.7.0. What `check`, `generate` and the plugins report is the same as before.
