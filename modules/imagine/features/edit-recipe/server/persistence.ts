import { eq } from "drizzle-orm";
import { db } from "@/platform/database/client";
import { VALID, type Recipe } from "@/packages/contracts/recipe";
import { recipes } from "@/modules/imagine/database/tables";

export const findEditableRecipe = async (name: string) => {
  const [row] = await db()
    .select({ name: recipes.name, body: recipes.body })
    .from(recipes)
    .where(eq(recipes.name, name));
  return row;
};

export const insertRecipe = async (recipe: Recipe) => {
  await db()
    .insert(recipes)
    .values({ name: recipe.name, body: JSON.stringify(recipe), validation: VALID });
};

export const replaceRecipe = async (currentName: string, recipe: Recipe) => {
  await db()
    .update(recipes)
    .set({ name: recipe.name, body: JSON.stringify(recipe), validation: VALID })
    .where(eq(recipes.name, currentName));
};

export const deleteRecipe = async (name: string) => {
  await db().delete(recipes).where(eq(recipes.name, name));
};
