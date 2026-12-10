import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 60_000,
  use: { baseURL: "http://localhost:3000" },
  webServer: {
    command: "aube run dev",
    url: "http://localhost:3000/api/recipes",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
