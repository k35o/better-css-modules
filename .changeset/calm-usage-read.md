---
"@better-css-modules/core": minor
"@better-css-modules/cli": minor
---

`check` reads the usage of the classes through the TypeScript checker, from the program of the tsconfig the new `tsconfig` key names (`tsconfig.json` next to the config by default) and the projects it references. It follows re-exports through any number of modules, `export { styles }` and `export default styles` of an import, namespace imports of a barrel and dynamic imports bound to a name, and an index such as `styles[variant]` counts the classes the type of `variant` allows; each of these used to be `usage/unanalyzable`. Only the files of the program are read, so a source the tsconfig does not include is no longer seen. `typescript` 7.1 or later is a peer dependency of core, and `check` stops with exit code 2 when the tsconfig is missing, cannot be read or does not list the content mapper.
