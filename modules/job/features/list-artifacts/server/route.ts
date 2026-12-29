import { Hono } from "hono";
import { listDoneArtifacts } from "@/modules/job/database/queries";
import { PAGE_SIZE, toPage } from "./rules";

export const listArtifactsRoutes = new Hono().get("/results", async (c) =>
  c.json(toPage(await listDoneArtifacts(PAGE_SIZE + 1, c.req.query("before")))),
);
