# Imagine（画像生成）の設計

- Status: Proposed（2026-12-02）

## 背景

- Imagine のコードは、汎用的にする。
- 具体的な画像生成のやり方は、データ（レシピ）に依存させる。
  データに依存させる目的は、コードの汎用化である。
  やり方ごとにコードを書かず、1 つの実行の口で任意のレシピを扱えるようにする。

## 設計

- Daneel に画像生成機能（Imagine）を入れる。
  プロダクト名は「Daneel Imagine」とする。
- 画像生成の実行は Modal（GPU）で行う。
  Worker は JSON の `{workflow}` を `MODAL_URL` に設定した URL へ Bearer 認証付きで POST し、PNG を受け取る。
  認証には Modal Proxy Token を使い、Worker は環境変数 `MODAL_TOKEN` を Authorization ヘッダーに設定する。
  Worker はジョブの受付、状態管理、成果物の参照だけを持つ。
  Python の実行系は、`apps/modal/` に置き、aube のワークスペースの外で `modal deploy` により別に管理する。
- 具体的な画像生成のやり方は、「レシピ」というデータとして与える。
  レシピは、ワークフロー定義、プロンプトの雛形、入力スロットの定義、UI の定義からなる。
  コードは、レシピを検証して実行する汎用の口だけを持つ。
- レシピの保存先は D1 と R2 とする。
  コードのデプロイと独立して、レシピを変更できるようにする。
- 汎用性を確かめる例として、最小のレシピ（1 ノードのテキストから画像への生成）を fixture とテストに使う。
- 実行できるワークフローのノードは、許可リストで制限する。
  レシピにコードを含めることは許さない。
- Generative UI の出力は、スキーマで検証した JSON に限る。
  UI を任意のコードとして生成させない。
- Job（ジョブ）は Imagine に属さない、独立したドメインとする。
  画像生成も、チャットの返信生成も Job である。
  Job は `id`（UUIDv7）、`kind`、`status`（pending、running、done、failed）、結果への参照を持つ。
  返信のチャンクのストリーミングは、Job の外で行う。
- 成果物（Artifact）は、Job が生成したファイル全般とする。画像に限らない。
  成果物の画像は R2 に置く。
- 画像生成は、Thread（1 つの会話）の中から頼む。
  Thread が Imagine を呼び、Imagine は Thread を知らない。
  依存は `thread → imagine → job` と `thread → job` の一方向とする。
- ドメイン語は、リポジトリ直下の `GLOSSARY.md` に従う。
- ジョブの状態は D1 に置く。
  スキーマは `apps/api/schema.ts` に追加する。
- 構成は [directory-structure.md](directory-structure.md) に従う。

## 既存の ADR との関係

- [tech-stack.md](tech-stack.md) の Workers の前提「重い処理がない」に対し、GPU を使う処理は Modal に出す。
  Worker の CPU 時間はネットワーク待ちを数えないため、Modal の呼び出し待ちは Workers の判断と矛盾しない。
  tech-stack.md の「重い処理がない」前提への追記は、別の変更で行う。
- 単一 Worker 構成（[tech-stack.md](tech-stack.md)）は変えない。
  Imagine のルートとジョブ処理は、既存の Worker に同居させる。
- ジョブの非同期化は Cloudflare Workflows を使う。
  - Workflow は `apps/api/workflow.ts`、binding は `cloudflare.config.ts` に書き、開始は `env.GENERATE.create({ id: jobId, params: { jobId } })` で行う。
  - 段は、Modal への予約、10秒ごとの確認（最大90回）、結果の記録である。画像は確認の段で R2 に保存する。R2 に結果があれば予約しない。
  - Modal の受け口は `{workflow}` に 202 と `callId` を返す。`{callId}` には、生成中は 202、完了なら PNG を返す。応答を待ち続けないので、接続の時間切れが起きない。
  - 一時的な失敗は段ごとに5回まで再実行する。確認の再実行では生成し直さない。使い切ったら `jobs.status` を `failed` にする。
  - consumer はジョブ ID だけを受け取り、状態は D1 から読む。
  - TanStack Solid Start との併用は公式に記載がない。実際の送受信の確認は #25 の実装で行う。
- Mastra のワークフロー（別 PR で提案中）との関係は、この文書では決めない。

## Recipe の保存と編集経路

- 正の保存先は D1 の `recipes` テーブル（`name` 一意、`body` に検証済み JSON）とする。
- 保存と更新は `saveRecipe` だけを通し、`Recipe` スキーマの検証に失敗した入力は保存しない。
- Recipe は JSON ファイルをアップロードして登録する。設定画面から `PUT /api/recipes` に送り、`saveRecipe` で保存する。
- 同じ `name` を送ると上書きする。公開リポジトリに Recipe の中身は置かない。
- 取り込みはコードのデプロイと独立している。
- `/api/recipes` は Access のみで守る。

## 生成の流れと入力

- 画面は、画像生成の依頼 → レシピを選ぶカード → そのレシピのカード（画像の入力と「生成」）→ 結果の画像、の順に進む。
- `POST /api/jobs` は multipart で `recipeName`、`text`、スロット名ごとの PNG を受ける。
- 入力画像は R2 に置き、Job の `input` にはキーだけを持つ。D1 の 1 行に画像は入らないためである。
- プロンプトは `promptTemplate` と依頼の本文を改行でつなぐ。seed は Job の作成時に決める。
- `comfy_workflow` のグラフはレシピが持つ。`<PROMPT>` と `<SEED>` を 1 つずつ置く。
- すべての `LoadImage` は `<...>` の形のプレースホルダを持ち、ノード id の小さい順にスロット名順の画像が入る。
- 使えるノードは `apps/modal/app/domains/workflow/schemes.py` の許可リストで制限する。使うモデルはレシピの `models` に宣言し、提供元、40桁のrevision SHA、repo内のsafetensorsパス、ComfyUIフォルダを指定する。daneel は宣言を検証し、Volume にないファイルだけを取得する。

## 認可の前提

- Worker 全体は Cloudflare Access の裏に置く（方針 A）。`/api/session` と `/api/chat` は Access のみで守る。
- `/api/artifacts/*` の読み取りは Access のみで守る。書き込みは Access に加えて Bearer トークンを要求する。
- Access を外す変更は、`/api/session` と `/api/chat` に別の認可を足してから行う。
