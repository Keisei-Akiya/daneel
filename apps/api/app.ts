import { Hono } from "hono";
import { storeArtifactRoutes } from "@/modules/artifact/server";
import { editRecipeRoutes, listRecipesRoutes, saveRecipeRoutes } from "@/modules/imagine/server";
import {
  createJobRoutes,
  deleteArtifactRoutes,
  listArtifactsRoutes,
  readJobRoutes,
} from "@/modules/job/server";
import { streamReplyRoutes } from "@/modules/thread/server";
import { listProfilesRoutes, uploadProfileRoutes } from "@/modules/profile/server";
import { artifactAuth } from "@/apps/api/middleware/artifact-auth";

export const app = new Hono()
  .basePath("/api")
  .get("/ping", (c) => c.json({ ok: true }))
  .use("/artifacts/*", artifactAuth)
  .route("/", createJobRoutes)
  .route("/", readJobRoutes)
  .route("/", listArtifactsRoutes)
  .route("/", deleteArtifactRoutes)
  .route("/", storeArtifactRoutes)
  .route("/", saveRecipeRoutes)
  .route("/", listRecipesRoutes)
  .route("/", editRecipeRoutes)
  .route("/", listProfilesRoutes)
  .route("/", uploadProfileRoutes)
  .route("/", streamReplyRoutes);
export type AppType = typeof app;
