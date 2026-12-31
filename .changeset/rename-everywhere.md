---
"better-css-modules": patch
---

Renaming a class in the editor renames it everywhere its stylesheet writes it. Only the first selector used to change, so `.card:hover` or a `.card` inside `@media` kept the old name and lost its styles, and tsc saw nothing wrong. `@keyframes`, `animation` and `composes` in the same file follow the rename too, and find-all-references lists every one of these places. Go-to-definition now also works on a key that needs quotes, such as `styles["primary-btn"]`.
