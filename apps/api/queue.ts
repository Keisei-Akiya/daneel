import { putArtifact, readStoredBytes } from "@/modules/artifact/server";
import { jobQueries, processJobQueue } from "@/modules/job/server";
import { runModal } from "@/platform/modal";

export const consumeJobs = (batch: MessageBatch<{ jobId: string }>) =>
  processJobQueue(
    {
      loadJob: jobQueries.loadJob,
      saveJob: jobQueries.saveJob,
      runModal,
      loadImage: readStoredBytes,
      putArtifact,
      saveArtifact: jobQueries.saveArtifactRecord,
      retryDelay: 15,
    },
    [...batch.messages],
  );
