# ディレクトリ構造

この文書では、ドメイン単位の配置と import 境界を説明する。
リポジトリは単一パッケージで、コードはすべてルート直下の `src` に置く。

## 配置

`src/frontend` は画面とブラウザ側の機能を置く。
`src/frontend/domains` の下に `thread`、`job`、`plugin`、`imagine` の4ドメインを置く。

`src/bff` は、API の呼び出しに使う JWT をブラウザに渡さないために置く。
BFF がサーバー側で JWT を扱い、ブラウザに代わって API を呼ぶ設計とする。
`src/bff/domains` の下に、frontend と同じ4ドメインを置く。
`src/api` はドメイン処理とワークフローを置き、同じ4ドメインの枠を持つ。

`src/shared` は全体で共有するコードを置く。
契約・型は `src/shared/contracts` に置く。
frontend 専用の共有部品（`icon`、`lib`、`logging`、`ui`）は `src/frontend/shared` に置く。
`infra` はインフラ構成を置く。

各ドメインの層は次の責務を持つ。
`cores` は純粋なドメインロジックを置く。
`services` はユースケースや処理の組み立てを置く。
`primitives` はフロントエンドで状態を管理する低水準の部品を置く。
`ui` はドメイン固有の画面部品を置く。
`clients.ts` は3層すべてにあり、外部との I/O を担う。
BFF/API 側では `routes.ts` が HTTP ルート、`repositories.ts` が永続化境界を担う。

層に対応する名前付き `.ts` ファイルは、すでに空のスケルトンとして存在する。
`.gitkeep` は、ほかにファイルがなく空になるディレクトリを Git で保持するために置く。

## import 境界

以下は同一ドメイン内で禁止する import の辺である。
この8行が Oxlint に設定された全ての層境界であり、ルールは同じドメインにだけ適用する。

- `frontend`: `cores` → `ui`、`primitives`、`services`、`clients.ts`。
- `frontend`: `services` → `ui`、`primitives`。
- `frontend`: `primitives` → `ui`。
- `frontend`: `clients.ts` → `ui`、`primitives`、`services`。
- `bff` and `api`: `cores` → `routes.ts`、`services`、`repositories.ts`、`clients.ts`。
- `bff` and `api`: `services` → `routes.ts`。
- `bff` and `api`: `repositories.ts` → `routes.ts`、`services`。
- `bff` and `api`: `clients.ts` → `routes.ts`、`services`。

同一ドメインの残りの組み合わせ、ドメイン間、層間には、この層境界による制限を設けない。
ただし `src` では、層を問わず親ディレクトリへの相対参照を禁止する。
`./` は許可するが、`../` や `./sub/../../` のようにパス中に親移動を含む指定は禁止する。
設定済みの `@/` alias がある箇所では、それを使う。

これらの Oxlint ルールは import の解決結果ではなく、import specifier の文字列に対して判定する。
そのため alias が実際にどこへ解決されるかを解析して境界を推測する仕組みではない。
`routeTree.gen.ts` は生成ファイルとして対象外であり、`src` の外も対象外である。

## 設定と CI

ルールの詳細は [`.oxlintrc.json`](../.oxlintrc.json) を参照する。
CI は [`ci.yml`](../.github/workflows/ci.yml) で `aube run lint` を実行する。
Workers 互換性検査は同じ CI 内の別ステップ `bun src/scripts/test-workers-compat.ts` であり、Oxlint の層境界とは別の検査である。

## Void の規約

ルートの `void.config.ts` で `sourceDir: "src"` を指定する。
`pages`、`routes`、`db`、`components` は `src` の下に置き、ルートに同名のディレクトリを残さない。
残すとビルドが二重になり失敗する。

- `src/pages`: 画面。ファイルパスがそのまま URL になる。
- `src/routes`: サーバールート。`src/routes/api/[...path].ts` は全リクエストを BFF に転送し、GET、POST、PUT、PATCH、DELETE を export する。
- `src/db`: マイグレーションと共通カラム。テーブル定義は各ドメインの `schema.ts` に置き、`src/db/schema.ts` が再エクスポートする。`@schema` は `src/db/schema.ts` から解決される。
- `src/shared`: 全体の共有コード。
- `@/` は `src/` を指す alias で、`tsconfig.json` と `vite.config.ts` に設定する。

`pages` と `routes` は入口だけにして、実処理は `src/frontend`、`src/bff`、`src/api` の関数を呼ぶ。
依存の向きは `pages` → `frontend`、`routes` → `bff` → `api` → `shared` の一方向とする。
