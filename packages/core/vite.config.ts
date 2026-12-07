import { dts } from "../../scripts/dts.ts";
import { defineConfig } from "vite-plus";

export default defineConfig({
  run: {
    tasks: {
      build: {
        command: "vp pack",
        cache: {
          input: [{ auto: true }, "!dist/**", "!node_modules/**"],
        },
      },
      test: {
        command: "vp test",
        // A test typechecks the built declarations.
        dependsOn: ["build"],
        cache: false,
      },
    },
  },
  pack: {
    entry: {
      index: "src/index.ts",
      internal: "src/internal.ts",
      mapper: "src/mapper.ts",
    },
    dts,
    format: ["esm"],
  },
  test: {},
});
