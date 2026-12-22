---
"@better-css-modules/core": minor
"@better-css-modules/cli": minor
"@better-css-modules/vite": minor
"@better-css-modules/turbopack": minor
---

The `typescript` peer of `@better-css-modules/core` narrows from `>=7.1.2` to `^7.1.2`. The content mapper and `typescript/sync`, which `check` reads the usage of the classes through, came in TypeScript 7.1, and a major release of TypeScript may change them. TypeScript 8 joins the range in a minor release once better-css-modules is tested with it.
