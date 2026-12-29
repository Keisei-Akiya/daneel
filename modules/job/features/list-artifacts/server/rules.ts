export const toArtifactItem = (record: { jobId: string; storageKey: string }) => ({
  jobId: record.jobId,
  imageUrl: `/api/${record.storageKey}`,
});
