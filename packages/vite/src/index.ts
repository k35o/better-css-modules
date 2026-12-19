import { loadConfig } from "@better-css-modules/core";
import { createLayerWrapper } from "@better-css-modules/core/internal";
import type { Plugin } from "vite";

export interface Options {
  /**
   * Path of the config file, relative to the working directory. By default,
   * the `better-css-modules.config.*` in the working directory.
   */
  config?: string;
}

/**
 * Vite plugin that puts each CSS Modules file the config includes in the
 * layer it names, before Vite's CSS Modules transform.
 */
export default function betterCssModules(options: Options = {}): Plugin {
  const cwd = process.cwd();
  let wrapper: Promise<ReturnType<typeof createLayerWrapper>> | undefined;

  const load = async () => createLayerWrapper(await loadConfig({ cwd, config: options.config }));

  return {
    name: "better-css-modules",

    // Every build start reads the config again, so that watch mode sees an edited one.
    async buildStart() {
      await (wrapper = load());
    },

    transform: {
      // Vite and tsdown run their own CSS plugin, which applies CSS Modules,
      // before the plugins people add.
      order: "pre",
      // A query (`?raw`, `?inline`) asks for something other than the stylesheet.
      filter: { id: /\.css$/ },
      async handler(code, id) {
        const wrap = await (wrapper ??= load());
        return wrap(code, id, (file) => this.addWatchFile(file));
      },
    },
  };
}
