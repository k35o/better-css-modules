---
"@better-css-modules/vite": patch
---

A CSS Modules file asked for with a query is put in the layer too: `?inline`, and `?direct`, which is how Vite's dev server answers a `<link>`. These used to reach the page outside the layer, so in dev a module could win over a later layer it loses to in the build. `?raw` still gives the file as written.
