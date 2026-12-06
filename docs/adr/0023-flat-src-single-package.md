# 0023: 単一パッケージのフラット構成（src/{frontend,bff,api,shared}）

Status: Accepted (2026-12-06)

## 背景

- ADR 0015 は、`apps/` と `packages/` に分けた複数パッケージの構成にした。
- ユーザーの意図は、frontend、bff、api をディレクトリで分けることだった。
  複数パッケージにするつもりはなかった。
- Void は `sourceDir` 配下の `pages`、`routes`、`db` を固定名で探す。
  そのため Void アプリを `apps/frontend` に置くと、DB を使わない frontend の下に `db/` が必要になった。

## 決定

- Void アプリをリポジトリ直下に置き、`apps/` と `packages/` と workspace 設定をなくす。
- `void.config.ts` で `sourceDir: "src"` を指定する。
- `src` の下を次のとおり分ける。

```
src/
  pages/ routes/ db/ components/   Void の規約。薄く保つ。
  frontend/domains/                画面とブラウザ側の機能。
  frontend/shared/                 frontend 専用の共有部品（icon, lib, logging, ui）。
  bff/domains/                     画面向けの API を組み立てる層。
  api/domains/, api/workflows/     ドメイン処理とワークフロー。
  shared/                          全体の共有コード（contracts）。
```

- ドメインの層（`cores`、`services`、`primitives`、`ui`、`clients.ts`、`routes.ts`、`repositories.ts`）の名前は変えない。
- frontend 専用の共有部品は `src/frontend/shared` に置く。frontend 以外でも使うものだけ `src/shared` に置く。
- 内部の import は `@/` alias（`src/` を指す）を使う。

## 結果

- `aube ci`、`aube run lint`、`sh scripts/test-workers-compat.sh`、`aube run build` が通った。
- 「frontend は api と db を import しない」ルールの lint 化は、この ADR の範囲外とした。
