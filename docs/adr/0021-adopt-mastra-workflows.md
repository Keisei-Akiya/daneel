# 0021: エージェントワークフローと AI クライアントに Mastra を使う

Status: Accepted (2026-11-30)

## 決定

- TypeScript でエージェントワークフローを実装し、AI クライアントとしても使うため、Mastra を使う。
- `apps/backend` の直接依存として `@mastra/core@1.86.0` を追加する。

## 理由

- ユーザーは、ワークフローだけでなく AI クライアントとしても使うこと、およびワークフローを単なるワークフローではなくエージェントワークフローとして扱うことを前提に、Mastra を使うことを選んだ。

## 補足（調査）

- Mastra のドキュメントでは、`createStep` で手順を定義し、`createWorkflow` でワークフローを構成する。
- Node 24 での smoke は、この PR とは別に予備調査として実施した。PR には smoke 用のワークフロー、スクリプト、アプリケーションコード、テストを含めない。
- Node での予備確認は Void ランタイムでの動作を検証するものではない。Void ランタイムとの互換性は未確認。
- Mastra の `Agent` に `provider/model` 形式でモデルを指定すると、複数プロバイダの LLM を共通の API で呼べる。Agent は単体でも、ワークフローの一部としても使える。

## 根拠

「Steps are the building blocks of workflows.」
(https://mastra.ai/docs/workflows/overview)

「Agents use LLMs and tools to solve open-ended tasks.」
「Use agents directly or compose them into workflows or multi-agent systems.」
(https://mastra.ai/docs/agents/overview)

「giving you access to 9349 models from 315 providers through a single API.」
(https://mastra.ai/models)

## 影響

- `apps/backend` から Mastra のワークフロー API を利用できる。
- Void ランタイムで利用する場合は、互換性を別途確認する必要がある。
