import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { findArtifactKey, putArtifact, readStoredBytes } from "@/modules/artifact/server";
import { jobQueries, runGeneration } from "@/modules/job/server";
import { runModal } from "@/platform/modal";

const ports = {
  loadJob: jobQueries.loadJob,
  saveJob: jobQueries.saveJob,
  runModal,
  loadImage: readStoredBytes,
  hasArtifact: findArtifactKey,
  putArtifact,
  saveArtifact: jobQueries.saveArtifactRecord,
};

export class GenerateImage extends WorkflowEntrypoint<Cloudflare.Env, { jobId: string }> {
  override async run(event: Readonly<WorkflowEvent<{ jobId: string }>>, step: WorkflowStep) {
    await runGeneration(
      ports,
      (name, config, work) => step.do(name, config, work),
      event.payload.jobId,
    );
  }
}
