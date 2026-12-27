declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    STORAGE: R2Bucket;
    JOBS: Queue<{ jobId: string }>;
    ARTIFACT_TOKEN?: string;
    MODAL_URL?: string;
    MODAL_TOKEN?: string;
  }
}
