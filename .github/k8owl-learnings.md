# k8owl learnings

レビューのやり取りから蓄積された、このリポジトリ固有の方針メモ。

- 2026-12-18 (#68): CODEOWNERS in this repo is deliberately narrow (CI definitions, `.claude/`, `scripts/`, package.json, tsconfig, vite config). It works as a merge-screen flag, and the owner reviews all other config changes by hand. Don't suggest adding more config files such as `pnpm-workspace.yaml` or `.vite-hooks/`.
