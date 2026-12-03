import { createUnplugin, type UnpluginOptions } from "unplugin";
import { loadConfig } from "@better-css-modules/core";
import { createLayerWrapper } from "@better-css-modules/core/internal";

export interface Options {
  /**
   * Path of the config file, relative to the working directory. By default,
   * the `better-css-modules.config.*` in the working directory.
   */
  config?: string;
}

/**
 * Bundler plugin that wraps each included CSS Modules file in the layer the
 * config names, before the bundler's CSS Modules transform. All analysis lives
 * in `@better-css-modules/core`; the plugin only wires it up.
 */
export const unplugin = createUnplugin<Options | undefined>((options = {}, meta) => {
  const cwd = process.cwd();
  // webpack and Rspack build modules while buildStart still runs, so the
  // transform waits for the same wrapper instead of reading what it left.
  let wrapper: Promise<ReturnType<typeof createLayerWrapper>> | undefined;

  const load = async () => createLayerWrapper(await loadConfig({ cwd, config: options.config }));

  // unplugin passes the hook object on to Rollup, Rolldown and Vite but does
  // not type `order`. tsdown runs the plugins people add after its own CSS
  // plugin, so only `order` gets the wrapping in before CSS Modules there.
  const transform: UnpluginOptions["transform"] & { order: "pre" } = {
    order: "pre",
    // A query (`?raw`, `?inline`) asks for something other than the stylesheet.
    filter: { id: /\.css$/ },
    async handler(code, id) {
      const wrap = await (wrapper ??= load());
      const wrapped = await wrap(code, id, (file) => this.addWatchFile(file));
      if (!wrapped) return;
      // unplugin hands esbuild the map as a `//#` comment, which is not CSS.
      // Its webpack and Rspack loader drops the map unless a loader before it
      // passed one, so there the module maps to the wrapped text.
      return meta.framework === "esbuild" ? wrapped.code : wrapped;
    },
  };

  return {
    name: "better-css-modules",
    // webpack and Rspack run the loaders of a `pre` rule before css-loader.
    enforce: "pre",

    // Every build start reads the config again, so that watch mode sees an edited one.
    async buildStart() {
      await (wrapper = load());
    },

    transform,

    esbuild: {
      onLoadFilter: /\.css$/,
      // unplugin otherwise picks the loader from the extension, `css`, which
      // turns `.module.css` into a global stylesheet; `default` keeps the one
      // esbuild would choose.
      loader: "default",
    },
  };
});
