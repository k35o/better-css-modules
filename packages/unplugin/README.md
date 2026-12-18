# @better-css-modules/unplugin

Internal package holding the [unplugin](https://unplugin.unjs.io/) factory of `@better-css-modules/vite`.

This package is **private** and not published to npm. The Vite plugin bundles it at build time, so the published plugin depends only on `@better-css-modules/core` and `unplugin`.

The factory loads the config the `config` option names at each build start. When the config names a layer, its transform wraps each included file in it, ordered before the CSS Modules transform. `tests/layer.test.ts` builds with Vite and tsdown to check that order. It holds no rules of its own; everything comes from `@better-css-modules/core`.

## License

MIT
