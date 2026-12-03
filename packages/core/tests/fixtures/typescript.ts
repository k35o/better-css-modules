import fs from "node:fs/promises";
import path from "node:path";

const CORE = path.resolve(import.meta.dirname, "../..");

export const CONTENT_MAPPER = { package: "@better-css-modules/core", extensions: [".module.css"] };

export async function useContentMapper(dir: string): Promise<void> {
  const file = path.join(dir, "tsconfig.json");
  const text = await fs.readFile(file, "utf-8").catch(() => null);
  let tsconfig: Record<string, unknown> | null = {
    compilerOptions: { module: "preserve", target: "esnext", jsx: "preserve", strict: true },
  };
  if (text !== null) {
    try {
      tsconfig = JSON.parse(text);
    } catch {
      tsconfig = null;
    }
  }
  if (tsconfig !== null) {
    await fs.writeFile(file, JSON.stringify({ ...tsconfig, contentMappers: [CONTENT_MAPPER] }));
  }
  await fs.mkdir(path.join(dir, "node_modules/@better-css-modules"), { recursive: true });
  await fs.symlink(CORE, path.join(dir, "node_modules/@better-css-modules/core"), "dir");
}
