import { app } from "@/apps/api/app";
import { consumeJobs } from "@/apps/api/queue";

export default {
  fetch: app.fetch,
  queue: consumeJobs,
} satisfies ExportedHandler<Cloudflare.Env, { jobId: string }>;
