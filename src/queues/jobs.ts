import { defineQueue } from "void";
import { processJobQueue } from "@/api/domains/job/services/job";
import { runModal } from "@/api/domains/job/services/modal";
import * as jobRepository from "@/api/domains/job/repositories";
import { putArtifact, saveArtifactRecord } from "@/api/domains/artifact/repositories";

export const maxRetries = 5;
export const retryDelay = 15;

export default defineQueue<{ jobId: string }>(async (batch) => {
  await processJobQueue(
    {
      ...jobRepository,
      runModal,
      putArtifact,
      saveArtifact: saveArtifactRecord,
      retryDelay,
    },
    batch.messages,
  );
});
