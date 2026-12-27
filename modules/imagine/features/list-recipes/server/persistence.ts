import { eq } from "drizzle-orm";
import { db } from "@/platform/database/client";
import { INVALID } from "@/packages/contracts/recipe";
import { recipes } from "@/modules/imagine/database/tables";

export const listRecipeRows = () =>
  db()
    .select({ name: recipes.name, body: recipes.body, validation: recipes.validation })
    .from(recipes);

export const markRecipeInvalid = async (name: string) => {
  await db().update(recipes).set({ validation: INVALID }).where(eq(recipes.name, name));
};
