import { Hono } from "hono";
import { deleteStored } from "@/modules/artifact/server";
import { deleteArtifactRecords, listArtifactKeys, loadJob } from "@/modules/job/database/queries";
import { deleteArtifact } from "./handler";

export const deleteArtifactRoutes = new Hono().delete("/results/:jobId", async (c) => {
  const result = await deleteArtifact(
    { loadJob, listKeys: listArtifactKeys, deleteStored, deleteRecords: deleteArtifactRecords },
    c.req.param("jobId"),
  );
  return result === "deleted"
    ? c.body(null, 204)
    : c.json({ error: result }, result === "job-not-found" ? 404 : 409);
});
