# Issue delivery

Issue の進行を Temporal の Workflow で管理する。
構成は `algernon` の `tooling/issue-delivery` を元にしている。

## 起動

サーバーは、このマシンの `~/repo/temporal` が systemd の `temporal.service` として常駐させる。
起動するのは Worker だけでよい。

```sh
aube run issue:delivery:worker
```

常駐サーバーが無いマシンでは、先に `aube run issue:delivery:server` を起動する。

接続先は `TEMPORAL_ADDRESS`（既定は `localhost:7233`）で変える。
Worker は main の作業ツリーから起動する。
削除対象の作業ツリーから起動すると、自分の置き場所が消える。

## 操作

```sh
aube run issue:delivery start <issue>
aube run issue:delivery status <issue>
aube run issue:delivery submit <issue> <event.json>
```

`status` の `next` に、次に送るイベントが表示される。
GitHub への書き込みは操作者が行う。

## cleanup

`final-checked` を送ると `cleanup` に進み、Worker がローカルの `main` を更新して `wt remove` を実行する。
作業ツリーとブランチが消えると `complete` になる。

未コミットの変更や PR に無いコミットがある場合は消さない。
理由は `status` の `cleanupError` に出る。
解消してから次のイベントを送ると再試行する。

```json
{ "kind": "cleanup-retry", "phase": "cleanup", "round": 1 }
```

`round` は `status` の値を使う。
