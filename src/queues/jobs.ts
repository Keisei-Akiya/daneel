import { defineQueue } from "void";
import { putArtifact } from "@/modules/artifact/server";
import { jobQueries, processJobQueue } from "@/modules/job/server";
import { runModal } from "@/platform/modal";

export const maxRetries = 5;
export const retryDelay = 15;

export default defineQueue<{ jobId: string }>(async (batch) => {
  await processJobQueue(
    {
      loadJob: jobQueries.loadJob,
      saveJob: jobQueries.saveJob,
      runModal,
      putArtifact,
      saveArtifact: jobQueries.saveArtifactRecord,
      retryDelay,
    },
    batch.messages,
  );
});
