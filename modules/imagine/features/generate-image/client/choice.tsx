import "./styles.css";
import { For, Show } from "solid-js";
import { EllipsisIcon } from "@/platform/ui/icons";
import type { RecipeListItem } from "@/packages/contracts/recipe";

export function RecipeChoiceCard(props: {
  recipes: readonly RecipeListItem[];
  onChoose: (recipeName: string) => void;
  onEdit: (recipeName: string) => void;
}) {
  return (
    <div class="plugin-result">
      <div class="result-head">どのレシピを使いますか？</div>
      <Show
        when={props.recipes.length}
        fallback={<span class="result-note">レシピがありません。設定から登録してください。</span>}
      >
        <div class="recipe-choices">
          <For each={props.recipes}>
            {(recipe) => (
              <span class="recipe-entry">
                <button
                  type="button"
                  class="recipe-choice"
                  disabled={recipe.validation === 0}
                  title={recipe.validation === 0 ? recipe.error : undefined}
                  onClick={() => props.onChoose(recipe.name)}
                >
                  {recipe.name}
                </button>
                <button
                  type="button"
                  class="recipe-choice"
                  aria-label={`${recipe.name}を編集`}
                  onClick={() => props.onEdit(recipe.name)}
                >
                  <EllipsisIcon size={18} />
                </button>
              </span>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
