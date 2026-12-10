## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (Keisei-Akiya/daneel) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Multi-context (単一パッケージ。src/frontend, src/bff, src/api, src/shared。依存は frontend → bff → api → shared). Root `GLOSSARY-MAP.md` points to per-context `GLOSSARY.md`. See `docs/agents/domain.md`.

### Package manager

依存の導入と管理は aube のみ（lockfile は `aube-lock.yaml`）。`bun install` / `npm` / `pnpm` / `yarn` は使わない。ツールは `aube exec <tool>`、スクリプトは `aube run <name>` で実行する。bun は `.ts` スクリプトとテストの実行にだけ使う。他の lockfile は `.gitignore` で除外し、`src/scripts/check-conventions.ts` が追跡を検出して lint で落とす。

### Deploy

デプロイとビルド基盤は Void。ルートで `void deploy`。Node 24 と aube は `mise.toml` で固定。アプリのデプロイの入口は `void deploy` に一本化する（Void は内部で cf を使う）。アプリ以外の基盤側（Access、DNS、Tunnel などの設定）は `cf` を直接、通常どおり使う。
SDK は `void/db`（スキーマは `src/db/schema.ts`、import は `@schema`）、`void/kv`、`void/env`（`void/env`は未使用のため env.ts なし）。マイグレーションは `void db generate`。
