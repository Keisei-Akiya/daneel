import { Hono } from "hono";
import { listRecipeRows, markRecipeInvalid } from "./persistence";
import { newlyInvalid, toListItems } from "./rules";

export const listRecipesRoutes = new Hono().get("/recipes", async (c) => {
  const rows = await listRecipeRows();
  await Promise.all(newlyInvalid(rows).map(markRecipeInvalid));
  return c.json({ recipes: toListItems(rows) });
});
