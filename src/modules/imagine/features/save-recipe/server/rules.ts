import * as v from "valibot";
import { Recipe } from "@/packages/contracts/recipe";

export type StoredRecipe = { name: string; body: string };

export const toStored = (input: unknown): StoredRecipe => {
  const recipe = v.parse(Recipe, input);
  return { name: recipe.name, body: JSON.stringify(recipe) };
};

export const fromStored = (row: StoredRecipe) => v.parse(Recipe, JSON.parse(row.body));
