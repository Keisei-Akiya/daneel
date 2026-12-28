const environments = {
  production: {
    runner: "daneel",
    workflow: "daneel-generate",
    database: { name: "daneel-db", id: "83714e9c-c20b-45dd-8467-f968efcc60e2" },
    bucket: "daneel-storage",
  },
  preview: {
    runner: "daneel-preview",
    workflow: "daneel-preview-generate",
    database: { name: "daneel-preview-db", id: "d0a08df1-368f-49ec-b1ca-79390840c39a" },
    bucket: "daneel-preview-storage",
  },
} as const;

export const environmentFor = (mode: string | undefined) =>
  mode === "preview" ? environments.preview : environments.production;
