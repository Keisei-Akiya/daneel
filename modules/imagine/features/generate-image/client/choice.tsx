import "./styles.css";
import { For, Show } from "solid-js";
import type { RecipeListItem } from "@/packages/contracts/recipe";

export function RecipeChoiceCard(props: {
  recipes: readonly RecipeListItem[];
  onChoose: (recipeName: string) => void;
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
              <button
                type="button"
                class="recipe-choice"
                disabled={recipe.validation === 0}
                title={recipe.validation === 0 ? recipe.error : undefined}
                onClick={() => props.onChoose(recipe.name)}
              >
                {recipe.name}
              </button>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
