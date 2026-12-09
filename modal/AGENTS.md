# modal/ の規約

## 型定義

- データの型は Pydantic v2 の `BaseModel` で定義する。
- 型は `app/schemes/` に置く。他のディレクトリに `BaseModel` を定義しない。
- `TypedDict` / `NamedTuple` / `dataclass` は使わない。
- 外部データ（Volume 上の workflow JSON・slots、ComfyUI の応答）は `model_validate` で検証する。
- `Protocol` はインターフェースでありデータ型ではないため対象外。利用側に置いてよい。
- 安全制約（`class_type` 許可リスト、PNG シグネチャ、8MiB 上限、画像数上限、workflow 名の正規表現）はコード側に残す。データで緩めない。

## 依存の向き

- `app/schemes/` は他層（core / services / clients）を import しない。
- core / services / clients が型を使うときは `app.schemes` から import する。

## 機械的な強制

- ruff `banned-api`: TypedDict / NamedTuple / dataclass を禁止する。
- import-linter: 層の依存方向を検査する。
- `test/test_architecture.py`: `schemes/` 外の `BaseModel` を AST で検出する。
- 確認コマンドは `uv run ruff check`、`uv run lint-imports`、`uv run pytest -q`。

## 命名

- 画像スロットや workflow 名は汎用名（`image_1` など）にする。個別用途の名前を固定しない。
- 定数は `constants.py` に集約せず、使う場所の近くに置く。共有値と環境依存値だけ切り出す。
