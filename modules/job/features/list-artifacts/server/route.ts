import { Hono } from "hono";
import { listDoneArtifacts } from "@/modules/job/database/queries";
import { toArtifactItem } from "./rules";

export const listArtifactsRoutes = new Hono().get("/results", async (c) =>
  c.json({ artifacts: (await listDoneArtifacts()).map(toArtifactItem) }),
);
