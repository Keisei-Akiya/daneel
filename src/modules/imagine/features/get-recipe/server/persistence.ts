import { db, eq } from "void/db";
import { recipes } from "../../../database/tables";

export const findRecipeRow = async (name: string) => {
  const [row] = await db
    .select({ name: recipes.name, body: recipes.body, validation: recipes.validation })
    .from(recipes)
    .where(eq(recipes.name, name));
  return row;
};
