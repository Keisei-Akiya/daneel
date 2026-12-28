import { Hono } from "hono";
import { parseRecipe } from "@/packages/contracts/recipe";
import { findEditableRecipe, replaceRecipe } from "./persistence";

const MAX_RECIPE_BYTES = 256 * 1024;

const readJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export const editRecipeRoutes = new Hono()
  .get("/recipes/:name", async (c) => {
    const row = await findEditableRecipe(c.req.param("name"));
    return row ? c.json(row) : c.json({ error: "not-found" }, 404);
  })
  .put("/recipes/:name", async (c) => {
    const currentName = c.req.param("name");
    const declared = Number(c.req.header("content-length") ?? 0);
    if (declared > MAX_RECIPE_BYTES) return c.json({ error: "too-large" }, 413);
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.length > MAX_RECIPE_BYTES) return c.json({ error: "too-large" }, 413);
    const parsed = parseRecipe(readJson(new TextDecoder().decode(bytes)));
    if (!parsed.success)
      return c.json({ error: "invalid", issues: parsed.issues.map((i) => i.message) }, 400);
    const { name } = parsed.output;
    if (!(await findEditableRecipe(currentName))) return c.json({ error: "not-found" }, 404);
    if (name !== currentName && (await findEditableRecipe(name)))
      return c.json({ error: "name-taken" }, 409);
    await replaceRecipe(currentName, parsed.output);
    return c.json({ name });
  });
