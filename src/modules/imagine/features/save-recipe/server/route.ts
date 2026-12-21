import { Hono } from "hono";
import { parseRecipe } from "@/packages/contracts/recipe";
import { saveRecipe } from "./persistence";

const MAX_RECIPE_BYTES = 256 * 1024;

const readJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export const saveRecipeRoutes = new Hono().put("/recipes", async (c) => {
  const declared = Number(c.req.header("content-length") ?? 0);
  if (declared > MAX_RECIPE_BYTES) return c.json({ error: "too-large" }, 413);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.length > MAX_RECIPE_BYTES) return c.json({ error: "too-large" }, 413);
  const parsed = parseRecipe(readJson(new TextDecoder().decode(bytes)));
  if (!parsed.success)
    return c.json({ error: "invalid", issues: parsed.issues.map((i) => i.message) }, 400);
  return c.json({ name: await saveRecipe(parsed.output) });
});
