import { Hono } from "hono";
import { loadJob } from "@/modules/job/database/queries";
import { toJobView } from "./rules";

export const readJobRoutes = new Hono().get("/jobs/:id", async (c) => {
  const job = await loadJob(c.req.param("id"));
  return job ? c.json(toJobView(job)) : c.json({ error: "job-not-found" }, 404);
});
