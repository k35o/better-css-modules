---
"@better-css-modules/core": minor
"@better-css-modules/cli": minor
---

The `baseline` option of the config makes `check` report, as `baseline`, every feature of the stylesheets that is not yet Baseline newly available, by the data of web-features, which the project installs: core takes it as an optional peer dependency, and `check` exits with 2 when the option is on without it. Every property, keyword of a value, function, unit, pseudo-class and pseudo-element, nesting `&` and at-rule, with what its prelude reads, is judged by its own status in web-features rather than by the feature it belongs to. `cursor` passes, and `baseline` can only be disabled on the next line. With the option off, as by default, `check` reports what it did before.
