import { db, eq } from "void/db";
import { recipes } from "@schema";
import { fromStored, toStored } from "./cores/recipe-store";

export const saveRecipe = async (input: unknown) => {
  const row = toStored(input);
  await db
    .insert(recipes)
    .values(row)
    .onConflictDoUpdate({ target: recipes.name, set: { body: row.body } });
  return row.name;
};

export const getRecipe = async (name: string) => {
  const [row] = await db.select().from(recipes).where(eq(recipes.name, name));
  return row ? fromStored(row) : null;
};
