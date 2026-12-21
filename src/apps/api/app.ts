import { Hono } from "hono";
import { kv } from "void/kv";
import { storeArtifactRoutes } from "@/modules/artifact/server";
import { listRecipesRoutes, saveRecipeRoutes } from "@/modules/imagine/server";
import { createJobRoutes, readJobRoutes } from "@/modules/job/server";
import { streamReplyRoutes } from "@/modules/thread/server";
import { artifactAuth } from "./middleware/artifact-auth";

export const app = new Hono()
  .basePath("/api")
  .get("/ping", (c) => c.json({ ok: true }))
  .get("/session/:id", async (c) => c.json(await kv.get(`session:${c.req.param("id")}`)))
  .use("/artifacts/*", artifactAuth)
  .route("/", createJobRoutes)
  .route("/", readJobRoutes)
  .route("/", storeArtifactRoutes)
  .route("/", saveRecipeRoutes)
  .route("/", listRecipesRoutes)
  .route("/", streamReplyRoutes);
export type AppType = typeof app;
