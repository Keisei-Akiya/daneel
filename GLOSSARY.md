# Glossary

Daneel のドメイン語。
コード、Issue、ADR、会話では、ここにある語を使う。

## Thread

1 つの会話。
Message の並びを持つ。
ID は UUIDv7。
名前は変えられる。変えていないときは、最初の user の Message を名前にする。
画面や日本語 UI では「チャット」と呼んでよい。

_避ける語_: Conversation、Session（認証セッション、ADR 0009・0019 と衝突する）。
将来の分岐は Branch と呼ぶ。Thread とは呼ばない。

## Message

Thread の中の 1 回の発言。
送り手（`user` または `assistant`）と内容を持つ。
assistant の Message は、Job の結果として生まれる。

## Job

非同期に実行される 1 件の処理。
`id`（UUIDv7）、`kind`、`status`（pending、running、done、failed）、結果への参照を持つ。
返信の生成も、画像生成も Job である。
返信のチャンクのストリーミングは、Job の外で行う。

## Artifact

Job が生成したファイル全般。
画像に限らない。将来は音声、動画、テキストも入る。
画像は R2 に置く（ADR 0022）。
完了した Job の Artifact は削除できる。
削除した Artifact は戻らない。

## Plugin

データで定義する拡張。
エージェントスキルに近い形を取る。
画像生成は Plugin ではなく、Recipe である。

## Imagine

画像生成のドメイン。
プロダクト名は「Daneel Imagine」（ADR 0022）。
Thread の中から呼ばれる。Imagine は Thread を知らない。

## Recipe

具体的な画像生成のやり方を表すデータ。
ワークフロー定義、プロンプトの雛形、入力スロットの定義、UI の定義からなる（ADR 0022）。

## Ingredient

Recipe の入力スロットに入る画像。
入力側の素材で、画像だけを指す。
役割（`role`）を持つ。

## Prompt

Recipe の雛形に入るテキスト。
Recipe を構成する要素の 1 つ。

## 関係

- Thread は Message を持つ。
- Thread から Imagine を呼ぶ。画像生成の依頼は user の Message として残り、結果は Artifact を参照する assistant の Message になる。
- Imagine は Job を作る。
- Job の結果は Artifact を参照する。
- 依存は `thread → imagine → job` と `thread → job` の一方向で、`imagine` は `thread` を import しない。
- 画像生成の履歴は、`kind` で絞った Job の一覧に Artifact を添えた表示で、語ではない。
