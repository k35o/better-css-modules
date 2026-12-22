import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    // .changeset/ (ledger.yaml, changelogs) is generated and owned by pnpm,
    // so our formatting rules must not apply to it
    ignorePatterns: ["**/CHANGELOG.md", ".changeset"],
  },
  // Without a lint field, oxlint takes the config of a parent directory: in a
  // worktree under .claude/worktrees, that of the main checkout.
  lint: {},
  staged: {
    "*.{js,mjs,cjs,ts,mts,tsx,css,json,yaml,yml,md}": "vp check --fix",
  },
});
