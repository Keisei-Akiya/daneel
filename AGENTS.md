## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (Keisei-Akiya/daneel) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

単一コンテキスト（単一パッケージ。ルートの modules（縦割り）、platform、packages、apps/api、apps/web、apps/modal。依存は apps → modules → platform/packages。詳細は docs/directory-structure.md）。ルートの `GLOSSARY.md` を参照する。See `docs/agents/domain.md`.

### Package manager

依存の導入と管理は aube のみ。`bun install` / `npm` / `pnpm` / `yarn` は使わない。ツールは `aube exec <tool>`、スクリプトは `aube run <name>` で実行する。bun は `.ts` スクリプトとテストの実行にだけ使う。他の lockfile は `.gitignore` で除外し、`tooling/check-conventions.ts` が追跡を検出して lint で落とす。

### Deploy

画面は Solid 2.0 の SPA（TanStack Router）、API は Hono の Worker。ビルドとデプロイは `cf` と Vite で、Void は使わない。Node 24 と aube は `mise.toml` で固定する。デプロイは `aube run deploy`（D1 の migration を適用してから `cf deploy`）。
DB は drizzle-orm（`platform/database/client.ts`）、R2 と Workflows は `cloudflare:workers` の `env` から使う。binding は `cloudflare.config.ts` に書く。マイグレーションは `aube exec drizzle-kit generate`。
