---
"@better-css-modules/core": patch
"@better-css-modules/cli": patch
---

`check` no longer stops with exit code 2 at a `tsconfig.json` whose `extends` cannot be loaded, such as a shared config package that is not installed. core moves to oxc-resolver 11.25.0, which skips that `extends` as TypeScript does and resolves imports through the rest of the tsconfig, its own `paths` included; only imports through `paths` that the missing config alone declares stay unresolved. A `tsconfig.json` that is not JSON still stops `check` with the reason.
