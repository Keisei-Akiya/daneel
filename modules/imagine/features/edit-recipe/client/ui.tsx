import "./styles.css";
import { createSignal, onSettled, Show, untrack } from "solid-js";
import { readRecipe, updateRecipe } from "./api";
import { toForm, type RecipeForm } from "./form";

export function RecipeEditCard(props: {
  recipeName: string;
  saved: boolean;
  onSaved: (name: string) => void;
}) {
  const recipeName = untrack(() => props.recipeName);
  const [form, setForm] = createSignal<RecipeForm | undefined>(undefined);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const fail = (cause: unknown) => setError(cause instanceof Error ? cause.message : "");

  onSettled(() => {
    if (untrack(() => props.saved)) return;
    void readRecipe(recipeName)
      .then((row) => setForm(toForm(row.name, row.body)))
      .catch(fail);
  });

  const change = (key: keyof RecipeForm, value: string) =>
    setForm((current) => current && { ...current, [key]: value });
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const next = form();
    if (!next) return;
    setBusy(true);
    setError("");
    try {
      await updateRecipe(recipeName, next);
      props.onSaved(next.name);
    } catch (cause) {
      fail(cause);
    }
    setBusy(false);
  };

  return (
    <div class="plugin-result" data-testid="recipe-edit-card">
      <div class="result-head">{recipeName} の編集</div>
      <Show when={props.saved}>
        <span class="result-note">保存しました。</span>
      </Show>
      <Show when={!props.saved && form()}>
        <form class="recipe-edit" onSubmit={submit}>
          <label>
            名前
            <input
              value={form()?.name ?? ""}
              onInput={(e) => change("name", e.currentTarget.value)}
            />
          </label>
          <label>
            説明
            <textarea
              rows={2}
              value={form()?.description ?? ""}
              onInput={(e) => change("description", e.currentTarget.value)}
            />
          </label>
          <label>
            JSON
            <textarea
              class="recipe-json"
              rows={14}
              spellcheck="false"
              value={form()?.json ?? ""}
              onInput={(e) => change("json", e.currentTarget.value)}
            />
          </label>
          <button type="submit" class="recipe-choice" disabled={busy()}>
            {busy() ? "保存中…" : "保存"}
          </button>
        </form>
      </Show>
      <Show when={error()}>
        <span class="result-note" role="alert">
          {error()}
        </span>
      </Show>
    </div>
  );
}
