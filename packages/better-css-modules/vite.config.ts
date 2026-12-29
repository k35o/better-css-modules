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
        // The tests run the built bin and typecheck the built declarations.
        dependsOn: ["build"],
        cache: false,
      },
    },
  },
  pack: {
    entry: {
      index: "src/index.ts",
      cli: "src/cli.ts",
      internal: "src/internal.ts",
      mapper: "src/mapper.ts",
    },
    dts: true,
    format: ["esm"],
  },
  test: {},
});
