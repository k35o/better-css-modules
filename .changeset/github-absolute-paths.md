---
"@better-css-modules/cli": minor
---

`check --format github` prints absolute paths. GitHub reads a relative path from the root of the repository, so the annotations of a `check` run in an app of a monorepo named files that are not there; it makes an absolute path relative to the repository itself.
