import { Hono } from "hono";
import { getProfileImage } from "./image-persistence";
import { listProfiles } from "./persistence";

export const listProfilesRoutes = new Hono()
  .get("/profiles", async (c) => c.json({ profiles: await listProfiles() }))
  .get("/profiles/:id/image", async (c) => {
    const object = await getProfileImage(c.req.param("id"));
    if (!object) return c.json({ error: "not-found" }, 404);
    return c.body(object.body, 200, {
      "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "content-disposition": "inline",
      "x-content-type-options": "nosniff",
    });
  });
