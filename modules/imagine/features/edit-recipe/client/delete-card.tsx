import "./styles.css";
import { createSignal, Show } from "solid-js";
import { deleteRecipe } from "./api";

export function RecipeDeleteCard(props: {
  recipeName: string;
  onDeleted: () => void;
  onCancelled: () => void;
}) {
  const [busy, setBusy] = createSignal(false);
  const [cancelled, setCancelled] = createSignal(false);
  const [error, setError] = createSignal("");
  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      await deleteRecipe(props.recipeName);
      props.onDeleted();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "削除できませんでした。");
      setBusy(false);
    }
  };

  return (
    <div class="plugin-result" data-testid="recipe-delete-card">
      <div class="result-head">レシピの削除</div>
      <p>レシピ「{props.recipeName}」を削除します。過去の生成結果は残ります。</p>
      <button
        type="button"
        class="recipe-choice"
        disabled={busy() || cancelled()}
        onClick={() => void remove()}
      >
        {busy() ? "削除中…" : cancelled() ? "削除を取り消しました" : "削除する"}
      </button>
      <button
        type="button"
        class="recipe-choice"
        disabled={busy() || cancelled()}
        onClick={() => {
          setCancelled(true);
          props.onCancelled();
        }}
      >
        キャンセル
      </button>
      <Show when={error()}>
        <span class="result-note" role="alert">
          {error()}
        </span>
      </Show>
    </div>
  );
}
