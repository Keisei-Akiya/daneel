import { createRecipeUpload, RecipeUpload } from "@/modules/imagine/client";
import { ThemePicker } from "@/platform/ui/theme-picker";

export default function SettingsPage() {
  const recipeUpload = createRecipeUpload();
  return (
    <section class="view on">
      <div class="settings">
        <div class="settings-inner">
          <h1>設定</h1>
          <p class="settings-intro">テーマ</p>
          <ThemePicker />
          <p class="settings-intro">Recipe</p>
          <RecipeUpload upload={recipeUpload} />
        </div>
      </div>
    </section>
  );
}
