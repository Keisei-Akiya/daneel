# ディレクトリ構造

この文書では、モジュラーモノリスとバーティカルスライスによる配置と、import 境界を説明する。
構成の元は foundation の `docs/directory-structure-skill` ブランチにある `docs/development-architecture/README.md` である。
リポジトリは単一パッケージで、TypeScript のコードはルート直下に置く。
Python の実行系は `apps/modal` に分ける。

## 配置

```text
apps/
├── api/              # Worker の組み立て。app.ts、main.ts、workflow.ts、middleware、schema.ts。業務判断を置かない。
├── web/              # SPA の組み立て。ルーター、共通の枠（layout.tsx）、routes。
└── modal/            # Python の実行系。aube のワークスペースの外で modal deploy により管理する。
modules/
└── <module>/         # 業務上の能力と、そのデータ・不変条件の所有境界。
    ├── domain.ts     # module 共有の純粋な業務概念。
    ├── database/     # tables.ts と、この module の SQL（queries.ts）。
    ├── client.ts     # 他 module と apps/web へ公開する入口。
    ├── server.ts     # 他 module と apps/api へ公開する入口。
    ├── features/<operation>/
    │   ├── contract.ts
    │   ├── client/   # ui.tsx と固有 CSS、純粋な state.ts、接続用の store.ts / api.ts。
    │   ├── server/   # rules.ts、persistence.ts、handler.ts、route.ts。
    │   └── tests/
    ├── proof/        # この module の法則（Lean）。
    └── tests/
platform/             # 業務を持たない横断基盤。database（接続、共通カラム、migrations）、modal、ui、config（env の型）。認可の法則は authorization/proof。
packages/contracts/   # 複数の境界で共有するブラウザ安全な契約。
tooling/              # 検査とデプロイのスクリプト。
```

現在の module は `artifact`、`imagine`、`job`、`plugin`、`thread` である。
`apps/api` は旧 BFF の置き換えで、BFF は廃止した。
認証やトークンの扱いなど横断処理は `apps/api/middleware` に置く。
利用者の認証は Cloudflare Access が行う。

## foundation の案から変えた点

`database/queries.ts` を module 共有の層として足した。
`jobs` の読み書きを複数の feature が使うため、feature 間の import を避ける目的である。
migration は drizzle-kit が単一ディレクトリに出すため、module ごとには分けず `platform/database/migrations` に置く。
`chat` は `thread` に統合した。

## import 境界

境界は dependency-cruiser で検査する。
規則は [`.dependency-cruiser.ts`](../.dependency-cruiser.ts) に、検査の確認は `test/scripts/dependency-boundaries.test.ts` にある。
矢印にない import はすべて違反である。

- 実行時 import の循環を禁止する。型だけの参照は循環判定から外す。
- 画面の組み合わせは `apps/web` が行う。共通の枠は `apps/web/src/layout.tsx` が module の公開口と `platform/ui` を組み合わせる。
- 設定は機能ではなく画面である。各項目は持ち主（module か `platform/ui`）に置き、`apps/web/src/routes/settings.tsx` が並べる。
- Thread の状態は `conversation/client/store.ts` の signal が持つ。SPA なのでモジュール直下に置ける。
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
- テーブル定義は、その module と `apps/api/schema.ts` だけが import できる。
- `apps/web` は `client.ts` だけを、`apps/api` は `server.ts` だけを import できる。

加えて Oxlint が、コードでの親ディレクトリへの相対参照（`../`）を禁止する。
`./` は許可する。
`@/` はリポジトリのルートを指す alias で、`tsconfig.json` と `vite.config.ts` に設定する。
`**/tests/**` は Workers 向けの制約（`bun:test`、`Bun`、`fetch` の禁止）の対象外である。

## 設定と CI

CI は [`ci.yml`](../.github/workflows/ci.yml) で `aube run lint` を実行する。
Workers 互換性検査は同じ CI 内の別ステップ `bun tooling/test-workers-compat.ts` である。
Lean の法則は各 `proof/` に置き、ルートの `lakefile.toml` に登録する。`lake build` でまとめて検査する。
Python は `apps/modal` で `ruff`、`ty`、`pytest` を実行する。

## ビルドとデプロイ

- `aube run dev`: ローカル D1 に migration を適用して Vite を起動する。
- `aube run build`: SPA と Worker を `.cloudflare/output` に出す。
- `aube run deploy`: 本番 D1 に未適用の migration を適用してから `cf deploy` する。
- Workers Builds の deploy command は、本番が `pnpm run deploy`、本番以外のブランチが `pnpm run preview` である。
- `pnpm run preview` は `daneel` の Worker Preview を作る。URL は `<ブランチ名>-daneel.keisei-akiya.workers.dev` である。D1 と R2 は本番と別で、`cloudflare.config.ts` の `isPreview` で切り替える。定義は `platform/config/environments.ts` にある。
- Workflow は Preview ごとに分かれないため、プレビュー用の生成は別の Worker `daneel-preview` が受け持つ。`pnpm run preview` がこの Worker もデプロイする。この Worker は1つだけなので、生成の処理は最後に push したブランチのコードで動く。Cloudflare が Preview ごとの Workflow に対応したら、この Worker を消す。
- Modal のプレビューは `apps/modal` で `uv run modal deploy --name daneel-exec-preview -m app.main` を実行して作る。Workers Builds は Modal をデプロイしないので、Modal を変えた PR では手で実行する。
- 順番は、テスト、プレビューでの確認、マージである。
- 依存の override は、pnpm でも読めるように `package.json` の `pnpm.overrides` に書く。
