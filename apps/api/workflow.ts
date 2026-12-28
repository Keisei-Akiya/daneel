import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { findArtifactKey, putArtifact, readStoredBytes } from "@/modules/artifact/server";
import { jobQueries, runGeneration } from "@/modules/job/server";
import { pollModal, startModal } from "@/platform/modal";

const ports = {
  loadJob: jobQueries.loadJob,
  saveJob: jobQueries.saveJob,
  startModal,
  pollModal,
  loadImage: readStoredBytes,
  hasArtifact: findArtifactKey,
  putArtifact,
  saveArtifact: jobQueries.saveArtifactRecord,
};

export class GenerateImage extends WorkflowEntrypoint<Cloudflare.Env, { jobId: string }> {
  override async run(event: Readonly<WorkflowEvent<{ jobId: string }>>, step: WorkflowStep) {
    await runGeneration(
      ports,
      {
        do: (name, config, work) => step.do(name, config, work),
        sleep: (name, duration) => step.sleep(name, duration),
      },
      event.payload.jobId,
    );
  }
}
