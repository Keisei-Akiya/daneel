export const environments = {
  production: {
    worker: "daneel",
    database: { name: "daneel-db", id: "83714e9c-c20b-45dd-8467-f968efcc60e2" },
    bucket: "daneel-storage",
    queue: "daneel-jobs",
    previewUrls: true,
  },
  preview: {
    worker: "daneel-preview",
    database: { name: "daneel-preview-db", id: "d0a08df1-368f-49ec-b1ca-79390840c39a" },
    bucket: "daneel-preview-storage",
    queue: "daneel-preview-jobs",
    previewUrls: false,
  },
} as const;

export const environmentFor = (mode: string | undefined) =>
  mode === "preview" ? environments.preview : environments.production;
