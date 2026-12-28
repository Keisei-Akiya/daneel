import "./styles.css";
import { For, Show } from "solid-js";
import { PencilIcon, PlusIcon } from "@/platform/ui/icons";
import type { RecipeListItem } from "@/packages/contracts/recipe";

export function RecipeChoiceCard(props: {
  recipes: readonly RecipeListItem[];
  onChoose: (recipeName: string) => void;
  onEdit: (recipeName: string) => void;
  onCreate: () => void;
}) {
  return (
    <div class="plugin-result">
      <div class="result-head recipe-head">
        どのレシピを使いますか？
        <button
          type="button"
          class="recipe-edit-button"
          aria-label="レシピを追加"
          onClick={() => props.onCreate()}
        >
          <PlusIcon size={18} />
        </button>
      </div>
      <Show
        when={props.recipes.length}
        fallback={
          <span class="result-note">レシピがありません。右上のボタンから登録してください。</span>
        }
      >
        <ul class="recipe-list">
          <For each={props.recipes}>
            {(recipe) => (
              <li class="recipe-row">
                <button
                  type="button"
                  class="recipe-pick"
                  aria-label={recipe.name}
                  disabled={recipe.validation === 0}
                  title={recipe.validation === 0 ? recipe.error : undefined}
                  onClick={() => props.onChoose(recipe.name)}
                >
                  <span class="recipe-name">{recipe.name}</span>
                  <Show when={recipe.validation === 1 && recipe.description}>
                    {(description) => <span class="recipe-description">{description()}</span>}
                  </Show>
                  <Show when={recipe.validation === 0}>
                    <span class="recipe-broken">形式が崩れています</span>
                  </Show>
                </button>
                <button
                  type="button"
                  class="recipe-edit-button"
                  aria-label={`${recipe.name}を編集`}
                  onClick={() => props.onEdit(recipe.name)}
                >
                  <PencilIcon size={18} />
                </button>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </div>
  );
}
