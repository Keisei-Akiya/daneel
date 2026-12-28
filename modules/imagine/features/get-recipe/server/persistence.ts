import { eq } from "drizzle-orm";
import { db } from "@/platform/database/client";
import { recipes } from "@/modules/imagine/database/tables";

export const findRecipeRow = async (name: string) => {
  const [row] = await db()
    .select({ name: recipes.name, body: recipes.body, validation: recipes.validation })
    .from(recipes)
    .where(eq(recipes.name, name));
  return row;
};
