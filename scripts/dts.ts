import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

// vite-plus picks tsgo only when it finds TypeScript 7.0 and otherwise
// reaches for the TypeScript 6 API, which 7.1 does not have.
const typescript = pathToFileURL(createRequire(import.meta.url).resolve("typescript/package.json"));
const { default: getExePath } = await import(new URL("lib/getExePath.js", typescript).href);

export const dts = { generator: "tsgo", tsgo: { path: getExePath() } } as const;
