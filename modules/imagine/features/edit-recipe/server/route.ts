import { Hono, type Context } from "hono";
import { parseRecipe } from "@/packages/contracts/recipe";
import { findEditableRecipe, insertRecipe, replaceRecipe, deleteRecipe } from "./persistence";

const MAX_RECIPE_BYTES = 256 * 1024;

const readJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const readRecipeBody = async (c: Context) => {
  const declared = Number(c.req.header("content-length") ?? 0);
  if (declared > MAX_RECIPE_BYTES) return { failure: c.json({ error: "too-large" }, 413) };
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.length > MAX_RECIPE_BYTES) return { failure: c.json({ error: "too-large" }, 413) };
  const parsed = parseRecipe(readJson(new TextDecoder().decode(bytes)));
  return parsed.success
    ? { recipe: parsed.output }
    : {
        failure: c.json({ error: "invalid", issues: parsed.issues.map((i) => i.message) }, 400),
      };
};

export const editRecipeRoutes = new Hono()
  .post("/recipes", async (c) => {
    const { recipe, failure } = await readRecipeBody(c);
    if (!recipe) return failure;
    if (await findEditableRecipe(recipe.name)) return c.json({ error: "name-taken" }, 409);
    await insertRecipe(recipe);
    return c.json({ name: recipe.name }, 201);
  })
  .get("/recipes/:name", async (c) => {
    const row = await findEditableRecipe(c.req.param("name"));
    return row ? c.json(row) : c.json({ error: "not-found" }, 404);
  })
  .put("/recipes/:name", async (c) => {
    const currentName = c.req.param("name");
    const { recipe, failure } = await readRecipeBody(c);
    if (!recipe) return failure;
    const { name } = recipe;
    if (!(await findEditableRecipe(currentName))) return c.json({ error: "not-found" }, 404);
    if (name !== currentName && (await findEditableRecipe(name)))
      return c.json({ error: "name-taken" }, 409);
    await replaceRecipe(currentName, recipe);
    return c.json({ name });
  })
  .delete("/recipes/:name", async (c) => {
    const name = c.req.param("name");
    if (!(await findEditableRecipe(name))) return c.json({ error: "not-found" }, 404);
    await deleteRecipe(name);
    return c.body(null, 204);
  });
