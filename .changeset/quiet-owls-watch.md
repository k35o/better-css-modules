---
"@better-css-modules/core": patch
"@better-css-modules/cli": patch
---

`generate --watch` watches the stylesheets with chokidar 6. On macOS and Windows it watches each directory recursively through `fs.watch`, so a large project no longer runs into `EBADF` on macOS, and a burst of changes is checked against the files on disk before a `.d.ts` is written. The files it watches and the `.d.ts` files it writes are the same as before.
