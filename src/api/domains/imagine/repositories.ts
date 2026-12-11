import { db, eq } from "void/db";
import { recipes } from "@schema";
import { INVALID, VALID } from "@/shared/contracts/recipe";
import { fromStored, toStored } from "./cores/recipe-store";

export const saveRecipe = async (input: unknown) => {
  const row = toStored(input);
  await db
    .insert(recipes)
    .values({ ...row, validation: VALID })
    .onConflictDoUpdate({ target: recipes.name, set: { body: row.body, validation: VALID } });
  return row.name;
};

export const getRecipe = async (name: string) => {
  const [row] = await db.select().from(recipes).where(eq(recipes.name, name));
  return row ? fromStored(row) : null;
};

export const listRecipeRows = () =>
  db
    .select({ name: recipes.name, body: recipes.body, validation: recipes.validation })
    .from(recipes);

export const markRecipeInvalid = async (name: string) => {
  await db.update(recipes).set({ validation: INVALID }).where(eq(recipes.name, name));
};
