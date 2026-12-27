import { For } from "solid-js";
import type { RecipeListItem } from "@/packages/contracts/recipe";

export function RecipeSelect(props: {
  recipes: readonly RecipeListItem[];
  selected: string | null | undefined;
  onSelect: (name: string) => void;
  onDeselect: () => void;
}) {
  return (
    <select
      class="recipe-select"
      aria-label="Recipe"
      value={props.selected ?? ""}
      onChange={(e) =>
        e.currentTarget.value ? props.onSelect(e.currentTarget.value) : props.onDeselect()
      }
    >
      <option value="">Recipe なし</option>
      <For each={props.recipes}>
        {(recipe) => (
          <option
            value={recipe.name}
            disabled={recipe.validation === 0}
            title={recipe.validation === 0 ? recipe.error : undefined}
          >
            {recipe.validation === 0 ? `${recipe.name}（使用不可）` : recipe.name}
          </option>
        )}
      </For>
    </select>
  );
}
