import { app } from "@/apps/api/app";

export { GenerateImage } from "@/apps/api/workflow";

export default {
  fetch: app.fetch,
} satisfies ExportedHandler<Cloudflare.Env>;
