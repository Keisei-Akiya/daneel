# ADR 0022: 画像生成機能（Imagine）の導入と、レシピのデータ化

- Status: Proposed
- Date: 2026-12-02

## Context

- Imagine のコードは、汎用的にする。
- 具体的な画像生成のやり方は、データ（レシピ）に依存させる。
  データに依存させる目的は、コードの汎用化である。
  やり方ごとにコードを書かず、1 つの実行の口で任意のレシピを扱えるようにする。

## Decision

- Daneel に画像生成機能（Imagine）を入れる。
  プロダクト名は「Daneel Imagine」とする。
- 画像生成の実行は Modal（GPU）で行う。
  Worker は、ジョブの受付、状態管理、成果物の参照だけを持つ。
  Python の実行系は、リポジトリ直下の `modal/` に置き、aube のワークスペースの外で `modal deploy` により別に管理する。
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
  スキーマは `apps/frontend/db/schema.ts` に追加する。
- 構成は ADR 0015 に従う。
  画面は `frontend`、API は `bff`、ドメインは `backend`、型は `contracts` に置く。

## Consequences

- ADR 0002 の前提「重い処理がない」に対し、GPU を使う処理は Modal に出す。
  Worker の CPU 時間はネットワーク待ちを数えないため、Modal の呼び出し待ちは ADR 0002 の判断と矛盾しない。
  ADR 0002 の「前提」への追記は、別の変更で行う。
- ADR 0006（単一 Worker）は変えない。
  Imagine のルートとジョブ処理は、既存の Worker に同居させる。
- 未確認: Void の `queues/` を TanStack Solid Start のプロジェクトで使えるか。
  ジョブの非同期化の方法は、確認してから別の ADR で決める。
- Mastra のワークフロー（別 PR で提案中）との関係は、この ADR では決めない。
