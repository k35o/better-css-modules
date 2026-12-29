import { it, expect } from "vite-plus/test";
import * as entry from "../src/index.js";

it("exports only the public API from the main entry", () => {
  expect(Object.keys(entry)).toEqual(["defineConfig"]);
});
