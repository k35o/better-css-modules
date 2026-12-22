---
"@better-css-modules/core": minor
"@better-css-modules/cli": minor
"@better-css-modules/vite": minor
"@better-css-modules/turbopack": minor
---

The config takes `rules`, which turns a rule off with `"off"` or on with `"error"`, by the ID diagnostics carry and disable comments name; each `tokens/<category>` is a rule of its own. A rule that is off reports nothing, as if every file disabled it file-wide, and a disable comment naming it silences nothing and is reported as `invalid-disable`. An unknown rule, a value other than `"off"` and `"error"`, and `syntax`, `invalid-composes`, `invalid-disable` and `layer/composes`, which no disable comment can name either, stop every command and build as a config mistake, and are type errors in `defineConfig`.

The `baseline` key is removed. Write `rules: { baseline: "error" }` in its place; the baseline rule stays off until `rules` turns it on, and a `baseline` key left in a config stops every command and build as an unknown key. `ResolvedConfig` lists the rules that are off in `off`, in place of `baseline`.
