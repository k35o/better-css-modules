import { ConfigError, createLayerWrapper, loadConfig } from "@better-css-modules/core/internal";
import type { Plugin } from "vite";

export interface Options {
  /**
   * Path of the config file, relative to the working directory. By default,
   * the `better-css-modules.config.*` in the working directory; the build
   * stops when there is none.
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

  const load = async () => {
    const config = await loadConfig({ cwd, config: options.config });
    // The defaults name no layer, so the plugin would do nothing and not say so.
    if (config.file === null) {
      throw new ConfigError(
        `no better-css-modules.config.* in the working directory ${cwd}; name the config file with the "config" option of the plugin`,
      );
    }
    return createLayerWrapper(config);
  };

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
      // As Vite's own CSS plugin does, take a stylesheet behind a query too: `?inline`,
      // and `?direct` for a <link> in dev. `?raw` and `?url` are JavaScript by now.
      filter: { id: { include: /\.css(?:\?|$)/, exclude: /[?&](?:raw|url)\b/ } },
      async handler(code, id) {
        const wrap = await (wrapper ??= load());
        const stylesheet = id.replace(/(?<=\.css)\?.*$/, "");
        return wrap(code, stylesheet, (file) => this.addWatchFile(file));
      },
    },
  };
}
