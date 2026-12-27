# ディレクトリ構造

この文書では、モジュラーモノリスとバーティカルスライスによる配置と、import 境界を説明する。
構成の元は foundation の `docs/directory-structure-skill` ブランチにある `docs/development-architecture/README.md` である。
リポジトリは単一パッケージで、TypeScript のコードはすべてルート直下の `src` に置く。
Python の実行系だけは `apps/modal` に分ける。

## 配置

```text
src/
├── pages/            # 画面の入口。modules の client.ts だけを呼ぶ。
├── routes/           # サーバールートの入口。api の app へ転送する。
├── queues/           # キュー consumer の入口。modules の server.ts だけを呼ぶ。
├── db/               # schema.ts（各 module のテーブルを再エクスポート）と migrations。
├── env.ts            # Void の環境変数定義。
├── apps/
│   └── api/          # Hono の組み立てとミドルウェア。業務判断を置かない。
├── modules/
│   └── <module>/     # 業務上の能力と、そのデータ・不変条件の所有境界。
│       ├── domain.ts       # module 共有の純粋な業務概念。
│       ├── database/       # tables.ts と、この module の SQL（queries.ts）。
│       ├── client.ts       # 他 module と画面へ公開するクライアント側の唯一の入口。
│       ├── server.ts       # 他 module、api、queues へ公開する server 側の入口。
│       ├── features/<operation>/
│       │   ├── contract.ts # ブラウザ安全な入出力の型。
│       │   ├── client/     # ui.tsx と固有 CSS、純粋な state.ts、接続用の store.ts / api.ts。
│       │   ├── server/     # rules.ts、persistence.ts、handler.ts、route.ts。
│       │   └── tests/      # この feature のテスト。
│       └── tests/          # module 共有のテスト。
├── platform/         # 業務を持たない横断基盤。database（共通カラム）、modal（Modal 呼び出し）、ui（共通レイアウト、テーマ）。
├── packages/
│   └── contracts/    # 複数の境界で共有するブラウザ安全な契約。
└── scripts/          # 開発用の検査スクリプト。
apps/
└── modal/            # Python の実行系。aube のワークスペースの外で modal deploy により管理する。
```

現在の module は `artifact`、`imagine`、`job`、`plugin`、`thread` である。
`pages`、`routes`、`queues`、`db`、`env.ts` は Void が `src` 直下の規約位置から読むため、`apps/web` には分けず `src` に残す。
`apps/api` は旧 BFF の置き換えで、BFF は廃止した。
認証やトークンの扱いなど横断処理は `apps/api/middleware` に置く。

## foundation の案から変えた点

`database/queries.ts` を module 共有の層として足した。
`jobs` の読み書きを複数の feature が使うため、feature 間の import を避ける目的である。
migration は `void db generate` が単一ディレクトリに出すため、module ごとには分けず `src/db/migrations` に置く。
`chat` は `thread` に統合した。

## import 境界

境界は dependency-cruiser で検査する。
規則は [`.dependency-cruiser.ts`](../.dependency-cruiser.ts) に、検査の確認は `test/scripts/dependency-boundaries.test.ts` にある。
矢印にない import はすべて違反である。

- 実行時 import の循環を禁止する。型だけの参照は循環判定から外す。
- 画面の組み合わせは `pages` が行う。共通の枠は `pages/layout.tsx` が module の公開口と `platform/ui` を組み合わせる。
- 設定は機能ではなく画面である。各項目は持ち主（module か `platform/ui`）に置き、`pages/settings.tsx` が並べる。
- Thread の状態は `conversation/client/store.ts` のストアが持つ。Void はページを layout より先に生成するため、context では渡せない。書き換えはブラウザの `onMount` とイベントだけで、サーバーでは初期値のままにする。
- 共通の画面枠・ドロワー・テーマは `platform/ui`、機能固有の表示・CSS・保存キーは feature に置く。
- module は他 module の `server.ts` と `client.ts` だけを import できる。
- 画面の実装は feature の `client/ui.tsx` に置く。`.tsx` は `.tsx` とモジュール直下の `client.ts` からだけ import できる。
- feature は同じ module の別 feature を import できない。
- `domain.ts` と `contract.ts` は、自 module の feature、database、client、server を import できない。
- `client/` は `server/` と `database/` を import できない。`client/api.ts` だけが `apps/api/app` の型を import できる。
- `server/` は `client/` を import できない。
- `server/` 内は `rules.ts` → `persistence.ts` → `handler.ts` → `route.ts` の順に下から上へ import できない。
- `platform` は `modules` と `apps` を import できない。
- `packages` は `modules`、`platform`、`apps` を import できない。
- `modules` は `apps` を import できない。ただし `client/api.ts` と `tests/` は除く。
- テーブル定義は、その module と `src/db/schema.ts` だけが import できる。
- `pages` は `client.ts` だけを、`routes`、`queues`、`apps/api` は `server.ts` だけを import できる。

加えて Oxlint が、`src` での親ディレクトリへの相対参照（`../`）を禁止する。
`./` は許可する。
`@/` は `src/` を指す alias で、`tsconfig.json` と `vite.config.ts` に設定する。
`src/**/tests/**` は Workers 向けの制約（`bun:test`、`Bun`、`fetch` の禁止）の対象外である。

## 設定と CI

CI は [`ci.yml`](../.github/workflows/ci.yml) で `aube run lint` を実行する。
Workers 互換性検査は同じ CI 内の別ステップ `bun src/scripts/test-workers-compat.ts` である。
Python は `apps/modal` で `ruff`、`ty`、`pytest` を実行する。

## Void の規約

ルートの `void.config.ts` で `sourceDir: "src"` を指定する。
`pages`、`routes`、`db` は `src` の下に置き、ルートに同名のディレクトリを残さない。
残すとビルドが二重になり失敗する。

- `src/pages`: 画面。ファイルパスがそのまま URL になる。
- `src/routes`: サーバールート。`src/routes/api/[...path].ts` は全リクエストを `apps/api` の app に転送する。
- `src/db`: `schema.ts` が各 module の `database/tables.ts` を再エクスポートする。`@schema` は `src/db/schema.ts` から解決される。
- `src/queues`: キュー consumer。
