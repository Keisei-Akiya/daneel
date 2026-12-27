import { db } from "@/platform/database/client";
import { VALID } from "@/packages/contracts/recipe";
import { recipes } from "@/modules/imagine/database/tables";
import { toStored } from "./rules";

export const saveRecipe = async (input: unknown) => {
  const row = toStored(input);
  await db()
    .insert(recipes)
    .values({ ...row, validation: VALID })
    .onConflictDoUpdate({ target: recipes.name, set: { body: row.body, validation: VALID } });
  return row.name;
};
