import "./styles.css";
import { createSignal, onSettled, Show, untrack } from "solid-js";
import { readRecipe, storeRecipe } from "./api";
import { emptyForm, fromFile, toForm, type RecipeForm } from "./form";

export function RecipeEditCard(props: {
  recipeName: string | null;
  saved: boolean;
  onSaved: (name: string) => void;
  onDelete: (name: string) => void;
}) {
  const recipeName = untrack(() => props.recipeName);
  const [form, setForm] = createSignal<RecipeForm | undefined>(undefined);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const fail = (cause: unknown) => setError(cause instanceof Error ? cause.message : "");

  onSettled(() => {
    if (untrack(() => props.saved)) return;
    if (recipeName === null) {
      setForm(emptyForm());
      return;
    }
    void readRecipe(recipeName)
      .then((row) => setForm(toForm(row.name, row.body)))
      .catch(fail);
  });

  const change = (key: keyof RecipeForm, value: string) =>
    setForm((current) => current && { ...current, [key]: value });
  const load = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    const current = form();
    if (!file || !current) return;
    const next = fromFile(current, await file.text(), recipeName !== null);
    input.value = "";
    setError(next ? "" : "JSON の形式が崩れています。");
    if (next) setForm(next);
  };
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const next = form();
    if (!next) return;
    setBusy(true);
    setError("");
    try {
      await storeRecipe(recipeName, next);
      props.onSaved(next.name);
    } catch (cause) {
      fail(cause);
    }
    setBusy(false);
  };

  return (
    <div class="plugin-result" data-testid="recipe-edit-card">
      <div class="result-head">
        {recipeName === null ? "レシピの新規登録" : `${recipeName} の編集`}
      </div>
      <Show when={props.saved}>
        <span class="result-note">保存しました。</span>
      </Show>
      <Show when={!props.saved && form()}>
        <form class="recipe-edit" onSubmit={submit}>
          <label>
            {recipeName === null ? "ファイルから読み込む" : "ファイルで置き換える"}
            <input
              type="file"
              accept="application/json,.json"
              onChange={(e) => void load(e.currentTarget)}
            />
          </label>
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
          <Show when={recipeName !== null}>
            <button
              type="button"
              class="recipe-choice"
              disabled={busy()}
              onClick={() => recipeName && props.onDelete(recipeName)}
            >
              削除
            </button>
          </Show>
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
