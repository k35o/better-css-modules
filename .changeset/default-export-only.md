---
"@better-css-modules/core": minor
"@better-css-modules/cli": minor
"@better-css-modules/vite": minor
"@better-css-modules/turbopack": minor
---

The `namedExports` key is removed: every `.module.css` reads as an object of its classes, the default export Vite and Next.js give it. A `namedExports` left in a config stops every command and build as an unknown key. The content mapper no longer reads the config, so tsc no longer reports a config it cannot load on the `contentMappers` entry; `check` still does.
