# better-css-modules

## 0.10.1

### Patch Changes

- Renaming a class in the editor renames it everywhere its stylesheet writes it. Only the first selector used to change, so `.card:hover` or a `.card` inside `@media` kept the old name and lost its styles, and tsc saw nothing wrong. `@keyframes`, `animation` and `composes` in the same file follow the rename too, and find-all-references lists every one of these places. Go-to-definition now also works on a key that needs quotes, such as `styles["primary-btn"]`.

## 0.10.0

### Minor Changes

- `@better-css-modules/core` and `@better-css-modules/cli` are one package, `better-css-modules`, and are no longer released. The commands, the config and the types are the same. To move, replace the two with `better-css-modules` in `package.json`, import `defineConfig` from `"better-css-modules"` in the config file, and name `{ "package": "better-css-modules" }` in the `contentMappers` of `tsconfig.json`: `check` exits with 2 while the tsconfig names the old one. The Vite plugin and the Turbopack integration keep their names and depend on `better-css-modules`, at the exact version they are released with.
