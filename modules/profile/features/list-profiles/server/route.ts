import { Hono } from "hono";
import { getCategory } from "@/modules/profile/database/queries";
import { getProfileImage } from "./image-persistence";
import { listCategories, listProfiles } from "./persistence";

export const listProfilesRoutes = new Hono()
  .get("/categories", async (c) => c.json({ categories: await listCategories() }))
  .get("/profiles", async (c) => {
    const categoryId = c.req.query("categoryId");
    const uncategorized = c.req.query("uncategorized");
    if (categoryId && uncategorized === "true")
      return c.json({ error: "invalid-category-filter" }, 400);
    if (categoryId && !(await getCategory(categoryId)))
      return c.json({ error: "category-not-found" }, 400);
    return c.json({ profiles: await listProfiles(categoryId, uncategorized === "true") });
  })
  .get("/profiles/:id/image", async (c) => {
    const object = await getProfileImage(c.req.param("id"));
    if (!object) return c.json({ error: "not-found" }, 404);
    return c.body(object.body, 200, {
      "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "content-disposition": "inline",
      "x-content-type-options": "nosniff",
    });
  });
