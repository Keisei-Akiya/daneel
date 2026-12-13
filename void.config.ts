import { defineConfig } from "void/config";

export default defineConfig({
  sourceDir: "src",
  head: {
    meta: [{ name: "viewport", content: "width=device-width, initial-scale=1" }],
  },
  worker: {
    compatibility_date: "2026-02-24",
  },
  cloudflare: {
    routes: [],
    workers_dev: true,
    preview_urls: false,
  },
});
